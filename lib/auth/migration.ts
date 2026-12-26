import { openDB } from 'idb';
import {
  LEGACY_DB_NAME,
  dbNameForScope,
  legacyDecisionKey,
  safeGetItem,
  safeSetItem,
} from './scope';
import type { LegacyLibraryStatus, LegacyMigrationResult } from './types';

type LegacyDecision = {
  dismissed?: boolean;
  migrated?: boolean;
  updatedAt: number;
};

const STORE_NAMES = [
  'books',
  'content',
  'pages',
  'answers',
  'lessons',
  'attempts',
  'mastery',
] as const;

export function readLegacyDecision(scope: string): LegacyDecision {
  const raw = safeGetItem(legacyDecisionKey(scope));
  if (!raw) return { updatedAt: 0 };
  try {
    const parsed = JSON.parse(raw) as Partial<LegacyDecision>;
    return {
      dismissed: Boolean(parsed.dismissed),
      migrated: Boolean(parsed.migrated),
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    };
  } catch {
    return { updatedAt: 0 };
  }
}

export function dismissLegacyMigration(scope: string) {
  const prev = readLegacyDecision(scope);
  safeSetItem(
    legacyDecisionKey(scope),
    JSON.stringify({ ...prev, dismissed: true, updatedAt: Date.now() }),
  );
}

function markLegacyMigrated(scope: string) {
  safeSetItem(
    legacyDecisionKey(scope),
    JSON.stringify({ dismissed: true, migrated: true, updatedAt: Date.now() }),
  );
}

async function legacyDatabaseExists(): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  if (typeof indexedDB.databases === 'function') {
    const list = await indexedDB.databases();
    return list.some((info) => info.name === LEGACY_DB_NAME);
  }
  // Fallback when indexedDB.databases() is unsupported: probe without upgrading.
  return new Promise<boolean>((resolve) => {
    let created = false;
    const req = indexedDB.open(LEGACY_DB_NAME);
    req.onupgradeneeded = () => {
      created = true;
      req.transaction?.abort();
    };
    req.onsuccess = () => {
      req.result.close();
      resolve(!created);
    };
    req.onerror = () => resolve(false);
    req.onblocked = () => resolve(false);
  });
}

/**
 * Checks whether the pre-accounts unscoped `pustakflow` database exists and has
 * books, without creating it or automatically claiming it for any user.
 */
export async function inspectLegacyLibrary(targetScope: string): Promise<LegacyLibraryStatus> {
  const decision = readLegacyDecision(targetScope);
  try {
    const exists = await legacyDatabaseExists();
    if (!exists) {
      return {
        checked: true,
        exists: false,
        documentCount: 0,
        dismissed: Boolean(decision.dismissed),
        migrated: Boolean(decision.migrated),
      };
    }

    const legacy = await openDB(LEGACY_DB_NAME);
    try {
      if (!legacy.objectStoreNames.contains('books')) {
        return {
          checked: true,
          exists: true,
          documentCount: 0,
          dismissed: Boolean(decision.dismissed),
          migrated: Boolean(decision.migrated),
        };
      }
      const count = await legacy.count('books');
      return {
        checked: true,
        exists: count > 0,
        documentCount: count,
        dismissed: Boolean(decision.dismissed),
        migrated: Boolean(decision.migrated),
      };
    } finally {
      legacy.close();
    }
  } catch {
    return {
      checked: true,
      exists: false,
      documentCount: 0,
      dismissed: Boolean(decision.dismissed),
      migrated: Boolean(decision.migrated),
      error: 'Could not inspect existing browser storage.',
    };
  }
}

function openTargetDatabase(name: string) {
  return openDB(name, 2, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        db.createObjectStore('books', { keyPath: 'id' }).createIndex('hash', 'hash', {
          unique: true,
        });
        db.createObjectStore('content');
        db.createObjectStore('pages');
        db.createObjectStore('answers');
      }
      if (oldVersion < 2) {
        db.createObjectStore('lessons');
        db.createObjectStore('attempts');
        db.createObjectStore('mastery');
      }
    },
  });
}

function ownedRange(docId: string) {
  return IDBKeyRange.bound([docId], [docId, []]);
}

