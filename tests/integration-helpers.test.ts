import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clipTranslateText, summarizeMastery } from '../components/quiz/mastery';
import { maxTranslateChars } from '../lib/voice';

test('summarizeMastery classifies weak, revising, and strong concepts strictly from real attempts', () => {
  const chips = summarizeMastery([
    { docId: 'd1', concept: 'Zero attempts', hits: 0, misses: 0, lastSeen: 1 },
    { docId: 'd1', concept: 'Entropy', hits: 4, misses: 0, lastSeen: 2 },
    { docId: 'd1', concept: 'Conduction', hits: 2, misses: 1, lastSeen: 3 },
    {
      docId: 'd1',
      concept: 'Convection',
      hits: 1,
      misses: 2,
      lastSeen: 4,
      adaptNote: {
        simpleExplanation: 'Fluid moves heat.',
        analogy: 'Like boiling soup.',
        takeaway: 'Warm rises, cool sinks.',
        quote: 'Convection carries heat',
        blockId: 'p1-b0',
        revision: 'local-1',
      },
    },
  ]);

  assert.equal(chips.length, 3);
  assert.deepEqual(
    chips.map((c) => [c.concept, c.status, c.hasAdaptNote]),
    [
      ['Convection', 'weak', true],
      ['Conduction', 'revising', false],
      ['Entropy', 'strong', false],
    ],
  );
});

test('clipTranslateText trims neatly on word boundaries under maxTranslateChars', () => {
  assert.equal(clipTranslateText('  Hello world.  '), 'Hello world.');
  const longText = 'term '.repeat(600).trim();
  const clipped = clipTranslateText(longText);
  assert.ok(clipped.length <= maxTranslateChars);
  assert.ok(clipped.endsWith('term'));
});
