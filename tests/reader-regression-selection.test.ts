import assert from 'node:assert/strict';
import { test } from 'node:test';
import { locate, mapTextRange, normalize, version } from '../lib/source';
import { passageFor, verifyQuote, type StudySource } from '../lib/explanation';
import { paragraphChoices, selectedParts } from '../lib/paragraphs';
import { extract } from '../lib/pdf';
import { validateLessonRequest, verifyLessonPayload } from '../lib/lesson';
import {
  emptyScannedPageItems,
  equationAndListItems,
  generouslySpacedDandaItems,
  generouslySpacedDoubleDandaItems,
  generouslySpacedEnglishItems,
  nbspLayer,
  nbspNormalized,
  repeatedInSingleBlock,
  repeatedPhraseLayer,
  repeatedPhraseReflowed,
  softHyphenClean,
  softHyphenLayer,
  tabAndCrlfLayer,
  tabAndCrlfNormalized,
  zwspClean,
  zwspLayer,
  twoColumnInterleavedItems,
  twoColumnSequentialItems,
} from './fixtures/reader-regression/pdf-layouts';
import { ocrDivergenceCases } from './fixtures/reader-regression/ocr-divergence';
import {
  crlfNotesWithHeadings,
  longSpacedNotes,
  surrogateAt3200Notes,
  surrogateAt900Notes,
  twentyEightBlocksNotes,
  twentyEightParagraphsText,
  whitespaceOnlyNotes,
} from './fixtures/reader-regression/notes-and-limits';
import {
  hindiPassage,
  kannadaPassage,
  longSpacelessHindi,
  longSpacelessKannada,
  longSpacelessKannadaWithJoiners,
} from './fixtures/reader-regression/indic-passages';
import {
  fabricatedQuoteLesson,
  hostilePassage,
  htmlInHostileCitationLesson,
  spoofedBlockIdLesson,
} from './fixtures/reader-regression/hostile-passages';

const base: Omit<StudySource, 'version' | 'notes' | 'page'> = {
  doc: 'che-24-synthetic',
  jump: () => {},
};

const graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/**
 * Returns true when `sliceStart` or `sliceEnd` splits a grapheme cluster in `text`.
 * Checks a small window around the cut boundary to stay fast on long strings.
 */
function splitsGraphemeAt(text: string, index: number): boolean {
  if (index <= 0 || index >= text.length) return false;
  const winStart = Math.max(0, index - 16);
  const winEnd = Math.min(text.length, index + 16);
  const local = index - winStart;
  for (const seg of graphemeSegmenter.segment(text.slice(winStart, winEnd))) {
    if (seg.index < local && local < seg.index + seg.segment.length) {
      return true;
    }
  }
  return false;
}

test('repeated PDF phrases map to the exact selected occurrence under whitespace-only reflow', () => {
  const target = 'Record the baseline reading.';
  const firstStart = repeatedPhraseLayer.indexOf(target);
  const secondStart = repeatedPhraseLayer.lastIndexOf(target);
  assert.notEqual(firstStart, secondStart);

  const firstMapped = mapTextRange(
    repeatedPhraseLayer,
    repeatedPhraseReflowed,
    firstStart,
    firstStart + target.length,
  );
  const secondMapped = mapTextRange(
    repeatedPhraseLayer,
    repeatedPhraseReflowed,
    secondStart,
    secondStart + target.length,
  );

  assert.deepEqual(firstMapped, {
    start: repeatedPhraseReflowed.indexOf(target),
    end: repeatedPhraseReflowed.indexOf(target) + target.length,
  });
  assert.deepEqual(secondMapped, {
    start: repeatedPhraseReflowed.lastIndexOf(target),
    end: repeatedPhraseReflowed.lastIndexOf(target) + target.length,
  });

  // Round-trip back from Reading mode to PDF textLayer preserves the second occurrence.
  const roundTrip = mapTextRange(
    repeatedPhraseReflowed,
    repeatedPhraseLayer,
    secondMapped!.start,
    secondMapped!.end,
  );
  assert.deepEqual(roundTrip, { start: secondStart, end: secondStart + target.length });
});

