import { randomUUID } from 'node:crypto';

export type UsageReason =
  | 'disabled'
  | 'hourly'
  | 'per-minute'
  | 'concurrent'
  | 'backend-unavailable';

export type UsagePolicy = {
  bucket: string;
  hourlyUnits: number;
  perMinuteLimit: number;
  maxConcurrent: number;
  leaseTtlMs: number;
};

export type UsageLease = {
  id: string;
  bucket: string;
  expiresAt: number;
};

export type ReserveResult =
  | { allowed: true; lease: UsageLease }
  | { allowed: false; reason: UsageReason; retryAfterSeconds: number };

export type ConsumeResult =
  | { allowed: true; remainingHourly: number }
  | { allowed: false; reason: UsageReason; remainingHourly: number; retryAfterSeconds: number };

export type UsageSnapshot = {
  bucket: string;
  activeConcurrent: number;
  minuteCalls: number;
  hourlyUnits: number;
};

export interface UsageStore {
  reserve(policy: UsagePolicy, nowMs?: number): Promise<ReserveResult>;
  release(leaseId: string): Promise<void>;
  consume(policy: UsagePolicy, units: number, nowMs?: number): Promise<ConsumeResult>;
  snapshot(bucket: string, nowMs?: number): Promise<UsageSnapshot>;
}

export type SafeUsageEvent = {
  route: string;
  status: number;
  reason?: UsageReason | 'origin-denied' | 'unavailable' | 'provider-error';
  units?: number;
  durationMs?: number;
  ts: string;
};

/**
 * Strips any unexpected fields before logging so document text, prompts, keys,
 * cookies, and provider responses can never enter server logs.
 */
export function sanitizeUsageEvent(event: Partial<SafeUsageEvent> & { route: string; status: number }): SafeUsageEvent {
  const safe: SafeUsageEvent = {
    route: String(event.route).replace(/[^a-zA-Z0-9/_-]/g, '').slice(0, 64),
    status: Number.isInteger(event.status) ? event.status : 0,
    ts: event.ts ?? new Date().toISOString(),
  };
  if (event.reason) safe.reason = event.reason;
  if (typeof event.units === 'number' && Number.isFinite(event.units) && event.units >= 0) {
    safe.units = Math.floor(event.units);
  }
  if (typeof event.durationMs === 'number' && Number.isFinite(event.durationMs) && event.durationMs >= 0) {
    safe.durationMs = Math.round(event.durationMs);
  }
  return safe;
}

/**
 * Atomic in-memory usage store (for local dev, single-node fallback, and tests).
 * Also models lease expiration so a crashed worker cannot permanently starve concurrency.
 */
export function createMemoryUsageStore(): UsageStore {
  const minuteHits = new Map<string, number[]>();
  const hourlySpends = new Map<string, Array<{ ts: number; units: number }>>();
  const leases = new Map<string, UsageLease>();

  let lastSweep = 0;
  function prune(bucket: string, nowMs: number) {
    // Guest network buckets may only be visited once. Discard expired counters.
    if (nowMs - lastSweep >= 60000) {
      lastSweep = nowMs;
      for (const [key, hits] of minuteHits) {
        while (hits.length && nowMs - hits[0] >= 60000) hits.shift();
        if (hits.length === 0) minuteHits.delete(key);
      }
      for (const [key, spends] of hourlySpends) {
        if (!spends.length || nowMs - spends[spends.length - 1].ts >= 3600000)
          hourlySpends.delete(key);
      }
    }
    const min = minuteHits.get(bucket);
    if (min) {
      while (min.length && nowMs - min[0] >= 60000) min.shift();
      if (min.length === 0) minuteHits.delete(bucket);
    }
    const hrs = hourlySpends.get(bucket);
    if (hrs) {
      while (hrs.length && nowMs - hrs[0].ts >= 3600000) hrs.shift();
      if (hrs.length === 0) hourlySpends.delete(bucket);
    }
    for (const [id, lease] of leases.entries()) {
      if (lease.expiresAt <= nowMs) leases.delete(id);
    }
  }

  function activeFor(bucket: string): number {
    let count = 0;
    for (const lease of leases.values()) {
      if (lease.bucket === bucket) count += 1;
    }
    return count;
  }

  function hourlyUsedFor(bucket: string): number {
    const list = hourlySpends.get(bucket);
    if (!list) return 0;
    return list.reduce((sum, item) => sum + item.units, 0);
  }

  return {
    async reserve(policy, nowMs = Date.now()) {
      prune(policy.bucket, nowMs);
      const active = activeFor(policy.bucket);
      if (active >= policy.maxConcurrent) {
        return { allowed: false, reason: 'concurrent', retryAfterSeconds: 5 };
      }

      let min = minuteHits.get(policy.bucket);
      if (!min) {
        min = [];
        minuteHits.set(policy.bucket, min);
      }
      if (min.length >= policy.perMinuteLimit) {
        const retryMs = Math.max(1000, 60000 - (nowMs - min[0]));
        return {
          allowed: false,
          reason: 'per-minute',
          retryAfterSeconds: Math.ceil(retryMs / 1000),
        };
      }

      min.push(nowMs);
      const lease: UsageLease = {
        id: randomUUID(),
        bucket: policy.bucket,
        expiresAt: nowMs + policy.leaseTtlMs,
      };
      leases.set(lease.id, lease);
      return { allowed: true, lease };
    },

    async release(leaseId) {
      leases.delete(leaseId);
    },

    async consume(policy, units, nowMs = Date.now()) {
      prune(policy.bucket, nowMs);
      const safeUnits = Math.max(0, Math.floor(units));
      const used = hourlyUsedFor(policy.bucket);
      if (safeUnits === 0) {
        return { allowed: true, remainingHourly: Math.max(0, policy.hourlyUnits - used) };
      }
      if (used + safeUnits > policy.hourlyUnits) {
        const list = hourlySpends.get(policy.bucket);
        const retryMs = list?.length ? Math.max(1000, 3600000 - (nowMs - list[0].ts)) : 60000;
        return {
          allowed: false,
          reason: 'hourly',
          remainingHourly: Math.max(0, policy.hourlyUnits - used),
          retryAfterSeconds: Math.ceil(retryMs / 1000),
        };
      }
      let list = hourlySpends.get(policy.bucket);
      if (!list) {
        list = [];
        hourlySpends.set(policy.bucket, list);
      }
      list.push({ ts: nowMs, units: safeUnits });
      return {
        allowed: true,
        remainingHourly: Math.max(0, policy.hourlyUnits - (used + safeUnits)),
      };
    },

    async snapshot(bucket, nowMs = Date.now()) {
      prune(bucket, nowMs);
      return {
        bucket,
        activeConcurrent: activeFor(bucket),
        minuteCalls: minuteHits.get(bucket)?.length ?? 0,
        hourlyUnits: hourlyUsedFor(bucket),
      };
    },
  };
}

