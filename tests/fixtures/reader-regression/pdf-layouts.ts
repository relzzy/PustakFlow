import type { TextItem } from 'pdfjs-dist/types/src/display/api';

export function pdfItem(
  str: string,
  x: number,
  y: number,
  width = 200,
  height = 10,
  hasEOL = true,
): TextItem {
  return {
    str,
    dir: 'ltr',
    transform: [height, 0, 0, height, x, y],
    width,
    height,
    fontName: 'synthetic-font',
    hasEOL,
  };
}

/** Single-column page where the same target phrase appears twice verbatim. */
export const repeatedPhraseLayer =
  'Measurement notes. Record the baseline reading. Skip intermediate drift. Record the baseline reading. Close the valve.';

export const repeatedPhraseReflowed =
  'Measurement notes.\n\nRecord the baseline reading.\n\nSkip intermediate drift.\n\nRecord the baseline reading.\n\nClose the valve.';

/** Same phrase repeated inside one single block (no paragraph break). */
export const repeatedInSingleBlock =
  'First trial: heat rises slowly. Second trial: observe cooling. Third trial: heat rises slowly. End of log.';

/** Whitespace variations: NBSP, tabs, multiple spaces, CRLF. */
export const nbspLayer = 'Solar\u00A0heating\u00A0warms\u00A0surface\u00A0water.';
export const nbspNormalized = 'Solar heating warms surface water.';
export const tabAndCrlfLayer = 'Step one:\tmeasure\u00A0depth.\r\nStep two:\trecord   flow.';
export const tabAndCrlfNormalized = 'Step one: measure depth.\n\nStep two: record flow.';

/** Soft hyphen and zero-width characters in PDF text layers. */
export const softHyphenLayer = 'Con\u00ADden\u00ADsa\u00ADtion forms tiny droplets near cool air.';
export const softHyphenClean = 'Condensation forms tiny droplets near cool air.';
export const zwspLayer = 'Surface\u200Brunoff feeds narrow valley streams.';
export const zwspClean = 'Surface runoff feeds narrow valley streams.';

/** Two-column page extracted column-by-column (upward Y jump between col 1 and col 2). */
export const twoColumnSequentialItems: TextItem[] = [
  pdfItem('Left column opening line about barometers', 40, 720, 210, 10, true),
  pdfItem('measures local air pressure across seasons.', 40, 706, 210, 10, true),
  pdfItem('Left column bottom line ends the first half.', 40, 692, 210, 10, true),
  pdfItem('Right column starts high near the top margin', 310, 720, 210, 10, true),
  pdfItem('and compares morning readings with dusk values.', 310, 706, 210, 10, true),
];

/** Two-column page interleaved horizontally on the same baseline (large dx gap). */
export const twoColumnInterleavedItems: TextItem[] = [
  pdfItem('Column A heading', 40, 720, 120, 10, false),
  pdfItem('Column B heading', 320, 720, 120, 10, true),
  pdfItem('Column A details', 40, 706, 120, 10, false),
  pdfItem('Column B details', 320, 706, 120, 10, true),
];

/** Generously spaced textbook lines (1.6x) with English period, Hindi danda, and double danda. */
export const generouslySpacedEnglishItems: TextItem[] = [
  pdfItem('Warm coastal air holds more water vapor during midday', 40, 700, 280, 10, true),
  pdfItem('and rises steadily above the cooler inland ridge.', 40, 684, 260, 10, true),
  pdfItem('Fresh paragraph after wide break.', 40, 650, 200, 10, true),
];

export const generouslySpacedDandaItems: TextItem[] = [
  pdfItem('सुबह की धूप मिट्टी की ऊपरी परत को धीरे धीरे गर्म करती है।', 40, 700, 300, 10, true),
  pdfItem('इससे नमी ऊपर उठकर ठंडी हवा में बदल जाती है।', 40, 683, 280, 10, true),
];

export const generouslySpacedDoubleDandaItems: TextItem[] = [
  pdfItem('प्रथम अभ्यास में जल का तापमान स्थिर रखना आवश्यक है॥', 40, 700, 300, 10, true),
  pdfItem('द्वितीय अभ्यास की शुरुआत स्वच्छ काँच के पात्र से करें।', 40, 683, 290, 10, true),
];

/** Equation and list lines must NOT be merged into prose continuations. */
export const equationAndListItems: TextItem[] = [
  pdfItem('Total pressure follows a linear balance P = ρ × g × h', 40, 700, 280, 10, true),
  pdfItem('where density remains nearly uniform in shallow tanks.', 40, 686, 280, 10, true),
  pdfItem('1. Fill the graduated cylinder to the zero mark.', 40, 672, 260, 10, true),
];

/** Scanned PDF page containing no selectable text items. */
export const emptyScannedPageItems: TextItem[] = [];