test('repeated phrase within a single block: characterization of locate vs verifyQuote', () => {
  const quote = 'heat rises slowly';
  const hit = locate(repeatedInSingleBlock, quote);
  assert.ok(hit);
  assert.equal(hit.unique, false);
  assert.equal(hit.start, repeatedInSingleBlock.indexOf(quote));

  // Known PR #12 behavior (CHE-24 finding): verifyQuote does not require hit.unique,
  // so it resolves to the first matching occurrence inside the same block.
  const parts = [{ id: 'p1-b0', text: repeatedInSingleBlock, start: 0 }];
  const verified = verifyQuote(parts, 'p1-b0', quote);
  assert.ok(verified);
  assert.equal(verified.start, repeatedInSingleBlock.indexOf(quote));
  assert.equal(verified.quote, quote);
});

test('NBSP, tabs, and CRLF normalize cleanly for positional mapping', () => {
  assert.equal(normalize(nbspLayer).search, nbspNormalized);
  const nbspStart = nbspLayer.indexOf('warms');
  const nbspHit = mapTextRange(nbspLayer, nbspNormalized, nbspStart, nbspStart + 5);
  assert.deepEqual(nbspHit, {
    start: nbspNormalized.indexOf('warms'),
    end: nbspNormalized.indexOf('warms') + 5,
  });

  const tabStart = tabAndCrlfLayer.indexOf('record');
  const tabEnd = tabStart + 'record   flow.'.length;
  const tabHit = mapTextRange(tabAndCrlfLayer, tabAndCrlfNormalized, tabStart, tabEnd);
  assert.ok(tabHit);
  assert.equal(tabAndCrlfNormalized.slice(tabHit.start, tabHit.end), 'record flow.');
});

test('soft hyphen and ZWSP prevent false positional mapping and reject ambiguous matches', () => {
  // Soft hyphen (U+00AD) and ZWSP (U+200B) are not matched by /\s/.
  const shStart = softHyphenLayer.indexOf('Con\u00ADden');
  assert.equal(mapTextRange(softHyphenLayer, softHyphenClean, shStart, shStart + 16), undefined);

  // Unmodified unique substring still maps via unique locate fallback.
  const okStart = softHyphenLayer.indexOf('cool air.');
  assert.deepEqual(
    mapTextRange(softHyphenLayer, softHyphenClean, okStart, okStart + 'cool air.'.length),
    {
      start: softHyphenClean.indexOf('cool air.'),
      end: softHyphenClean.indexOf('cool air.') + 'cool air.'.length,
    },
  );

  // ZWSP inside a selected word safely rejects instead of guessing wrong offsets.
  const zStart = zwspLayer.indexOf('Surface\u200Brunoff');
  assert.equal(mapTextRange(zwspLayer, zwspClean, zStart, zStart + 14), undefined);
});

