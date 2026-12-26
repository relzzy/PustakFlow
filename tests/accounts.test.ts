import { test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { randomUUID } from 'node:crypto';
import * as repo from '../lib/repository';
import { version } from '../lib/source';
import {
  GUEST_SCOPE,
  LEGACY_DB_NAME,
  appearanceKeyForScope,
  changeSignalKey,
  dbNameForScope,
  normalizeDisplayName,
  normalizeLanguage,
  normalizePaths,
  normalizeTourCheckpoint,
  pendingJournalKey,
  safeNextPath,
  scopeForUser,
  studyPlanKeyForScope,
} from '../lib/auth/scope';
import {
  dismissLegacyMigration,
  inspectLegacyLibrary,
  migrateLegacyLibrary,
} from '../lib/auth/migration';
import { createSupabaseAccountAdapter } from '../lib/auth/remote';
import { createFakeSupabaseClient } from './fixtures/accounts/fake-supabase';

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mock: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key) {
      return store.get(key) ?? null;
    },
    key(index) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key) {
      store.delete(key);
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'window', { value: { localStorage: mock }, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: mock, configurable: true });
  return store;
}

test('safeNextPath allows local routes and blocks open redirects and auth loops', () => {
  assert.equal(safeNextPath('/read/abc?page=3#top'), '/read/abc?page=3#top');
  assert.equal(safeNextPath('/study-plan'), '/study-plan');
  assert.equal(safeNextPath('//evil.example/phish'), '/');
  assert.equal(safeNextPath('https://evil.example/'), '/');
  assert.equal(safeNextPath('/\\evil.example'), '/');
  assert.equal(safeNextPath('/ok\nheader'), '/');
  assert.equal(safeNextPath('/auth/callback?code=123'), '/');
  assert.equal(safeNextPath('/auth/sign-out'), '/');
  assert.equal(safeNextPath(null, '/fallback'), '/fallback');
});

test('scope helpers isolate database names and storage keys and never return legacy DB', () => {
  const a = scopeForUser('user-a-123');
  const b = scopeForUser('user-b-456');

  assert.equal(scopeForUser(null), GUEST_SCOPE);
  assert.equal(scopeForUser('bad/id with spaces'), GUEST_SCOPE);

  const dbGuest = dbNameForScope(GUEST_SCOPE);
  const dbA = dbNameForScope(a);
  const dbB = dbNameForScope(b);

  assert.notEqual(dbGuest, LEGACY_DB_NAME);
  assert.notEqual(dbA, LEGACY_DB_NAME);
  assert.notEqual(dbB, LEGACY_DB_NAME);
  assert.equal(new Set([dbGuest, dbA, dbB]).size, 3);

  assert.notEqual(appearanceKeyForScope(a), appearanceKeyForScope(b));
  assert.notEqual(studyPlanKeyForScope(a), studyPlanKeyForScope(b));
  assert.notEqual(changeSignalKey(a), changeSignalKey(b));
  assert.notEqual(
    pendingJournalKey(a, 'doc1', 'position'),
    pendingJournalKey(b, 'doc1', 'position'),
  );
});

test('normalization enforces bounds, dedupes learning paths, and validates tour checkpoints', () => {
  assert.equal(normalizeDisplayName('  Ananya\u0007  '), 'Ananya');
  assert.equal(normalizeDisplayName('x'.repeat(121)), '');
  assert.equal(normalizeLanguage('kn'), 'kn');
  assert.equal(normalizeLanguage('hi'), 'hi');
  assert.equal(normalizeLanguage('fr'), 'en');

  const paths = normalizePaths([
    { id: '', role: 'student', steps: ['school', 'cbse', 'class-10'], position: 1 },
    { id: '', role: 'student', steps: ['school', 'cbse', 'class-10'], position: 2 },
    { id: '', role: 'professional', steps: ['software', 'backend'], position: 0 },
  ]);
  assert.equal(paths.length, 2);
  assert.equal(paths[0].role, 'professional');
  assert.ok(paths[0].id.startsWith('lp-'));
  assert.equal(paths[1].role, 'student');

  assert.deepEqual(
    normalizeTourCheckpoint({ version: 1, step: 'select', status: 'active' }),
    { version: 1, step: 'select', status: 'active' },
  );
  assert.equal(
    normalizeTourCheckpoint({ version: 0, step: 'select', status: 'active' }),
    null,
  );
  assert.equal(
    normalizeTourCheckpoint({ version: 1, step: 'select', status: 'invalid' }),
    null,
  );
});

