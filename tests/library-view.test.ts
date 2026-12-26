import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Entry } from '@/lib/repository';
import {
  createMissingFileSet,
  filterStaleLessons,
  formatEntryExcerpt,
  formatEntryProgress,
  formatLessonMeta,
  getEntryActivityLabel,
  getLibraryPaginationSlice,
  getValidLastOpenedId,
  groupLessonsByDoc,
  normalizeSearchText,
  searchLibrary,
  sortLibraryEntries,
  type LibraryLessonSummary,
} from '@/lib/library-view';

function makeEntry(overrides: Partial<Entry> & { id: string; title: string }): Entry {
  return {
    hash: `hash-${overrides.id}`,
    kind: 'PDF',
    created: Date.UTC(2026, 11, 20, 10, 0, 0),
    ...overrides,
  };
}

const SAMPLE_ENTRIES: Entry[] = [
  makeEntry({
    id: 'pdf-thermo',
    title: 'Thermodynamics Fundamentals',
    kind: 'PDF',
    created: Date.UTC(2026, 11, 10),
    count: 100,
    position: { page: 25, offset: 0.4, mode: 'Reading' },
    excerpt: 'Energy conservation and entropy in closed thermodynamic systems.',
  }),
  makeEntry({
    id: 'kn-physics',
    title: 'ಭೌತಶಾಸ್ತ್ರ ಅಧ್ಯಾಯ 1 — ಚಲನೆಯ ನಿಯಮಗಳು',
    kind: 'PDF',
    created: Date.UTC(2026, 11, 22),
    count: 42,
    excerpt: 'ನ್ಯೂಟನ್ ಅವರ ಚಲನೆಯ ನಿಯಮಗಳು ಮತ್ತು ಬಲದ ಪರಿಕಲ್ಪನೆ.',
  }),
  makeEntry({
    id: 'hi-history',
    title: 'आधुनिक भारतीय इतिहास — स्वतंत्रता संग्राम',
    kind: 'TXT',
    created: Date.UTC(2026, 11, 18),
    excerpt: 'उन्नीसवीं सदी के सामाजिक और राजनीतिक सुधार आंदोलन।',
  }),
  makeEntry({
    id: 'notes-exam',
    title: 'Quick Formula Notes',
    kind: 'Notes',
    created: Date.UTC(2026, 11, 24),
    count: 12, // Bogus count: Notes must STILL hide percentages
    position: { page: 6, offset: 120 },
    excerpt: 'PV = nRT, ΔU = Q - W, Carnot efficiency.',
    temporary: true,
  }),
];

const SAMPLE_LESSONS: LibraryLessonSummary[] = [
  {
    id: 'lesson-1',
    docId: 'pdf-thermo',
    title: 'First Law of Thermodynamics',
    page: 25,
    mode: 'visual',
    language: 'en',
    updatedAt: Date.UTC(2026, 11, 23),
    nodeCount: 5,
  },
  {
    id: 'lesson-2',
    docId: 'kn-physics',
    title: 'ನ್ಯೂಟನ್‌ನ ಮೊದಲ ನಿಯಮ',
    page: 3,
    mode: 'simplified',
    language: 'kn',
    updatedAt: Date.UTC(2026, 11, 25),
    nodeCount: 4,
  },
  {
    id: 'lesson-3',
    docId: 'hi-history',
    title: '1857 का विद्रोह',
    mode: 'exam',
    language: 'hi',
    updatedAt: Date.UTC(2026, 11, 21),
    nodeCount: 1,
  },
  {
    id: 'lesson-stale',
    docId: 'deleted-doc-id',
    title: 'Orphaned lesson should be excluded',
    mode: 'visual',
    language: 'en',
    updatedAt: Date.UTC(2026, 11, 26),
  },
  {
    id: 'lesson-1', // duplicate id should be deduplicated
    docId: 'pdf-thermo',
    title: 'Duplicate First Law Lesson',
  },
];

