/**
 * Original synthetic OCR / correction divergence fixtures.
 * Used to verify zero wrong-source sends and safe rejection when edited text
 * disagrees with the raw PDF textLayer.
 */
export const ocrDivergenceCases = {
  /** Single-word OCR fix on a unique phrase: unique unmodified phrase still maps. */
  singleWordCorrection: {
    textLayer:
      'Chapter note. Thermal energy moves from warm brass to cool water. End of section.',
    corrected:
      'Chapter note. Thermal energy moves from warm copper to cool water. End of section.',
    unmodifiedUniqueQuote: 'moves from warm',
    editedQuote: 'warm copper to cool',
    rawOnlyQuote: 'warm brass to cool',
  },

  /** Duplicate phrase where OCR edited an earlier word: must reject instead of guessing. */
  duplicateAfterOcrEdit: {
    textLayer: 'Check valve A. Record pressure. Check valve B. Record pressure.',
    corrected: 'Inspect valve A. Record pressure. Check valve B. Record pressure.',
    repeatedQuote: 'Record pressure',
  },

  /** Whitespace-only reflow on duplicate phrase: positional mapping MUST pick occurrence 2. */
  whitespaceOnlyDuplicate: {
    textLayer: 'Alpha.Keep the seal dry.Beta.Keep the seal dry.',
    corrected: 'Alpha.\n\nKeep the seal dry.\n\nBeta.\n\nKeep the seal dry.',
    targetQuote: 'Keep the seal dry.',
  },

  /** Heavy OCR rewrite / garbled scan: completely different text must reject. */
  garbledScan: {
    textLayer: 'l1ght r3fracts thr0ugh g1ass pr1sm',
    corrected: 'Light refracts through a glass prism.',
    selectedFromLayer: 'r3fracts thr0ugh',
  },

  /** Repeated phrase appearing in both Reading mode and OCR with soft hyphen mismatch. */
  softHyphenDuplicate: {
    textLayer: 'Evap\u00ADoration slows in shade. Evap\u00ADoration slows in shade.',
    corrected: 'Evaporation slows in shade. Evaporation slows in shade.',
    selectedFromLayer: 'Evap\u00ADoration slows',
  },
} as const;
