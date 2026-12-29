import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { LessonLanguage, LessonMode, VerifiedLesson } from './lesson';
import {
  GUEST_SCOPE,
  dbNameForScope,
  isValidScope,
  pendingJournalKey,
} from './auth/scope';

export type Position = {
  page?: number;
  offset: number;
  mode?: 'Original' | 'Reading';
  zoom?: number;
};
export type Entry = {
  id: string;
  hash: string;
  title: string;
  kind: 'PDF' | 'TXT' | 'Notes';
  created: number;
  count?: number;
  excerpt?: string;
  position?: Position;
  mark?: Position;
  temporary?: boolean;
  cloudDocId?: string;
};
export type Block = { id: string; start: number; end: number; tag?: string; box?: number[] };
export type Version = {
  text: string;
  revision: string;
  blocks: Block[];
  search: string;
  mapping: Uint32Array;
};
export type Page = {
  number: number;
  label?: string;
  local: Version;
  raw?: string;
  uncertain?: boolean;
  ocr?: Version;
  correction?: Version;
};
export type Answer = {
  explanation: string;
  quote: string;
  blockId: string;
  start: number;
  end: number;
};
export type CachedLesson = {
  lesson: VerifiedLesson;
  model: string;
  mode: LessonMode;
  language: LessonLanguage;
  revision: string;
  createdAt: number;
};
export type QuizAttempt = {
  id: string;
  page: number;
  concept: string;
  questionId: string;
  correct: boolean;
  chosenIndex: number;
  ts: number;
};
export type AdaptNote = {
  simpleExplanation: string;
  analogy: string;
  takeaway: string;
  quote: string;
  blockId: string;
  page?: number;
  revision: string;
};
export type ConceptMastery = {
  docId: string;
  concept: string;
  hits: number;
  misses: number;
  lastSeen: number;
  adaptNote?: AdaptNote;
};
type Content = Blob | string;
interface LibraryDB extends DBSchema {
  books: { key: string; value: Entry; indexes: { hash: string } };
  content: { key: string; value: Content };
  pages: { key: [string, number]; value: Page };
  answers: { key: [string, number, string]; value: Answer };
  lessons: { key: [string, number, string]; value: CachedLesson };
  attempts: { key: [string, string]; value: QuizAttempt };
  mastery: { key: [string, string]; value: ConceptMastery };
}

type MemoryRecord = {
  data: Content;
  pages: Map<number, Page>;
  answers: Map<string, Answer>;
  lessons: Map<string, CachedLesson>;
  attempts: Map<string, QuizAttempt>;
  mastery: Map<string, ConceptMastery>;
};

export class ScopeChangedError extends Error {
  constructor() {
    super('Account scope changed before the operation completed.');
    this.name = 'ScopeChangedError';
  }
}

type OpContext = {
  scope: string;
  dbName: string;
  epoch: number;
};

let activeScope: string = GUEST_SCOPE;
let scopeEpoch = 0;
let database: Promise<IDBPDatabase<LibraryDB>> | undefined;
let databaseName: string | undefined;

// Separate volatile fallback maps keyed by scope so temporary items never leak across identities.
const scopedMemory = new Map<string, Map<string, MemoryRecord>>();

function memoryFor(scope: string): Map<string, MemoryRecord> {
  let map = scopedMemory.get(scope);
  if (!map) {
    map = new Map();
    scopedMemory.set(scope, map);
  }
  return map;
}

export function getActiveScope(): string {
  return activeScope;
}

export function getActiveDbName(): string {
  return dbNameForScope(activeScope);
}

export function getScopeEpoch(): number {
  return scopeEpoch;
}

/**
 * Switches the active repository namespace. Immediately closes any open
 * IndexedDB handle, clears the outgoing scope's volatile in-memory fallback,
 * and increments the epoch so in-flight work from the previous identity is fenced off.
 */
export function setActiveScope(nextScope: string): string {
  const normalized = isValidScope(nextScope) ? nextScope : GUEST_SCOPE;
  const previousScope = activeScope;

  if (previousScope === normalized) {
    return activeScope;
  }

  scopeEpoch += 1;
  activeScope = normalized;

  // Close the outgoing IndexedDB handle asynchronously without blocking callers.
  const closing = database;
  database = undefined;
  databaseName = undefined;
  if (closing) {
    void closing
      .then((handle) => {
        try {
          handle.close();
        } catch {
          /* Handle may already be closed. */
        }
      })
      .catch(() => {
        /* Connection failed to open; nothing to close. */
      });
  }

  // Drop temporary in-memory records from the previous identity.
  scopedMemory.delete(previousScope);

  return activeScope;
}

/**
 * Explicit helper for clearing the current scope's volatile memory and closing
 * the active DB handle (used on sign-out and in isolated tests).
 */
