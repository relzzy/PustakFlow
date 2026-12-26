import type { SupabaseClient } from '@supabase/supabase-js';

type Row = Record<string, unknown>;

/**
 * Minimal in-memory fake enforcing owner-only filtering (simulating RLS)
 * for isolated Node unit tests of createSupabaseAccountAdapter.
 */
export function createFakeSupabaseClient(activeUserId: string | null) {
  const tables: Record<string, Row[]> = {
    profiles: [],
    user_preferences: [],
    learning_paths: [],
    tour_progress: [],
  };
  let seq = 1;

  function assertOwner(userId: unknown) {
    if (!activeUserId || userId !== activeUserId) {
      return { status: 403, message: 'RLS policy violation' };
    }
    return null;
  }

  const client = {
    from(table: string) {
      const filters: Array<[string, unknown]> = [];
      let orderCol: string | null = null;
      let orderAsc = true;
      let limitCount: number | null = null;
      let mode: 'select' | 'upsert' | 'insert' | 'delete' = 'select';
      let payload: Row | Row[] | null = null;
      let conflictCols: string[] = [];

      const execute = () => {
        if (!activeUserId) {
          return { data: null, error: { status: 401, message: 'Unauthorized' } };
        }
        const rows = tables[table] ?? [];

        if (mode === 'select') {
          let result = rows.filter(
            (r) =>
              r.user_id === activeUserId &&
              filters.every(([k, v]) => r[k] === v),
          );
          if (orderCol) {
            result = [...result].sort((a, b) => {
              const av = a[orderCol!] as number | string;
              const bv = b[orderCol!] as number | string;
              return orderAsc ? (av > bv ? 1 : av < bv ? -1 : 0) : av < bv ? 1 : av > bv ? -1 : 0;
            });
          }
          if (limitCount !== null) result = result.slice(0, limitCount);
          return { data: result, error: null };
        }

        if (mode === 'upsert' && payload && !Array.isArray(payload)) {
          const rowPayload = payload;
          const err = assertOwner(rowPayload.user_id);
          if (err) return { data: null, error: err };
          const idx = rows.findIndex((r) =>
            conflictCols.every((c) => r[c] === rowPayload[c]),
          );
          const next = { ...rowPayload };
          if (idx >= 0) rows[idx] = { ...rows[idx], ...next };
          else rows.push(next);
          return { data: [next], error: null };
        }

        if (mode === 'insert' && Array.isArray(payload)) {
          const inserted: Row[] = [];
          for (const item of payload) {
            const err = assertOwner(item.user_id);
            if (err) return { data: null, error: err };
            const row = { id: `fake-${seq++}`, ...item };
            rows.push(row);
            inserted.push(row);
          }
          return { data: inserted, error: null };
        }

        if (mode === 'delete') {
          tables[table] = rows.filter(
            (r) =>
              !(
                r.user_id === activeUserId &&
                filters.every(([k, v]) => r[k] === v)
              ),
          );
          return { data: null, error: null };
        }

        return { data: [], error: null };
      };

      const builder = {
        select() {
          if (mode !== 'insert') mode = 'select';
          return builder;
        },
        eq(col: string, val: unknown) {
          filters.push([col, val]);
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orderCol = col;
          orderAsc = opts?.ascending ?? true;
          return builder;
        },
        limit(n: number) {
          limitCount = n;
          return builder;
        },
        maybeSingle() {
          const res = execute();
          if (res.error) return Promise.resolve({ data: null, error: res.error });
          const first = Array.isArray(res.data) ? res.data[0] ?? null : null;
          return Promise.resolve({ data: first, error: null });
        },
        upsert(values: Row, opts?: { onConflict?: string }) {
          mode = 'upsert';
          payload = values;
          conflictCols = (opts?.onConflict ?? 'user_id').split(',').map((s) => s.trim());
          return Promise.resolve(execute());
        },
        insert(values: Row[]) {
          mode = 'insert';
          payload = values;
          return builder;
        },
        delete() {
          mode = 'delete';
          return builder;
        },
        then<TResult1 = unknown, TResult2 = never>(
          onfulfilled?: ((value: { data: unknown; error: unknown }) => TResult1 | PromiseLike<TResult1>) | null,
          onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
        ) {
          return Promise.resolve(execute()).then(onfulfilled, onrejected);
        },
      };

      return builder;
    },
  };

  return {
    client: client as unknown as SupabaseClient,
    tables,
  };
}
