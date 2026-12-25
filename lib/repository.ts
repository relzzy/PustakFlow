import { openDB, type DBSchema } from 'idb';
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
type Content = Blob | string;
interface LibraryDB extends DBSchema {
  books: { key: string; value: Entry; indexes: { hash: string } };
  content: { key: string; value: Content };
  pages: { key: [string, number]; value: Page };
  answers: { key: [string, number, string]; value: Answer };
}
function connect() {
  return openDB<LibraryDB>('pustakflow', 1, {
    upgrade(db) {
      db.createObjectStore('books', { keyPath: 'id' }).createIndex('hash', 'hash', {
        unique: true,
      });
      db.createObjectStore('content');
      db.createObjectStore('pages');
      db.createObjectStore('answers');
    },
  });
}
let database: ReturnType<typeof connect> | undefined;
function db() {
  return (database ??= connect());
}
const memory = new Map<
  string,
  { data: Content; pages: Map<number, Page>; answers: Map<string, Answer> }
>();
// A page can disappear between the read and write of an IndexedDB transaction.
// Keep just the pending locator (never content) until the transaction commits.
const fields = ['mark', 'position'] as const;
function journal(id: string, field: (typeof fields)[number]) {
  return 'pustakflow.pending.' + id + '.' + field;
}
function recover(entry: Entry, field: (typeof fields)[number]) {
  try {
    if (typeof window === 'undefined') return;
    const item = localStorage.getItem(journal(entry.id, field));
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
export async function list() {
  const entries = await (await db()).getAll('books');
  return Promise.all(
    entries
      .sort((a, b) => b.created - a.created)
      .map(async (entry) => {
        for (const field of fields) {
          const values = recover(entry, field);
          if (values) {
            Object.assign(entry, values);
            await patch(entry.id, values).catch(() => {});
          }
        }
        return entry;
      }),
  );
}
export async function insert(entry: Entry, data: Content, signal: AbortSignal) {
  if (entry.temporary) {
    memory.set(entry.id, { data, pages: new Map(), answers: new Map() });
    return;
  }
  const database = await db();
  signal.throwIfAborted();
  const tx = database.transaction(['books', 'content'], 'readwrite');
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
    await tx.done;
  } catch (error) {
    abort();
    await tx.done.catch(() => {});
    throw error;
  } finally {
    signal.removeEventListener('abort', abort);
  }
}
export async function content(id: string) {
  return memory.get(id)?.data ?? (await db()).get('content', id);
}
export async function patch(id: string, values: Partial<Entry>) {
  if (memory.has(id)) return;
  const field = fields.find((f) => Object.hasOwn(values, f));
  const key = field && journal(id, field);
  let pending: string | undefined;
  if (field && key && typeof window !== 'undefined') {
    try {
      pending = JSON.stringify({ value: values[field] ?? null, token: crypto.randomUUID() });
      localStorage.setItem(key, pending);
    } catch {
      /* No recovery journal if storage is restricted. */
    }
  }
  const tx = (await db()).transaction('books', 'readwrite');
  const old = await tx.store.get(id);
  if (old) await tx.store.put({ ...old, ...values });
  await tx.done;
  if (key && pending) {
    try {
      if (localStorage.getItem(key) === pending) localStorage.removeItem(key);
    } catch {}
  }
}
function owned(id: string, page?: number) {
  const prefix = page === undefined ? [id] : [id, page];
  return IDBKeyRange.bound(prefix, [...prefix, []]);
}
export async function erase(id: string) {
  if (memory.delete(id)) return;
  const tx = (await db()).transaction(['books', 'content', 'pages', 'answers'], 'readwrite');
  await Promise.all([
    tx.objectStore('books').delete(id),
    tx.objectStore('content').delete(id),
    tx.objectStore('pages').delete(owned(id)),
    tx.objectStore('answers').delete(owned(id)),
    tx.done,
  ]);
  try {
    if (typeof window !== 'undefined')
      for (const field of fields) localStorage.removeItem(journal(id, field));
  } catch {}
}
export async function readPage(id: string, n: number) {
  const temp = memory.get(id);
  return temp ? temp.pages.get(n) : (await db()).get('pages', [id, n]);
}
export async function pageNumbers(id: string) {
  const temp = memory.get(id);
  return temp
    ? [...temp.pages.keys()]
    : (await (await db()).getAllKeys('pages', owned(id))).map((key) => key[1]);
}
// Every derived write checks ownership in the same transaction as the write.
export async function writePage(id: string, page: Page, layer: 'local' | 'ocr' | 'correction') {
  const n = page.number,
    temp = memory.get(id);
  function merge(old?: Page) {
    return old ? (layer === 'local' ? old : { ...old, [layer]: page[layer] }) : page;
  }
  if (temp) {
    const saved = merge(temp.pages.get(n));
    temp.pages.set(n, saved);
    if (layer !== 'local') temp.answers.clear();
    return saved;
  }
  const tx = (await db()).transaction(['books', 'pages', 'answers'], 'readwrite');
  if (!(await tx.objectStore('books').getKey(id))) throw Error('Document removed.');
  const store = tx.objectStore('pages'),
    saved = merge(await store.get([id, n]));
  await store.put(saved, [id, n]);
  if (layer !== 'local') await tx.objectStore('answers').delete(owned(id, n));
  await tx.done;
  return saved;
}
export async function answer(id: string, n: number, key: string, revision: string, value?: Answer) {
  const temp = memory.get(id);
  if (temp) {
    if (value) temp.answers.set(key, value);
    return temp.answers.get(key);
  }
  const tx = (await db()).transaction(['books', 'pages', 'answers'], 'readwrite');
  if (!(await tx.objectStore('books').getKey(id))) return;
  if (n) {
    const page = await tx.objectStore('pages').get([id, n]);
    if ((page?.correction ?? page?.ocr ?? page?.local)?.revision !== revision) return;
  }
  const store = tx.objectStore('answers');
  if (value) await store.put(value, [id, n, key]);
  const result = value ?? (await store.get([id, n, key]));
  await tx.done;
  return result;
}
