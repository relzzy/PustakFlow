import { validateProgress } from './validate';
import type {
  MergeOptions,
  MergeResult,
  ProgressConflict,
  ProgressEvent,
  ProgressIgnored,
  ProgressRejection,
  ProgressState,
} from './types';

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function compareEvents(a: ProgressEvent, b: ProgressEvent): number {
  return (
    a.updatedAt - b.updatedAt ||
    a.eventId.localeCompare(b.eventId) ||
    a.deviceId.localeCompare(b.deviceId)
  );
}

function pickEventWinner(a: ProgressEvent, b: ProgressEvent): ProgressEvent {
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b;
  return canonicalJson(a) <= canonicalJson(b) ? a : b;
}

export function mergeProgress(
  local: ProgressEvent[],
  remote: ProgressEvent[],
  options: MergeOptions,
): MergeResult {
  if (!options || typeof options.accountId !== 'string' || !options.accountId.trim()) {
    throw new Error('mergeProgress requires a non-empty accountId');
  }
  const syncEnabled = options.syncEnabled !== false;
  const rejected: ProgressRejection[] = [];
  const duplicates = new Set<string>();
  const conflicts: ProgressConflict[] = [];
  const byId = new Map<string, ProgressEvent>();
  const localIds = new Set<string>();
  const remoteIds = new Set<string>();

  function accept(list: ProgressEvent[], source: 'local' | 'remote'): void {
    for (const item of list) {
      const checked = validateProgress(item);
      if (!checked.ok) {
        const maybeId =
          item && typeof item === 'object' && 'eventId' in item && typeof item.eventId === 'string'
            ? item.eventId
            : undefined;
        rejected.push({ eventId: maybeId, reason: checked.errors.join('; ') });
        continue;
      }
      const event = checked.events[0];
      if (event.accountId !== options.accountId) {
        rejected.push({ eventId: event.eventId, reason: 'account_mismatch' });
        continue;
      }
      if (source === 'local') localIds.add(event.eventId);
      else remoteIds.add(event.eventId);

      const existing = byId.get(event.eventId);
      if (!existing) {
        byId.set(event.eventId, event);
        continue;
      }
      if (canonicalJson(existing) === canonicalJson(event)) {
        duplicates.add(event.eventId);
        continue;
      }
      const winner = pickEventWinner(existing, event);
      conflicts.push({
        documentRef: winner.documentRef,
        eventIds: [existing.eventId, event.eventId],
        reason: 'duplicate_event_id_mismatch',
      });
      byId.set(event.eventId, winner);
    }
  }

  accept(Array.isArray(local) ? local : [], 'local');
  accept(Array.isArray(remote) ? remote : [], 'remote');

  const events = [...byId.values()].sort(compareEvents);
  const state: Record<string, ProgressState> = {};
  const tombstones = new Set<string>();
  const ignored: ProgressIgnored[] = [];

  for (const event of events) {
    if (event.kind === 'tombstone' || event.deleted === true) {
      tombstones.add(event.documentRef);
      state[event.documentRef] = {
        documentRef: event.documentRef,
        updatedAt: event.updatedAt,
        deleted: true,
        lastEventId: event.eventId,
      };
      continue;
    }

    if (event.kind === 'relink') {
      if (event.relinkOf) {
        state[event.relinkOf] = {
          documentRef: event.relinkOf,
          updatedAt: event.updatedAt,
          deleted: false,
          lastEventId: event.eventId,
          relinkedTo: event.documentRef,
        };
      }
      continue;
    }

    if (tombstones.has(event.documentRef)) {
      ignored.push({ eventId: event.eventId, reason: 'tombstoned' });
      continue;
    }

    const existing = state[event.documentRef];
    if (existing && existing.updatedAt > event.updatedAt) {
      ignored.push({ eventId: event.eventId, reason: 'stale_event' });
      continue;
    }
    if (existing && existing.updatedAt === event.updatedAt) {
      const existingPayload = canonicalJson({
        position: existing.position,
        dueAt: existing.dueAt,
      });
      const nextPayload = canonicalJson({
        position: event.approvedFields.includes('position') ? event.position : existing.position,
        dueAt: event.approvedFields.includes('dueAt') ? event.dueAt : existing.dueAt,
      });
      if (existingPayload !== nextPayload) {
        conflicts.push({
          documentRef: event.documentRef,
          eventIds: [existing.lastEventId, event.eventId],
          reason: 'same_timestamp_conflict',
        });
      }
    }

    const next: ProgressState = {
      documentRef: event.documentRef,
      updatedAt: event.updatedAt,
      deleted: false,
      lastEventId: event.eventId,
    };
    if (event.approvedFields.includes('position')) {
      if (event.position) next.position = event.position;
    } else if (existing?.position) {
      next.position = existing.position;
    }
    if (event.approvedFields.includes('dueAt')) {
      next.dueAt = event.dueAt;
    } else if (existing && existing.dueAt !== undefined) {
      next.dueAt = existing.dueAt;
    }
    if (existing?.relinkedTo) next.relinkedTo = existing.relinkedTo;
    state[event.documentRef] = next;
  }

  const forwarded = syncEnabled
    ? events.filter((event) => localIds.has(event.eventId) && !remoteIds.has(event.eventId))
    : [];

  return {
    events,
    state,
    forwarded,
    duplicates: [...duplicates].sort(),
    conflicts,
    rejected,
    ignored,
    tombstones: [...tombstones].sort(),
  };
}