test('repository strictly isolates A -> sign out -> B -> guest including temp memory and stale calls', async () => {
  installMemoryLocalStorage();
  const scopeA = scopeForUser('acct-a-' + randomUUID());
  const scopeB = scopeForUser('acct-b-' + randomUUID());

  // User A creates persistent + temporary book and mastery entry.
  repo.setActiveScope(scopeA);
  const docA = randomUUID();
  const tempA = randomUUID();
  await repo.insert(
    { id: docA, hash: `hash-${docA}`, title: 'Book A', kind: 'TXT', created: 100 },
    'User A secret text',
    new AbortController().signal,
  );
  await repo.insert(
    { id: tempA, hash: `hash-${tempA}`, title: 'Temp A', kind: 'Notes', created: 101, temporary: true },
    'Temp A secret text',
    new AbortController().signal,
  );
  await repo.recordAttempt(docA, {
    id: 'att-a1',
    page: 1,
    concept: 'Optics',
    questionId: 'q1',
    correct: false,
    chosenIndex: 1,
    ts: 200,
  });

  assert.equal((await repo.list()).length, 1);
  assert.equal(await repo.content(tempA), 'Temp A secret text');
  assert.equal((await repo.listMastery()).length, 1);

  // Switch to User B: A's persistent data, temporary memory, and mastery must vanish.
  repo.setActiveScope(scopeB);
  assert.deepEqual(await repo.list(), []);
  assert.equal(await repo.content(docA), undefined);
  assert.equal(await repo.content(tempA), undefined);
  assert.deepEqual(await repo.listMastery(), []);

  // Stale call captured with scope A must be ignored/rejected.
  assert.deepEqual(await repo.list(scopeA), []);
  await assert.rejects(
    repo.insert(
      { id: randomUUID(), hash: randomUUID(), title: 'Late A', kind: 'TXT', created: 102 },
      'late',
      new AbortController().signal,
      scopeA,
    ),
    repo.ScopeChangedError,
  );

  // User B inserts their own book.
  const docB = randomUUID();
  await repo.insert(
    { id: docB, hash: `hash-${docB}`, title: 'Book B', kind: 'PDF', created: 300 },
    new Blob(['pdf-b']),
    new AbortController().signal,
  );
  assert.equal((await repo.list())[0]?.title, 'Book B');

  // Switch to guest: neither A nor B is visible.
  repo.setActiveScope(GUEST_SCOPE);
  assert.deepEqual(await repo.list(), []);
  assert.equal(await repo.content(docB), undefined);

  // Switch back to A: A's persistent book & mastery are still safely intact, temp was dropped on sign-out.
  repo.setActiveScope(scopeA);
  const aEntries = await repo.list();
  assert.equal(aEntries.length, 1);
  assert.equal(aEntries[0].title, 'Book A');
  assert.equal(await repo.content(tempA), undefined);
  assert.equal((await repo.listMastery())[0]?.concept, 'Optics');
});