test('OCR/correction divergence ensures zero wrong-source sends', () => {
  // 1. Single-word edit: unmodified unique phrase maps; edited/raw-only phrases reject.
  const single = ocrDivergenceCases.singleWordCorrection;
  const uStart = single.textLayer.indexOf(single.unmodifiedUniqueQuote);
  assert.deepEqual(
    mapTextRange(
      single.textLayer,
      single.corrected,
      uStart,
      uStart + single.unmodifiedUniqueQuote.length,
    ),
    {
      start: single.corrected.indexOf(single.unmodifiedUniqueQuote),
      end: single.corrected.indexOf(single.unmodifiedUniqueQuote) + single.unmodifiedUniqueQuote.length,
    },
  );
  const rawStart = single.textLayer.indexOf(single.rawOnlyQuote);
  assert.equal(
    mapTextRange(single.textLayer, single.corrected, rawStart, rawStart + single.rawOnlyQuote.length),
    undefined,
  );
  const editStart = single.corrected.indexOf(single.editedQuote);
  assert.equal(
    mapTextRange(single.corrected, single.textLayer, editStart, editStart + single.editedQuote.length),
    undefined,
  );

  // 2. Duplicate phrase after an earlier OCR edit MUST reject (never guess).
  const dup = ocrDivergenceCases.duplicateAfterOcrEdit;
  const second = dup.textLayer.lastIndexOf(dup.repeatedQuote);
  assert.equal(
    mapTextRange(dup.textLayer, dup.corrected, second, second + dup.repeatedQuote.length),
    undefined,
  );

  // 3. Whitespace-only duplicate maps deterministically to the second occurrence.
  const ws = ocrDivergenceCases.whitespaceOnlyDuplicate;
  const wsSecond = ws.textLayer.lastIndexOf(ws.targetQuote);
  assert.deepEqual(
    mapTextRange(ws.textLayer, ws.corrected, wsSecond, wsSecond + ws.targetQuote.length),
    {
      start: ws.corrected.lastIndexOf(ws.targetQuote),
      end: ws.corrected.lastIndexOf(ws.targetQuote) + ws.targetQuote.length,
    },
  );

  // 4. Garbled scan and soft-hyphen duplicate both reject safely.
  const garbled = ocrDivergenceCases.garbledScan;
  const gStart = garbled.textLayer.indexOf(garbled.selectedFromLayer);
  assert.equal(
    mapTextRange(
      garbled.textLayer,
      garbled.corrected,
      gStart,
      gStart + garbled.selectedFromLayer.length,
    ),
    undefined,
  );
  const shDup = ocrDivergenceCases.softHyphenDuplicate;
  const sdStart = shDup.textLayer.lastIndexOf(shDup.selectedFromLayer);
  assert.equal(
    mapTextRange(shDup.textLayer, shDup.corrected, sdStart, sdStart + shDup.selectedFromLayer.length),
    undefined,
  );
});

test('multi-column PDF layouts set uncertain=true so phones default to Original', () => {
  const sequential = extract(twoColumnSequentialItems, 600, 1);
  assert.equal(sequential.uncertain, true);
  assert.ok(sequential.local.text.includes('Left column opening'));
  assert.ok(sequential.local.text.includes('Right column starts'));

  const interleaved = extract(twoColumnInterleavedItems, 600, 2);
  assert.equal(interleaved.uncertain, true);
  assert.ok(interleaved.local.text.includes('Column A heading'));
  assert.ok(interleaved.local.text.includes('Column B heading'));
});

test('PDF extraction preserves equation/list boundaries and handles empty scanned pages', () => {
  const eqPage = extract(equationAndListItems, 500, 1);
  assert.match(eqPage.local.text, /P = ρ × g × h\n+where density/);
  assert.match(eqPage.local.text, /shallow tanks\.\n+1\. Fill the graduated/);

  const scanned = extract(emptyScannedPageItems, 500, 4);
  assert.equal(scanned.local.text, '');
  assert.equal(scanned.local.blocks.length, 0);
  const p = passageFor({ ...base, page: 4, version: scanned.local });
  assert.ok(p.error);
});

test('PDF generous spacing honors English period and single danda; double danda joins (known gap)', () => {
  const enPage = extract(generouslySpacedEnglishItems, 500, 1);
  assert.equal(enPage.local.blocks.length, 2);
  assert.match(enPage.local.text, /midday and rises/);

  const dandaPage = extract(generouslySpacedDandaItems, 500, 1);
  assert.ok(
    dandaPage.local.text.includes('करती है।\n'),
    'Single danda (U+0964) should preserve line/paragraph break at 1.7x line spacing',
  );

  // Known PR #12 gap (CHE-24): lib/pdf.ts checks /[.!?।:]$/u and misses double danda ॥ (U+0965).
  const doubleDandaPage = extract(generouslySpacedDoubleDandaItems, 500, 1);
  assert.equal(
    doubleDandaPage.local.text.includes('आवश्यक है॥ द्वितीय'),
    true,
    'Characterization: double danda (U+0965) currently merges generously spaced lines',
  );
});

test.todo('lib/pdf.ts and components/pdf-reader.tsx should recognize double danda (॥, U+0965) as a sentence boundary');

