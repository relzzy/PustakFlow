import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapTextRange, version } from '../lib/source';
import { passageFor, verifyQuote, type StudySource } from '../lib/explanation';
import { paragraphChoices, selectedParts } from '../lib/paragraphs';
import { validateLessonRequest } from '../lib/lesson';
import { extract } from '../lib/pdf';

const base = { doc: 'test', jump: () => {} };
const body = 'First step.\n\nRepeat these words.\n\nRepeat these words.';

test('repeated PDF text maps back to the selected occurrence despite different whitespace', () => {
  const layer = 'First step.Repeat these words.Repeat these words.';
  const start = layer.lastIndexOf('Repeat');
  const mapped = mapTextRange(layer, body, start, start + 12);
  assert.ok(mapped);
  assert.equal(mapped.start, body.lastIndexOf('Repeat'));
  const p = passageFor({ ...base, page: 2, version: version(body, 2, 'local-1') }, mapped);
  assert.equal(p.parts.length, 1);
  assert.equal(p.parts[0].text, 'Repeat these');
  const citation = verifyQuote(p.parts, p.parts[0].id, 'Repeat');
  assert.ok(citation);
  assert.deepEqual(mapTextRange(body, layer, citation.start, citation.end), {
    start,
    end: start + 6,
  });
});

test('changed PDF content must not pick an arbitrary duplicate or empty range', () => {
  assert.equal(mapTextRange('New text', 'New text New text', 0, 3), undefined);
  assert.equal(mapTextRange('abc', 'abc', 1, 1), undefined);
  assert.equal(mapTextRange(' a', ' a', 0, 1), undefined);
  assert.deepEqual(mapTextRange('A new line', 'new line', 2, 5), { start: 0, end: 3 });
});

test('notes preserve Unicode offsets and exact selected sections only', () => {
  const notes = 'ಮೊದಲ ಸಾಲು\r\n\r\nPrivate\nअगला चरण';
  const choices = paragraphChoices({ notes });
  const { parts, error } = selectedParts(choices, new Set([2, 0]));
  assert.equal(error, undefined);
  assert.deepEqual(
    parts.map((p) => p.text),
    ['ಮೊದಲ ಸಾಲು', 'अगला चरण'],
  );
  assert.equal(parts[1].start, notes.indexOf('अगला'));
  assert.ok(validateLessonRequest({ parts: parts.map(({ id, text }) => ({ id, text })) }).ok);
  assert.equal(
    passageFor({ ...base, notes }, { start: parts[1].start, end: notes.length }).parts[0].text,
    'अगला चरण',
  );
});

test('adjacent PDF chunks combine into a valid block without adding skipped words', () => {
  const text = 'x'.repeat(2900);
  const choices = paragraphChoices({ version: version(text, 1, 'test') });
  const selection = selectedParts(choices, new Set([1, 2]));
  assert.equal(selection.parts.length, 1);
  assert.equal(selection.parts[0].start, 900);
  assert.equal(selection.parts[0].text.length, 1800);
  assert.equal(choices[1].text.length, 900);
  assert.ok(selectedParts(choices, new Set([0, 2])).error);
});

test('manual selection enforces limits and automatic previews disclose truncation', () => {
  const notes = 'a'.repeat(3199) + '🌊' + 'z'.repeat(400);
  const choices = paragraphChoices({ notes });
  assert.ok(selectedParts(choices, new Set(choices.keys())).error);
  const preview = passageFor({ ...base, notes });
  assert.equal(preview.truncated, true);
  assert.equal(preview.parts[0].text.length, 3199);
  const lines = paragraphChoices({ notes: 'abc\n'.repeat(25) });
  assert.ok(selectedParts(lines, new Set(lines.keys())).error);
  const empty: StudySource = { ...base, page: 3, version: version('', 3, 'local-1') };
  assert.ok(passageFor(empty).error);
});

test('a generously spaced PDF line can continue a sentence without merging paragraphs', () => {
  const line = (str: string, y: number) => ({
    str,
    height: 10,
    width: 250,
    transform: [10, 0, 0, 10, 0, y],
    hasEOL: true,
    fontName: 'a',
    dir: 'ltr',
  });
  const page = extract(
    [
      line('This sufficiently long line should continue', 70),
      line('on the next line.', 54),
      line('A new paragraph.', 30),
    ],
    400,
    1,
  );
  assert.equal(page.local.blocks.length, 2);
  assert.match(page.local.text, /continue on the next line\.\n\nA new/);
});
