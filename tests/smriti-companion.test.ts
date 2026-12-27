import { test } from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import { version } from '../lib/source';
import { insert, erase, setActiveScope, writePage, type Entry } from '../lib/repository';
import {
  questionIntent,
  rankText,
  approvedPassage,
  citationsMatch,
  sourceHref,
} from '../lib/smriti-companion/search';
import { searchLibrary, passageStillCurrent } from '../lib/smriti-companion/library';
import { materializeCitations, passageSources } from '../lib/server/smriti/sources';
import { verifySmritiModelOutput } from '../lib/server/smriti/verify';
import { validateSmritiRequest } from '../lib/smriti-contract';

const source = { id: 'notes-private', title: 'Personal notes', revision: 'notes-1' };
const signal = new AbortController().signal;

test('plan shortcuts use local data, document questions still search the source', () => {
  for (const [q, expected] of [
    ['What should I study next?', 'next'],
    ['How long should I study today?', 'today'],
    ['Show my plan for tomorrow', 'tomorrow'],
    ['My weekly plan', 'week'],
    ['Which are my weak topics?', 'weak'],
    ['When is my exam?', 'exam'],
    ['Explain the study plan in my notes', 'search'],
    ['What causes evaporation?', 'search'],
    ['ನಾಳೆ ಏನು ಓದಲಿ?', 'tomorrow'],
    ['आज क्या पढ़ूँ?', 'today'],
  ])
    assert.equal(questionIntent(q), expected, q);
});

test('bounded Unicode search keeps offsets, matches Indic marks and returns no invented source', () => {
  const text = 'Clouds are white. '.repeat(100) + 'ನೀರು ಮತ್ತು ಮಳೆ. बादल और बारिश।';
  for (const q of ['ಮಳೆ', 'बारिश']) {
    const [hit] = rankText(source, text, q);
    assert.ok(hit.offset > 0);
    assert.ok(hit.text.includes(q));
    assert.equal(text.slice(hit.offset, hit.offset + hit.text.length), hit.text);
    assert.ok(hit.text.length <= 1100);
  }
  assert.equal(rankText(source, text, 'gravity').length, 0);
  assert.equal(rankText(source, text, 'What is it?').length, 0);
  assert.equal(rankText(source, 'Clouds. '.repeat(2000), 'clouds').length, 4);
});

test('a confirmed request omits local identity, resolves repeated exact citations and rejects wrong IDs', () => {
  const [hit] = rankText(source, 'Clouds form. Clouds form.', 'clouds');
  const passage = approvedPassage(hit);
  const payload = {
    version: 'smriti-1',
    language: 'en',
    confirmed: true,
    question: 'How?',
    passage,
  };
  assert.equal(validateSmritiRequest(payload).ok, true);
  assert.ok(!JSON.stringify(payload).includes(source.title));
  assert.ok(!JSON.stringify(payload).includes(source.id));
  const sources = passageSources(passage);
  const base = { status: 'grounded', answer: 'Clouds form.', suggestions: [], reason: '' };
  const verified = verifySmritiModelOutput(
    passage,
    materializeCitations({ ...base, citations: ['s2'] }, sources),
  );
  assert.ok(verified.ok && verified.response.status === 'grounded');
  const [citation] = verified.response.citations;
  assert.equal(citation.start, 13);
  assert.ok(citationsMatch(passage, [citation]));
  assert.ok(!citationsMatch(passage, [{ ...citation, quote: 'Wrong' }]));
  assert.ok(!citationsMatch(passage, [{ ...citation, page: 4 }]));
  assert.ok(!citationsMatch(passage, [{ ...citation, revision: 'old' }]));
  assert.equal(
    verifySmritiModelOutput(passage, materializeCitations({ ...base, citations: ['s0'] }, sources))
      .ok,
    false,
  );
  assert.match(sourceHref(hit, citation), /start=13&end=25&from=smriti/);
});

test('library search respects scopes, removed TXT sources, incomplete PDFs and corrected revisions', async () => {
  const a = 'user:smriti-test-a',
    b = 'user:smriti-test-b';
  const txt: Entry = { id: 'doc', kind: 'TXT', hash: 'h1', title: 'Note', created: 1 };
  const pdf: Entry = { ...txt, id: 'pdf', kind: 'PDF', hash: 'h2', title: 'Book', count: 4 };
  setActiveScope(a);
  await insert(txt, new Blob(['  A telescope.  ']), signal, a);
  await insert(pdf, new Blob([]), signal, a);
  const page = { number: 2, local: version('A star shines.', 2, 'p2') };
  await writePage(pdf.id, page, 'local', a);
  const entries = [txt, pdf];
  const { matches, incomplete } = await searchLibrary(entries, a, 'star', signal);
  assert.equal(incomplete, true);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].page, 2);
  assert.match(sourceHref(matches[0]), /page=2/);
  assert.equal(await passageStillCurrent(matches[0], a), true);
  await writePage(
    pdf.id,
    { ...page, correction: version('The moon shines.', 2, 'corrected') },
    'correction',
    a,
  );
  assert.equal(await passageStillCurrent(matches[0], a), false);
  assert.equal((await searchLibrary(entries, a, 'star', signal)).matches.length, 0);
  const [hit] = (await searchLibrary(entries, a, 'telescope', signal)).matches;
  assert.equal(hit.text, 'A telescope.');
  await erase(txt.id, a);
  assert.equal(await passageStillCurrent(hit, a), false);
  setActiveScope(b);
  assert.equal((await searchLibrary(entries, b, 'moon', signal)).matches.length, 0);
  await assert.rejects(searchLibrary(entries, b, 'moon', AbortSignal.abort()), {
    name: 'AbortError',
  });
  setActiveScope('guest');
});