test('normalizeSearchText handles case, whitespace, and Unicode NFC normalization', () => {
  assert.equal(normalizeSearchText('  Thermo\n\tDynamics  '), 'thermo dynamics');
  // Hindi combining nukta (NFD vs NFC)
  const nfc = 'विद्रोह'.normalize('NFC');
  const nfd = 'विद्रोह'.normalize('NFD');
  assert.equal(normalizeSearchText(nfc), normalizeSearchText(nfd));
  // Kannada composed vs decomposed vowel sign / zero-width spacing
  const knNfc = 'ನ್ಯೂಟನ್'.normalize('NFC');
  const knNfd = 'ನ್ಯೂಟನ್'.normalize('NFD');
  assert.equal(normalizeSearchText(knNfc), normalizeSearchText(knNfd));
  // Devanagari composed vs decomposed accented char (e.g. क़)
  const qaNfc = '\u0958'.normalize('NFC');
  const qaNfd = '\u0915\u093C'.normalize('NFD');
  assert.equal(normalizeSearchText(qaNfc), normalizeSearchText(qaNfd));
});

test('getValidLastOpenedId and sortLibraryEntries promote only valid lastOpenedId without mutating input', () => {
  const originalIds = SAMPLE_ENTRIES.map((e) => e.id);
  assert.equal(getValidLastOpenedId(SAMPLE_ENTRIES, 'pdf-thermo'), 'pdf-thermo');
  assert.equal(getValidLastOpenedId(SAMPLE_ENTRIES, 'nonexistent'), undefined);
  assert.equal(getValidLastOpenedId(SAMPLE_ENTRIES, undefined), undefined);

  const promoted = sortLibraryEntries(SAMPLE_ENTRIES, { lastOpenedId: 'pdf-thermo' });
  assert.equal(promoted[0].id, 'pdf-thermo');
  assert.equal(promoted[1].id, 'notes-exam'); // newest created
  assert.equal(promoted[2].id, 'kn-physics');
  assert.equal(promoted[3].id, 'hi-history');

  const invalid = sortLibraryEntries(SAMPLE_ENTRIES, { lastOpenedId: 'missing-id' });
  assert.equal(invalid[0].id, 'notes-exam');

  // Input array must remain untouched
  assert.deepEqual(
    SAMPLE_ENTRIES.map((e) => e.id),
    originalIds,
  );
});

test('formatEntryProgress hides percentages for Notes, TXT, unopened PDFs, and invalid page counts', () => {
  assert.deepEqual(formatEntryProgress(SAMPLE_ENTRIES[0]), {
    label: 'Page 25 of 100',
    percent: 25,
    showPercent: true,
    currentPage: 25,
    totalPages: 100,
  });

  // Unopened PDF shows page count without fake 0%
  assert.deepEqual(formatEntryProgress(SAMPLE_ENTRIES[1]), {
    label: '42 pages',
    showPercent: false,
    totalPages: 42,
  });

  // Single-page unopened PDF uses singular label
  assert.deepEqual(
    formatEntryProgress(makeEntry({ id: 'one', title: 'One', kind: 'PDF', count: 1 })),
    { label: '1 page', showPercent: false, totalPages: 1 },
  );

  // TXT hides percentage
  assert.deepEqual(formatEntryProgress(SAMPLE_ENTRIES[2]), {
    label: 'TXT',
    showPercent: false,
  });

  // Notes ALWAYS hides percentage even if count & position.page are populated
  assert.deepEqual(formatEntryProgress(SAMPLE_ENTRIES[3]), {
    label: 'Notes',
    showPercent: false,
  });

  // Invalid totals & out-of-range pages
  assert.equal(
    formatEntryProgress(makeEntry({ id: 'bad0', title: 'Zero', count: 0, position: { page: 1, offset: 0 } })).showPercent,
    false,
  );
  assert.equal(
    formatEntryProgress(makeEntry({ id: 'badneg', title: 'Neg', count: -5, position: { page: 1, offset: 0 } })).showPercent,
    false,
  );
  assert.equal(
    formatEntryProgress(makeEntry({ id: 'badnan', title: 'NaN', count: Number.NaN, position: { page: 1, offset: 0 } })).showPercent,
    false,
  );
  assert.equal(
    formatEntryProgress(makeEntry({ id: 'badfloat', title: 'Float', count: 12.5, position: { page: 2, offset: 0 } })).showPercent,
    false,
  );
  assert.equal(
    formatEntryProgress(makeEntry({ id: 'oob', title: 'OOB', count: 10, position: { page: 15, offset: 0 } })).showPercent,
    false,
  );
});