test('notes with CRLF, headings, >3,200 chars, >24 blocks, and surrogate pairs enforce limits cleanly', () => {
  const choices = paragraphChoices({ notes: crlfNotesWithHeadings });
  assert.equal(choices.length, 7);
  assert.ok(choices.every((c) => !c.text.includes('\r') && !c.text.includes('\n')));
  assert.equal(choices[0].text, '# Field Log: Morning Dew');
  assert.equal(
    crlfNotesWithHeadings.slice(choices[3].start, choices[3].start + choices[3].text.length),
    choices[3].text,
  );

  // Surrogate pair at 3,200 boundary in passageFor backs off to 3,199 (no lone high surrogate).
  const p3200 = passageFor({ ...base, notes: surrogateAt3200Notes });
  assert.equal(p3200.truncated, true);
  assert.equal(p3200.parts[0].text.length, 3199);
  assert.equal(/[\uD800-\uDBFF]$/.test(p3200.parts[0].text), false);

  // Surrogate pair at 900 boundary in paragraphChoices backs off to 899.
  const c900 = paragraphChoices({ notes: surrogateAt900Notes });
  assert.equal(c900[0].text.length, 899);
  assert.equal(c900[1].text.startsWith('📚'), true);

  // >24 blocks rejected by selectedParts, truncated by passageFor when separated into distinct blocks.
  const twentyEightChoices = paragraphChoices({ notes: twentyEightBlocksNotes });
  assert.equal(twentyEightChoices.length, 28);
  assert.ok(selectedParts(twentyEightChoices, new Set(twentyEightChoices.keys())).error);

  const preview28 = passageFor({
    ...base,
    version: version(twentyEightParagraphsText, 1, 'local-1'),
  });
  assert.equal(preview28.truncated, true);
  assert.equal(preview28.parts.length, 24);

  // Empty/whitespace-only notes return an error and zero choices.
  assert.equal(paragraphChoices({ notes: whitespaceOnlyNotes }).length, 0);
  assert.ok(passageFor({ ...base, notes: whitespaceOnlyNotes }).error);

  // Long spaced notes split cleanly at ASCII spaces between 450 and 900 chars.
  const spaced = paragraphChoices({ notes: longSpacedNotes });
  assert.ok(spaced.length >= 5);
  assert.ok(spaced.every((c) => c.text.length <= 900));
  assert.ok(selectedParts(spaced, new Set([0, 1, 2, 3, 4])).error);
});

test('Kannada and Hindi passages preserve combining marks, matras, ZWJ/ZWNJ, and exact offsets', () => {
  for (const [label, text, quote] of [
    ['Kannada ZWNJ', kannadaPassage, 'ಕಲ್ಲು\u200Cಬಂಡೆಗಳ'],
    ['Kannada ZWJ', kannadaPassage, 'ನದಿ\u200Dಸೇತುವೆಯ'],
    ['Kannada visarga', kannadaPassage, 'ತೇವಾಂಶಃ'],
    ['Hindi ZWNJ', hindiPassage, 'पेड़\u200Cपौधों'],
    ['Hindi ZWJ', hindiPassage, 'नन्हीं\u200Dसी'],
    ['Hindi nukta', hindiPassage, 'फ़सलों'],
    ['Hindi double danda', hindiPassage, 'ज़रूरत होती है॥'],
  ] as const) {
    const ver = version(text, 1, 'local-1');
    const p = passageFor({ ...base, page: 1, version: ver });
    assert.equal(p.error, undefined, `${label} passage failed`);
    const targetBlock = p.parts.find((part) => part.text.includes(quote));
    assert.ok(targetBlock, `${label} quote not found in block`);
    const verified = verifyQuote(p.parts, targetBlock.id, quote);
    assert.ok(verified, `${label} quote failed verifyQuote`);
    assert.equal(text.slice(verified.start, verified.end), quote, `${label} slice mismatch`);

    const req = validateLessonRequest({
      parts: p.parts.map(({ id, text: blockText }) => ({ id, text: blockText })),
      language: label.startsWith('Kannada') ? 'kn' : 'hi',
    });
    assert.equal(req.ok, true, `${label} request rejected`);
  }
});

