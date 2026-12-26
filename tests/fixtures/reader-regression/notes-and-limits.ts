/**
 * Original synthetic notes fixtures for CRLF line endings, headings,
 * long selections (>3,200 chars), >24 blocks, and surrogate-pair boundaries.
 */
export const crlfNotesWithHeadings = [
  '# Field Log: Morning Dew',
  '',
  'Temperature dropped steadily before dawn near the east garden.',
  '',
  '## Observations',
  'Metal rails cooled faster than dry soil.',
  'Thin droplets gathered along leaf edges.',
  '',
  '## Next Check',
  'Repeat readings after wind speed declines.',
].join('\r\n');

/** Long notes exceeding 3,200 chars with an emoji surrogate pair straddling index 3199..3200. */
export const surrogateAt3200Notes = 's'.repeat(3199) + '🌊' + 'e'.repeat(400);

/** Long notes exceeding 900 chars with an emoji surrogate pair straddling index 899..900. */
export const surrogateAt900Notes = 'k'.repeat(899) + '📚' + 'm'.repeat(300);

/** Notes with 28 distinct single-line blocks (exceeds the 24-block limit in paragraphChoices). */
export const twentyEightBlocksNotes = Array.from(
  { length: 28 },
  (_, i) => `Synthetic observation line ${i + 1} recorded at station ${i + 1}.`,
).join('\n');

/** PDF/version text with 28 distinct blank-line-separated paragraphs (exceeds 24 blocks in passageFor). */
export const twentyEightParagraphsText = Array.from(
  { length: 28 },
  (_, i) => `Synthetic paragraph ${i + 1} recorded at station ${i + 1}.`,
).join('\n\n');

/** Empty and whitespace-only notes. */
export const whitespaceOnlyNotes = '   \r\n\t\r\n   ';

/** Long single paragraph with spaces spanning > 3,400 chars. */
export const longSpacedNotes = Array.from(
  { length: 85 },
  (_, i) => `Sample sentence number ${String(i + 1).padStart(2, '0')} records steady flow.`,
).join(' ');