test('getEntryActivityLabel never labels Entry.created as last read or last opened', () => {
  assert.equal(getEntryActivityLabel(SAMPLE_ENTRIES[0], true), 'Last opened');
  const nonLastLabel = getEntryActivityLabel(SAMPLE_ENTRIES[0], false);
  assert.match(nonLastLabel, /^Added /);
  assert.doesNotMatch(nonLastLabel, /last read|last opened/i);

  const noDate = makeEntry({ id: 'nodate', title: 'No Date', created: 0 });
  assert.equal(getEntryActivityLabel(noDate, false), 'Not opened yet');
});

test('formatEntryExcerpt preserves Kannada/Hindi graphemes cleanly', () => {
  assert.equal(formatEntryExcerpt(undefined), '');
  assert.equal(formatEntryExcerpt('   \n\t  '), '');
  const longIndic = 'ನ್ಯೂಟನ್ ಅವರ ಚಲನೆಯ ನಿಯಮಗಳು '.repeat(20);
  const shortened = formatEntryExcerpt(longIndic, 40);
  assert.ok(shortened.endsWith('…'));
  assert.ok(shortened.length < longIndic.length);
  // Must not contain lone UTF-16 surrogates
  assert.equal(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(shortened), false);
});

test('filterStaleLessons, groupLessonsByDoc, and formatLessonMeta behave truthfully', () => {
  const valid = filterStaleLessons(SAMPLE_LESSONS, SAMPLE_ENTRIES);
  assert.equal(valid.length, 3);
  assert.deepEqual(
    valid.map((l) => l.id),
    ['lesson-2', 'lesson-1', 'lesson-3'], // sorted newest updatedAt first
  );

  const grouped = groupLessonsByDoc(valid);
  assert.equal(grouped.get('pdf-thermo')?.length, 1);
  assert.equal(grouped.get('deleted-doc-id'), undefined);

  assert.equal(formatLessonMeta(valid[1]), 'Page 25 · Visual lesson · English · 5 concepts');
  assert.equal(formatLessonMeta(valid[2]), 'Exam prep · हिन्दी · 1 concept');
  assert.equal(formatLessonMeta(valid[0]), 'Page 3 · Simplified · ಕನ್ನಡ · 4 concepts');
});