test('explicit legacy migration preserves pustakflow DB, supports cancel, retry, and dedupe', async () => {
  installMemoryLocalStorage();

  // Seed legacy unscoped DB directly to emulate a pre-CHE-13 browser.
  const legacy = await openDB(LEGACY_DB_NAME, 2, {
    upgrade(db) {
      db.createObjectStore('books', { keyPath: 'id' }).createIndex('hash', 'hash', { unique: true });
      db.createObjectStore('content');
      db.createObjectStore('pages');
      db.createObjectStore('answers');
      db.createObjectStore('lessons');
      db.createObjectStore('attempts');
      db.createObjectStore('mastery');
    },
  });
  const doc1 = randomUUID();
  const doc2 = randomUUID();
  await legacy.put('books', { id: doc1, hash: `h-${doc1}`, title: 'Legacy 1', kind: 'TXT', created: 1 });
  await legacy.put('content', 'Legacy content 1', doc1);
  await legacy.put('pages', { number: 1, local: version('Page one', 1, 'rev-1') }, [doc1, 1]);
  await legacy.put('mastery', { docId: doc1, concept: 'Force', hits: 0, misses: 1, lastSeen: 10 }, [doc1, 'Force']);
  await legacy.put('books', { id: doc2, hash: `h-${doc2}`, title: 'Legacy 2', kind: 'TXT', created: 2 });
  await legacy.put('content', 'Legacy content 2', doc2);
  legacy.close();

  const targetScope = scopeForUser('migrated-' + randomUUID());
  const status = await inspectLegacyLibrary(targetScope);
  assert.equal(status.exists, true);
  assert.equal(status.documentCount, 2);
  assert.equal(status.migrated, false);

  // Canceled migration leaves no silent claim and keeps legacy untouched.
  const aborted = new AbortController();
  aborted.abort();
  const canceled = await migrateLegacyLibrary({ targetScope, signal: aborted.signal });
  assert.equal(canceled.canceled, true);
  assert.equal(canceled.copied, 0);

  // Real explicit migration copies everything.
  const firstRun = await migrateLegacyLibrary({ targetScope });
  assert.equal(firstRun.copied, 2);
  assert.equal(firstRun.failed, 0);

  repo.setActiveScope(targetScope);
  const migratedBooks = await repo.list();
  assert.equal(migratedBooks.length, 2);
  assert.equal(await repo.content(doc1), 'Legacy content 1');
  assert.equal((await repo.listMastery(doc1))[0]?.concept, 'Force');

  // Re-running (retry) skips duplicates cleanly.
  const retryRun = await migrateLegacyLibrary({ targetScope });
  assert.equal(retryRun.copied, 0);
  assert.equal(retryRun.skippedDuplicates, 2);

  // Original legacy DB is still preserved intact.
  const checkLegacy = await openDB(LEGACY_DB_NAME);
  assert.equal(await checkLegacy.count('books'), 2);
  checkLegacy.close();

  // Dismiss flag is scoped per account.
  const otherScope = scopeForUser('other-' + randomUUID());
  dismissLegacyMigration(otherScope);
  assert.equal((await inspectLegacyLibrary(otherScope)).dismissed, true);
});

test('Supabase account adapter persists owner data and isolates accounts cleanly', async () => {
  const userA = '00000000-0000-4000-8000-0000000000a1';
  const fakeA = createFakeSupabaseClient(userA);
  const adapterA = createSupabaseAccountAdapter(fakeA.client);

  await adapterA.saveDisplayName(userA, 'Reader A');
  await adapterA.saveLanguage(userA, 'kn');
  await adapterA.replacePaths(userA, [
    { role: 'student', steps: ['school', 'state', 'karnataka', 'class-10'] },
    { role: 'student', steps: ['school', 'state', 'karnataka', 'class-10'] },
  ]);
  await adapterA.saveTour(userA, { version: 1, step: 'preview', status: 'active' });

  const loaded = await adapterA.load(userA);
  assert.equal(loaded.displayName, 'Reader A');
  assert.equal(loaded.language, 'kn');
  assert.equal(loaded.paths.length, 1);
  assert.deepEqual(loaded.paths[0].steps, ['school', 'state', 'karnataka', 'class-10']);
  assert.deepEqual(loaded.tutorial, { version: 1, step: 'preview', status: 'active' });

  // Wrong-user write attempt rejected.
  const userB = '00000000-0000-4000-8000-0000000000b2';
  await assert.rejects(adapterA.saveDisplayName(userB, 'Spoof'));
});