export function closeActiveDatabase() {
  scopeEpoch += 1;
  const closing = database;
  database = undefined;
  databaseName = undefined;
  if (closing) {
    void closing
      .then((handle) => {
        try {
          handle.close();
        } catch {
          /* Already closed. */
        }
      })
      .catch(() => {});
  }
  scopedMemory.delete(activeScope);
}

function captureContext(explicitScope?: string): OpContext {
  const scope = explicitScope && isValidScope(explicitScope) ? explicitScope : activeScope;
  return {
    scope,
    dbName: dbNameForScope(scope),
    epoch: scopeEpoch,
  };
}

function isStale(ctx: OpContext): boolean {
  return ctx.epoch !== scopeEpoch || ctx.scope !== activeScope;
}

function connect(dbName: string) {
  return openDB<LibraryDB>(dbName, 2, {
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

async function dbFor(ctx: OpContext): Promise<IDBPDatabase<LibraryDB>> {
  if (isStale(ctx)) throw new ScopeChangedError();
  if (!database || databaseName !== ctx.dbName) {
    databaseName = ctx.dbName;
    database = connect(ctx.dbName);
  }
  const handle = await database;
  if (isStale(ctx)) throw new ScopeChangedError();
  return handle;
}

// A page can disappear between the read and write of an IndexedDB transaction.
// Keep just the pending locator (never content) until the transaction commits,
// scoped to the owning account/guest namespace.
const fields = ['mark', 'position'] as const;
function journal(scope: string, id: string, field: (typeof fields)[number]) {
  return pendingJournalKey(scope, id, field);
}
function recover(scope: string, entry: Entry, field: (typeof fields)[number]) {
  try {
    if (typeof window === 'undefined') return;
    const item = localStorage.getItem(journal(scope, entry.id, field));
    if (!item) return;
    const value = JSON.parse(item).value;
    if (value === null && field === 'mark') return { mark: undefined };
    if (
      !value ||
      (!Number.isInteger(value.offset) && !entry.count) ||
      !Number.isFinite(value.offset) ||
      value.offset < 0
    )
      return;
    if (
      entry.count &&
      (!Number.isInteger(value.page) ||
        value.page < 1 ||
        value.page > entry.count ||
        value.offset > 1)
    )
      return;
    return { [field]: value };
  } catch {
    /* IndexedDB can still work without localStorage. */
  }
}

export async function list(expectedScope?: string): Promise<Entry[]> {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return [];
  const handle = await dbFor(ctx);
  const entries = await handle.getAll('books');
  if (isStale(ctx)) return [];
  return Promise.all(
    entries
      .sort((a, b) => b.created - a.created)
      .map(async (entry) => {
        if (isStale(ctx)) return entry;
        for (const field of fields) {
          const values = recover(ctx.scope, entry, field);
          if (values && !isStale(ctx)) {
            Object.assign(entry, values);
            await patchInContext(ctx, entry.id, values).catch(() => {});
          }
        }
        return entry;
      }),
  );
}

export async function insert(
  entry: Entry,
  data: Content,
  signal: AbortSignal,
  expectedScope?: string,
) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) throw new ScopeChangedError();
  if (entry.temporary) {
    memoryFor(ctx.scope).set(entry.id, {
      data,
      pages: new Map(),
      answers: new Map(),
      lessons: new Map(),
      attempts: new Map(),
      mastery: new Map(),
    });
    return;
  }
  const handle = await dbFor(ctx);
  signal.throwIfAborted();
  if (isStale(ctx)) throw new ScopeChangedError();
  const tx = handle.transaction(['books', 'content'], 'readwrite');
  const abort = () => {
    try {
      tx.abort();
    } catch {
      /* transaction already completed */
    }
  };
  signal.addEventListener('abort', abort);
  try {
    await tx.objectStore('books').add(entry);
    await tx.objectStore('content').add(data, entry.id);
    if (isStale(ctx)) {
      abort();
      throw new ScopeChangedError();
    }
    await tx.done;
  } catch (error) {
    abort();
    await tx.done.catch(() => {});
    throw error;
  } finally {
    signal.removeEventListener('abort', abort);
  }
}

export async function content(id: string, expectedScope?: string) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return undefined;
  const temp = memoryFor(ctx.scope).get(id);
  if (temp) return temp.data;
  const result = await (await dbFor(ctx)).get('content', id);
  return isStale(ctx) ? undefined : result;
}