/**
 * Copies entries from the unscoped legacy `pustakflow` database into the
 * target account/guest database ONLY when explicitly confirmed by the reader.
 * Always leaves the original legacy database intact. Supports cancel & retry.
 */
export async function migrateLegacyLibrary(options: {
  targetScope: string;
  signal?: AbortSignal;
  onProgress?: (copied: number, total: number) => void;
}): Promise<LegacyMigrationResult> {
  const { targetScope, signal, onProgress } = options;
  const targetDbName = dbNameForScope(targetScope);
  if (targetDbName === LEGACY_DB_NAME) {
    return {
      copied: 0,
      skippedDuplicates: 0,
      failed: 0,
      canceled: false,
      error: 'Invalid target library scope.',
    };
  }

  let copied = 0;
  let skippedDuplicates = 0;
  let failed = 0;

  let legacy: Awaited<ReturnType<typeof openDB>> | undefined;
  let target: Awaited<ReturnType<typeof openTargetDatabase>> | undefined;

  try {
    const exists = await legacyDatabaseExists();
    if (!exists) {
      return { copied: 0, skippedDuplicates: 0, failed: 0, canceled: false };
    }

    legacy = await openDB(LEGACY_DB_NAME);
    if (!legacy.objectStoreNames.contains('books')) {
      return { copied: 0, skippedDuplicates: 0, failed: 0, canceled: false };
    }

    const books = (await legacy.getAll('books')) as Array<{ id: string; hash: string }>;
    if (books.length === 0) {
      markLegacyMigrated(targetScope);
      return { copied: 0, skippedDuplicates: 0, failed: 0, canceled: false };
    }

    target = await openTargetDatabase(targetDbName);

    for (let i = 0; i < books.length; i++) {
      if (signal?.aborted) {
        return { copied, skippedDuplicates, failed, canceled: true };
      }

      const book = books[i];
      try {
        const existingByHash = await target.getFromIndex('books', 'hash', book.hash);
        const existingById = await target.get('books', book.id);
        if (existingByHash || existingById) {
          skippedDuplicates++;
          onProgress?.(copied + skippedDuplicates, books.length);
          continue;
        }

        const contentValue = legacy.objectStoreNames.contains('content')
          ? await legacy.get('content', book.id)
          : undefined;

        const childStores: Array<'pages' | 'answers' | 'lessons' | 'attempts' | 'mastery'> = [
          'pages',
          'answers',
          'lessons',
          'attempts',
          'mastery',
        ];
        const childRecords = new Map<
          (typeof childStores)[number],
          Array<{ key: IDBValidKey; value: unknown }>
        >();

        for (const storeName of childStores) {
          if (!legacy.objectStoreNames.contains(storeName)) continue;
          const range = ownedRange(book.id);
          const [keys, values] = await Promise.all([
            legacy.getAllKeys(storeName, range),
            legacy.getAll(storeName, range),
          ]);
          const rows: Array<{ key: IDBValidKey; value: unknown }> = [];
          for (let j = 0; j < keys.length; j++) {
            rows.push({ key: keys[j], value: values[j] });
          }
          childRecords.set(storeName, rows);
        }

        if (signal?.aborted) {
          return { copied, skippedDuplicates, failed, canceled: true };
        }

        const tx = target.transaction([...STORE_NAMES], 'readwrite');
        await tx.objectStore('books').add(book);
        if (contentValue !== undefined) {
          await tx.objectStore('content').add(contentValue, book.id);
        }
        for (const [storeName, rows] of childRecords.entries()) {
          const store = tx.objectStore(storeName);
          for (const row of rows) {
            await store.put(row.value, row.key);
          }
        }
        await tx.done;

        copied++;
      } catch {
        failed++;
      }
      onProgress?.(copied + skippedDuplicates, books.length);
    }

    if (failed === 0 && !signal?.aborted) {
      markLegacyMigrated(targetScope);
    }
    return { copied, skippedDuplicates, failed, canceled: false };
  } catch {
    return {
      copied,
      skippedDuplicates,
      failed: Math.max(failed, 1),
      canceled: Boolean(signal?.aborted),
      error: 'Migration failed. Your original browser library was left untouched.',
    };
  } finally {
    legacy?.close();
    target?.close();
  }
}