export type SupabaseUsageRpcConfig = {
  url: string;
  serviceRoleKey: string;
};

/**
 * Shared Postgres-backed usage store calling the atomic RPC functions from
 * `supabase/migrations/20261226000002_usage_limits.sql`.
 * Fails closed (`backend-unavailable`) when the shared store cannot be reached.
 */
export function createSupabaseUsageStore(
  config: SupabaseUsageRpcConfig,
  fetchImpl: typeof fetch = globalThis.fetch,
): UsageStore {
  const baseUrl = config.url.replace(/\/+$/, '');

  async function rpc(name: string, body: Record<string, unknown>) {
    const response = await fetchImpl(`${baseUrl}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        apikey: config.serviceRoleKey,
        authorization: `Bearer ${config.serviceRoleKey}`,
      },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      throw new Error(`Usage RPC ${name} failed (${response.status})`);
    }
    const text = await response.text();
    return text ? (JSON.parse(text) as Record<string, unknown>) : {};
  }

  return {
    async reserve(policy, nowMs = Date.now()) {
      try {
        const result = await rpc('pf_reserve_usage', {
          p_bucket: policy.bucket,
          p_now_ms: nowMs,
          p_per_minute_limit: policy.perMinuteLimit,
          p_max_concurrent: policy.maxConcurrent,
          p_lease_ttl_ms: policy.leaseTtlMs,
        });
        if (result.allowed === true && typeof result.leaseId === 'string') {
          return {
            allowed: true,
            lease: {
              id: result.leaseId,
              bucket: policy.bucket,
              expiresAt:
                typeof result.expiresAt === 'number'
                  ? result.expiresAt
                  : nowMs + policy.leaseTtlMs,
            },
          };
        }
        return {
          allowed: false,
          reason: (result.reason as UsageReason) || 'per-minute',
          retryAfterSeconds:
            typeof result.retryAfterSeconds === 'number' ? result.retryAfterSeconds : 10,
        };
      } catch {
        return { allowed: false, reason: 'backend-unavailable', retryAfterSeconds: 10 };
      }
    },

    async release(leaseId) {
      try {
        await rpc('pf_release_usage', { p_lease_id: leaseId });
      } catch {
        /* Lease TTL guarantees cleanup even if release call fails. */
      }
    },

    async consume(policy, units, nowMs = Date.now()) {
      try {
        const result = await rpc('pf_consume_usage', {
          p_bucket: policy.bucket,
          p_now_ms: nowMs,
          p_units: Math.max(0, Math.floor(units)),
          p_hourly_limit: policy.hourlyUnits,
        });
        if (result.allowed === true) {
          return {
            allowed: true,
            remainingHourly:
              typeof result.remainingHourly === 'number' ? result.remainingHourly : 0,
          };
        }
        return {
          allowed: false,
          reason: (result.reason as UsageReason) || 'hourly',
          remainingHourly:
            typeof result.remainingHourly === 'number' ? result.remainingHourly : 0,
          retryAfterSeconds:
            typeof result.retryAfterSeconds === 'number' ? result.retryAfterSeconds : 60,
        };
      } catch {
        return {
          allowed: false,
          reason: 'backend-unavailable',
          remainingHourly: 0,
          retryAfterSeconds: 15,
        };
      }
    },

    async snapshot(bucket) {
      // Snapshot is only supported natively on the local memory store.
      return { bucket, activeConcurrent: 0, minuteCalls: 0, hourlyUnits: 0 };
    },
  };
}