async function patchInContext(ctx: OpContext, id: string, values: Partial<Entry>) {
  if (isStale(ctx)) return;
  if (memoryFor(ctx.scope).has(id)) return;
  const field = fields.find((f) => Object.hasOwn(values, f));
  const key = field && journal(ctx.scope, id, field);
  let pending: string | undefined;
  if (field && key && typeof window !== 'undefined') {
    try {
      pending = JSON.stringify({ value: values[field] ?? null, token: crypto.randomUUID() });
      localStorage.setItem(key, pending);
    } catch {
      /* No recovery journal if storage is restricted. */
    }
  }
  const tx = (await dbFor(ctx)).transaction('books', 'readwrite');
  const old = await tx.store.get(id);
  if (isStale(ctx)) {
    try {
      tx.abort();
    } catch {}
    await tx.done.catch(() => {});
    return;
  }
  if (old) await tx.store.put({ ...old, ...values });
  await tx.done;
  if (key && pending && !isStale(ctx)) {
    try {
      if (localStorage.getItem(key) === pending) localStorage.removeItem(key);
    } catch {}
  }
}

export async function patch(id: string, values: Partial<Entry>, expectedScope?: string) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return;
  return patchInContext(ctx, id, values);
}

function owned(id: string, page?: number) {
  const prefix = page === undefined ? [id] : [id, page];
  return IDBKeyRange.bound(prefix, [...prefix, []]);
}

export async function erase(id: string, expectedScope?: string) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return;
  if (memoryFor(ctx.scope).delete(id)) return;
  const tx = (await dbFor(ctx)).transaction(
    ['books', 'content', 'pages', 'answers', 'lessons', 'attempts', 'mastery'],
    'readwrite',
  );
  await Promise.all([
    tx.objectStore('books').delete(id),
    tx.objectStore('content').delete(id),
    tx.objectStore('pages').delete(owned(id)),
    tx.objectStore('answers').delete(owned(id)),
    tx.objectStore('lessons').delete(owned(id)),
    tx.objectStore('attempts').delete(owned(id)),
    tx.objectStore('mastery').delete(owned(id)),
    tx.done,
  ]);
  try {
    if (typeof window !== 'undefined')
      for (const field of fields) localStorage.removeItem(journal(ctx.scope, id, field));
  } catch {}
}

export async function readPage(id: string, n: number, expectedScope?: string) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return undefined;
  const temp = memoryFor(ctx.scope).get(id);
  if (temp) return temp.pages.get(n);
  const result = await (await dbFor(ctx)).get('pages', [id, n]);
  return isStale(ctx) ? undefined : result;
}

export async function pageNumbers(id: string, expectedScope?: string) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return [];
  const temp = memoryFor(ctx.scope).get(id);
  if (temp) return [...temp.pages.keys()];
  const keys = await (await dbFor(ctx)).getAllKeys('pages', owned(id));
  return isStale(ctx) ? [] : keys.map((key) => key[1]);
}

// Every derived write checks ownership and active account scope in the same transaction.
export async function writePage(
  id: string,
  page: Page,
  layer: 'local' | 'ocr' | 'correction',
  expectedScope?: string,
) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) throw new ScopeChangedError();
  const n = page.number;
  const temp = memoryFor(ctx.scope).get(id);
  function merge(old?: Page) {
    return old ? (layer === 'local' ? old : { ...old, [layer]: page[layer] }) : page;
  }
  if (temp) {
    const saved = merge(temp.pages.get(n));
    temp.pages.set(n, saved);
    if (layer !== 'local') {
      temp.answers.clear();
      temp.lessons.clear();
    }
    return saved;
  }
  const tx = (await dbFor(ctx)).transaction(['books', 'pages', 'answers', 'lessons'], 'readwrite');
  if (!(await tx.objectStore('books').getKey(id))) throw Error('Document removed.');
  const store = tx.objectStore('pages');
  const saved = merge(await store.get([id, n]));
  if (isStale(ctx)) {
    try {
      tx.abort();
    } catch {}
    await tx.done.catch(() => {});
    throw new ScopeChangedError();
  }
  await store.put(saved, [id, n]);
  if (layer !== 'local') {
    await tx.objectStore('answers').delete(owned(id, n));
    await tx.objectStore('lessons').delete(owned(id, n));
  }
  await tx.done;
  return saved;
}

export async function answer(
  id: string,
  n: number,
  key: string,
  revision: string,
  value?: Answer,
  expectedScope?: string,
) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return undefined;
  const temp = memoryFor(ctx.scope).get(id);
  if (temp) {
    if (value) temp.answers.set(key, value);
    return temp.answers.get(key);
  }
  const tx = (await dbFor(ctx)).transaction(['books', 'pages', 'answers'], 'readwrite');
  if (!(await tx.objectStore('books').getKey(id))) return;
  if (n) {
    const page = await tx.objectStore('pages').get([id, n]);
    if ((page?.correction ?? page?.ocr ?? page?.local)?.revision !== revision) return;
  }
  if (isStale(ctx)) {
    try {
      tx.abort();
    } catch {}
    await tx.done.catch(() => {});
    return undefined;
  }
  const store = tx.objectStore('answers');
  if (value) await store.put(value, [id, n, key]);
  const result = value ?? (await store.get([id, n, key]));
  await tx.done;
  return isStale(ctx) ? undefined : result;
}