test('searchLibrary distinguishes empty vs filtered-empty vs populated and searches multilingual text and lessons', () => {
  const emptyResult = searchLibrary([], SAMPLE_LESSONS, '');
  assert.equal(emptyResult.state, 'empty');
  assert.equal(emptyResult.entries.length, 0);
  assert.equal(emptyResult.lessons.length, 0);
  assert.equal(emptyResult.totalValidLessons, 0);

  const populated = searchLibrary(SAMPLE_ENTRIES, SAMPLE_LESSONS, '', {
    lastOpenedId: 'pdf-thermo',
    missingFileIds: ['kn-physics', ''],
  });
  assert.equal(populated.state, 'populated');
  assert.equal(populated.validLastOpenedId, 'pdf-thermo');
  assert.equal(populated.lastOpenedEntry?.id, 'pdf-thermo');
  assert.equal(populated.missingFileSet.has('kn-physics'), true);
  assert.equal(populated.missingFileSet.size, 1);
  assert.equal(populated.entries[0].id, 'pdf-thermo');

  // Kannada search matches title and lesson
  const knMatch = searchLibrary(SAMPLE_ENTRIES, SAMPLE_LESSONS, 'ನ್ಯೂಟನ್‌ನ'.normalize('NFD'));
  assert.equal(knMatch.state, 'populated');
  assert.equal(knMatch.entries.map((e) => e.id).join(','), 'kn-physics');
  assert.equal(knMatch.lessons.map((l) => l.id).join(','), 'lesson-2');

  // Hindi search matches lesson title -> surfaces parent doc too
  const hiMatch = searchLibrary(SAMPLE_ENTRIES, SAMPLE_LESSONS, 'विद्रोह'.normalize('NFD'));
  assert.equal(hiMatch.state, 'populated');
  assert.deepEqual(
    hiMatch.entries.map((e) => e.id),
    ['hi-history'],
  );
  assert.deepEqual(
    hiMatch.lessons.map((l) => l.id),
    ['lesson-3'],
  );

  // Language alias search finds Kannada lessons & parent docs
  const langMatch = searchLibrary(SAMPLE_ENTRIES, SAMPLE_LESSONS, 'kannada');
  assert.equal(langMatch.state, 'populated');
  assert.deepEqual(
    langMatch.entries.map((e) => e.id),
    ['kn-physics'],
  );

  // Kind filter matches Notes
  const kindMatch = searchLibrary(SAMPLE_ENTRIES, SAMPLE_LESSONS, 'notes');
  assert.equal(kindMatch.state, 'populated');
  assert.deepEqual(
    kindMatch.entries.map((e) => e.id),
    ['notes-exam'],
  );

  // Filtered-empty when entries exist but nothing matches query
  const noMatch = searchLibrary(SAMPLE_ENTRIES, SAMPLE_LESSONS, 'quantum-nonexistent-xyz');
  assert.equal(noMatch.state, 'filtered-empty');
  assert.equal(noMatch.entries.length, 0);
  assert.equal(noMatch.lessons.length, 0);
  assert.equal(noMatch.totalEntries, 4);

  // Missing file set helper
  const missing = createMissingFileSet(['a', 'b', 'a', '']);
  assert.equal(missing.size, 2);
  assert.equal(missing.has('a'), true);
});

test('getLibraryPaginationSlice handles large lists cleanly', () => {
  const many = Array.from({ length: 160 }, (_, idx) =>
    makeEntry({ id: `doc-${idx}`, title: `Book ${idx}` }),
  );
  const first = getLibraryPaginationSlice(many, 24);
  assert.equal(first.visible.length, 24);
  assert.equal(first.remaining, 136);
  assert.equal(first.hasMore, true);

  const all = getLibraryPaginationSlice(many, 200);
  assert.equal(all.visible.length, 160);
  assert.equal(all.remaining, 0);
  assert.equal(all.hasMore, false);

  const badLimit = getLibraryPaginationSlice(many, Number.POSITIVE_INFINITY);
  assert.equal(badLimit.visible.length, 160);
  assert.equal(badLimit.hasMore, false);
});

test('library-view modules have zero IndexedDB, localStorage, Supabase, or router coupling', () => {
  const root = path.resolve(process.cwd());
  const files = [
    'lib/library-view/index.ts',
    'components/library-view/index.ts',
    'components/library-view/library-view.tsx',
  ];

  for (const rel of files) {
    const source = readFileSync(path.join(root, rel), 'utf8');
    assert.doesNotMatch(source, /supabase/i, `${rel} must not reference Supabase`);
    assert.doesNotMatch(source, /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/, `${rel} must not access browser storage directly`);
    assert.doesNotMatch(source, /from ['"]next\/navigation['"]/, `${rel} must remain router-agnostic`);
    assert.doesNotMatch(source, /from ['"]idb['"]/, `${rel} must not import idb`);
    // Ensure lib/repository is imported as type-only only
    const repoImports = source.match(/import\s+(?!type\b)[^;]*from\s+['"]@\/lib\/repository['"]/);
    assert.equal(repoImports, null, `${rel} must use type-only imports from @/lib/repository`);
  }
});