test('long spaceless Kannada/Hindi strings expose grapheme splits at 900 and 3,200 boundaries (known bug)', () => {
  // Characterization of current PR #12 behavior (CHE-24 HIGH finding for Indic readers):
  // paragraphChoices (900) and passageFor (3,200) only guard UTF-16 surrogate pairs,
  // not Indic combining-mark / ottakshara / virama / ZWJ / ZWNJ grapheme clusters.
  const knChoices = paragraphChoices({ notes: longSpacelessKannada });
  assert.ok(knChoices.length >= 4);
  assert.equal(knChoices[0].text.length, 900);
  assert.equal(
    splitsGraphemeAt(longSpacelessKannada, 900),
    true,
    'Repro: paragraphChoices splits Kannada grapheme cluster at UTF-16 offset 900',
  );

  const knPreview = passageFor({ ...base, notes: longSpacelessKannada });
  assert.equal(knPreview.truncated, true);
  assert.equal(knPreview.parts[0].text.length, 3200);
  assert.equal(
    splitsGraphemeAt(longSpacelessKannada, 3200),
    true,
    'Repro: passageFor splits Kannada grapheme cluster at UTF-16 offset 3200',
  );

  const hiChoices = paragraphChoices({ notes: longSpacelessHindi });
  assert.equal(hiChoices[0].text.length, 900);
  assert.equal(
    splitsGraphemeAt(longSpacelessHindi, 900),
    true,
    'Repro: paragraphChoices splits Hindi grapheme cluster at UTF-16 offset 900',
  );

  const hiPreview = passageFor({ ...base, notes: longSpacelessHindi });
  assert.equal(hiPreview.truncated, true);
  assert.equal(hiPreview.parts[0].text.length, 3200);
  assert.equal(
    splitsGraphemeAt(longSpacelessHindi, 3200),
    true,
    'Repro: passageFor splits Hindi grapheme cluster at UTF-16 offset 3200',
  );

  // Joiner fixture: for PDF versions, adjacent chunks share the block id and merge back cleanly;
  // for notes, each chunk gets its own `s<start>-b0` id and remains split across 2 parts.
  const knJoinerVersionChoices = paragraphChoices({
    version: version(longSpacelessKannadaWithJoiners, 1, 'local-1'),
  });
  const merged = selectedParts(knJoinerVersionChoices, new Set([0, 1]));
  assert.equal(merged.error, undefined);
  assert.equal(merged.parts.length, 1);
  assert.equal(merged.parts[0].text, longSpacelessKannadaWithJoiners.slice(0, 1800));

  const knJoinerNoteChoices = paragraphChoices({ notes: longSpacelessKannadaWithJoiners });
  const unmerged = selectedParts(knJoinerNoteChoices, new Set([0, 1]));
  assert.equal(unmerged.error, undefined);
  assert.equal(unmerged.parts.length, 2);
  assert.equal(unmerged.parts[0].id, 's0-b0');
  assert.equal(unmerged.parts[1].id, 's900-b0');
  assert.equal(
    unmerged.parts.map((p) => p.text).join(''),
    longSpacelessKannadaWithJoiners.slice(0, 1800),
  );
});

test.todo('paragraphChoices and passageFor should back off to grapheme boundaries for Kannada/Hindi combining marks');
test.todo('verifyQuote should reject or disambiguate duplicate quotes within the same block when exact occurrence matters');

test('hostile/untrusted passages never allow fabricated quotes or spoofed block IDs', () => {
  const parts = [{ id: 'p1-b0', text: hostilePassage, start: 0 }];

  const fabricated = verifyLessonPayload(parts, fabricatedQuoteLesson);
  assert.equal(fabricated.ok, false);
  if (!fabricated.ok) assert.match(fabricated.reason, /Unverified quote/);

  const spoofed = verifyLessonPayload(parts, spoofedBlockIdLesson);
  assert.equal(spoofed.ok, false);

  // Literal hostile text inside a real source block passes through verbatim without mutation.
  const literal = verifyLessonPayload(parts, htmlInHostileCitationLesson);
  assert.equal(literal.ok, true);
  if (literal.ok && literal.supported) {
    assert.equal(literal.lesson.sections[0].citations[0].quote, '<script>alert("xss")</script>');
    assert.equal(
      hostilePassage.slice(
        literal.lesson.sections[0].citations[0].start,
        literal.lesson.sections[0].citations[0].end,
      ),
      '<script>alert("xss")</script>',
    );
  }
});