export async function cachedLesson(
  id: string,
  n: number,
  key: string,
  revision: string,
  value?: CachedLesson,
  expectedScope?: string,
) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return undefined;
  const temp = memoryFor(ctx.scope).get(id);
  if (temp) {
    if (value) temp.lessons.set(key, value);
    return temp.lessons.get(key);
  }
  const tx = (await dbFor(ctx)).transaction(['books', 'pages', 'lessons'], 'readwrite');
  if (!(await tx.objectStore('books').getKey(id))) return;
  if (n) {
    const page = await tx.objectStore('pages').get([id, n]);
    if ((page?.correction ?? page?.ocr ?? page?.local)?.revision !== revision) return;
  }
  if (isStale(ctx)) {
    try {
      tx.abort();
    } catch {}
    await tx.done.catch(() => {});
    return undefined;
  }
  const store = tx.objectStore('lessons');
  if (value) await store.put(value, [id, n, key]);
  const result = value ?? (await store.get([id, n, key]));
  await tx.done;
  return isStale(ctx) ? undefined : result;
}

export async function recordAttempt(id: string, attempt: QuizAttempt, expectedScope?: string) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return undefined;
  const temp = memoryFor(ctx.scope).get(id);
  if (temp) {
    temp.attempts.set(attempt.id, attempt);
    const prev = temp.mastery.get(attempt.concept) ?? {
      docId: id,
      concept: attempt.concept,
      hits: 0,
      misses: 0,
      lastSeen: 0,
    };
    const updated: ConceptMastery = {
      ...prev,
      hits: prev.hits + (attempt.correct ? 1 : 0),
      misses: prev.misses + (attempt.correct ? 0 : 1),
      lastSeen: attempt.ts,
    };
    temp.mastery.set(attempt.concept, updated);
    return updated;
  }
  const tx = (await dbFor(ctx)).transaction(['books', 'attempts', 'mastery'], 'readwrite');
  if (!(await tx.objectStore('books').getKey(id))) return;
  if (isStale(ctx)) {
    try {
      tx.abort();
    } catch {}
    await tx.done.catch(() => {});
    return undefined;
  }
  await tx.objectStore('attempts').put(attempt, [id, attempt.id]);
  const masteryStore = tx.objectStore('mastery');
  const prev = (await masteryStore.get([id, attempt.concept])) ?? {
    docId: id,
    concept: attempt.concept,
    hits: 0,
    misses: 0,
    lastSeen: 0,
  };
  const updated: ConceptMastery = {
    ...prev,
    hits: prev.hits + (attempt.correct ? 1 : 0),
    misses: prev.misses + (attempt.correct ? 0 : 1),
    lastSeen: attempt.ts,
  };
  await masteryStore.put(updated, [id, attempt.concept]);
  await tx.done;
  return isStale(ctx) ? undefined : updated;
}

export async function saveAdaptNote(
  id: string,
  concept: string,
  adaptNote: AdaptNote,
  expectedScope?: string,
) {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return undefined;
  const temp = memoryFor(ctx.scope).get(id);
  if (temp) {
    const prev = temp.mastery.get(concept) ?? {
      docId: id,
      concept,
      hits: 0,
      misses: 0,
      lastSeen: Date.now(),
    };
    const updated = { ...prev, adaptNote };
    temp.mastery.set(concept, updated);
    return updated;
  }
  const tx = (await dbFor(ctx)).transaction(['books', 'mastery'], 'readwrite');
  if (!(await tx.objectStore('books').getKey(id))) return;
  if (isStale(ctx)) {
    try {
      tx.abort();
    } catch {}
    await tx.done.catch(() => {});
    return undefined;
  }
  const masteryStore = tx.objectStore('mastery');
  const prev = (await masteryStore.get([id, concept])) ?? {
    docId: id,
    concept,
    hits: 0,
    misses: 0,
    lastSeen: Date.now(),
  };
  const updated = { ...prev, adaptNote };
  await masteryStore.put(updated, [id, concept]);
  await tx.done;
  return isStale(ctx) ? undefined : updated;
}

export async function listMastery(id?: string, expectedScope?: string): Promise<ConceptMastery[]> {
  const ctx = captureContext(expectedScope);
  if (isStale(ctx)) return [];
  const mem = memoryFor(ctx.scope);
  if (id) {
    const temp = mem.get(id);
    if (temp) return [...temp.mastery.values()];
    const rows = await (await dbFor(ctx)).getAll('mastery', owned(id));
    return isStale(ctx) ? [] : rows;
  }
  const stored = await (await dbFor(ctx)).getAll('mastery');
  if (isStale(ctx)) return [];
  const volatile = [...mem.values()].flatMap((entry) => [...entry.mastery.values()]);
  return [...stored, ...volatile];
}
