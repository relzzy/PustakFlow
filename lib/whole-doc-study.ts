import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Fragment, Passage } from './explanation';
import { lessonMaxBlocks, lessonMaxInput, type LessonMode } from './lesson';
import { extractPage, openPDF } from './pdf';
import { content, type Entry } from './repository';
import { current } from './source';

export const WHOLE_DOC_PAGES_PER_BATCH = 50;

export type WholeDocAction = 'visual' | 'explanation' | 'exam' | 'quiz';

export function actionToLessonMode(action: WholeDocAction): LessonMode {
  if (action === 'explanation') return 'simplified';
  if (action === 'exam') return 'exam';
  return 'visual';
}

export function actionLabel(action: WholeDocAction): string {
  switch (action) {
    case 'visual':
      return 'Visual diagram';
    case 'explanation':
      return 'Explanation';
    case 'exam':
      return 'Exam ready';
    case 'quiz':
      return 'Quiz';
  }
}

export function nextBatchCtaLabel(action: WholeDocAction, range: WholeDocPageRange): string {
  const count = range.endPage - range.startPage + 1;
  const suffix =
    count === WHOLE_DOC_PAGES_PER_BATCH ? `next ${count} pages` : `remaining ${count} ${count === 1 ? 'page' : 'pages'}`;
  switch (action) {
    case 'visual':
      return `Visual diagram for pages ${range.startPage}–${range.endPage} (${suffix})`;
    case 'explanation':
      return `Explain pages ${range.startPage}–${range.endPage} (${suffix})`;
    case 'exam':
      return `Exam ready for pages ${range.startPage}–${range.endPage} (${suffix})`;
    case 'quiz':
      return `Quiz on pages ${range.startPage}–${range.endPage} (${suffix})`;
  }
}

export type WholeDocPageRange = {
  batchIndex: number;
  startPage: number;
  endPage: number;
  label: string;
};

export function buildWholeDocBatchRanges(
  totalPages: number,
  batchSize: number = WHOLE_DOC_PAGES_PER_BATCH,
): WholeDocPageRange[] {
  const total = Math.max(0, Math.floor(totalPages));
  const size = Math.max(1, Math.floor(batchSize));
  if (total === 0) return [];
  const ranges: WholeDocPageRange[] = [];
  for (let start = 1, idx = 0; start <= total; start += size, idx++) {
    const end = Math.min(total, start + size - 1);
    ranges.push({
      batchIndex: idx,
      startPage: start,
      endPage: end,
      label: start === end ? `p. ${start}` : `${start}–${end}`,
    });
  }
  return ranges;
}

export type DocPageText = {
  /** 1-based page number for PDFs, or section index for text/notes. */
  page: number;
  blockId: string;
  text: string;
};

export type WholeDocPassageResult = {
  passage: Passage;
  pagesCovered: number[];
  totalPages: number;
  startPage: number;
  endPage: number;
  batchIndex: number;
  ranges: WholeDocPageRange[];
  hasMorePages: boolean;
  nextRange?: WholeDocPageRange;
  prevRange?: WholeDocPageRange;
  totalChars: number;
  sampledChars: number;
  pageByBlockId: Record<string, number>;
};

const COMBINING_OR_JOINER = /[\p{M}\u200C\u200D]/u;
const INDIC_VIRAMA_OR_JOINER = /[\u094D\u09CD\u0A4D\u0ACD\u0B4D\u0BCD\u0C4D\u0CCD\u0D4D\u200D]/;

export function trimToWordBoundary(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  if (maxChars <= 0) return '';
  let cut = maxChars;
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    let safeEnd = 0;
    for (const seg of segmenter.segment(text)) {
      const end = seg.index + seg.segment.length;
      if (end > maxChars) break;
      safeEnd = end;
    }
    cut = safeEnd;
  } else {
    if (/[\uD800-\uDBFF]/.test(text[cut - 1])) cut--;
    while (cut > 0 && cut < text.length && COMBINING_OR_JOINER.test(text[cut])) {
      cut--;
    }
    if (cut > 0 && INDIC_VIRAMA_OR_JOINER.test(text[cut - 1])) {
      cut--;
    }
  }
  if (cut <= 0) return '';
  const space = text.lastIndexOf(' ', cut);
  if (space > Math.floor(maxChars * 0.6)) return text.slice(0, space).trimEnd();
  return text.slice(0, cut).trimEnd();
}

export function splitTextIntoSections(fullText: string): DocPageText[] {
  const normalized = fullText.replace(/\r\n/g, '\n');
  const rawParagraphs = normalized.split(/\n{2,}/).filter((chunk) => chunk.trim().length > 0);
  const blocks: string[] = [];
  const TARGET_CHUNK_CHARS = 1800;

  for (const para of rawParagraphs) {
    const trimmed = para.trim();
    if (trimmed.length <= TARGET_CHUNK_CHARS || !trimmed.includes('\n')) {
      if (trimmed.length <= 4000) {
        blocks.push(trimmed);
      } else {
        // Wall-of-text fallback: split into grapheme-safe chunks so huge files batch cleanly.
        let pos = 0;
        while (pos < trimmed.length) {
          const piece = trimToWordBoundary(trimmed.slice(pos), 4000);
          if (!piece) break;
          blocks.push(piece);
          const nextPos = pos + piece.length;
          pos = nextPos;
          while (pos < trimmed.length && /\s/.test(trimmed[pos])) pos++;
        }
      }
      continue;
    }

    // Single-newline structured TXT: group lines into balanced ~1800-char sections.
    const lines = trimmed.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    let currentChunk = '';
    for (const line of lines) {
      if (line.length > 4000) {
        if (currentChunk) {
          blocks.push(currentChunk);
          currentChunk = '';
        }
        let pos = 0;
        while (pos < line.length) {
          const piece = trimToWordBoundary(line.slice(pos), 4000);
          if (!piece) break;
          blocks.push(piece);
          pos += piece.length;
          while (pos < line.length && /\s/.test(line[pos])) pos++;
        }
        continue;
      }
      if (!currentChunk) {
        currentChunk = line;
      } else if (currentChunk.length + 1 + line.length <= TARGET_CHUNK_CHARS) {
        currentChunk += '\n' + line;
      } else {
        blocks.push(currentChunk);
        currentChunk = line;
      }
    }
    if (currentChunk) blocks.push(currentChunk);
  }

  const allPages: DocPageText[] = [];
  let cursor = 0;
  for (let i = 0; i < blocks.length; i++) {
    const text = blocks[i];
    const pos = normalized.indexOf(text, cursor);
    const offset = pos >= 0 ? pos : cursor;
    cursor = offset + text.length;
    allPages.push({
      page: i + 1,
      blockId: `s${offset}-b0`,
      text,
    });
  }
  return allPages;
}

/**
 * Deterministically builds a grounded `Passage` covering up to 50 pages verbatim
 * within the server's `90,000` character / `60` block verified-citation budget.
 * - Includes 100% of every page in the batch whenever it fits (e.g. a 38-page unit PDF).
 * - If a 50-page batch exceeds `90,000` chars, preserves every page in the range with a fair share.
 */
export function buildWholeDocPassage(args: {
  docId: string;
  revision: string;
  pages: readonly DocPageText[];
  totalDocPages?: number;
  startPage?: number;
  endPage?: number;
  maxChars?: number;
  maxBlocks?: number;
}): WholeDocPassageResult {
  const limitChars = args.maxChars ?? lessonMaxInput;
  const limitBlocks = args.maxBlocks ?? lessonMaxBlocks;
  const nonEmpty = args.pages
    .map((p) => ({
      page: p.page,
      blockId: p.blockId,
      text: p.text.replace(/\r\n/g, '\n').trim(),
    }))
    .filter((p) => p.text.length > 0);

  const totalPages = args.totalDocPages ?? args.pages.length;
  const startPage = args.startPage ?? (args.pages[0]?.page ?? 1);
  const endPage = args.endPage ?? (args.pages[args.pages.length - 1]?.page ?? totalPages);
  const ranges = buildWholeDocBatchRanges(totalPages, WHOLE_DOC_PAGES_PER_BATCH);
  const currentIdx = Math.max(
    0,
    ranges.findIndex((r) => r.startPage === startPage && r.endPage === endPage),
  );
  const prevRange = currentIdx > 0 ? ranges[currentIdx - 1] : undefined;
  const nextRange = currentIdx + 1 < ranges.length ? ranges[currentIdx + 1] : undefined;

  const totalChars = nonEmpty.reduce((sum, p) => sum + p.text.length, 0);
  const pageByBlockId: Record<string, number> = {};

  if (nonEmpty.length === 0) {
    return {
      passage: {
        doc: args.docId,
        page: 0,
        revision: args.revision,
        selection: false,
        parts: [],
        truncated: false,
        error: 'No readable text found in these pages. Try Extract text on scanned pages first.',
      },
      pagesCovered: [],
      totalPages,
      startPage,
      endPage,
      batchIndex: currentIdx,
      ranges,
      hasMorePages: Boolean(nextRange),
      nextRange,
      prevRange,
      totalChars: 0,
      sampledChars: 0,
      pageByBlockId,
    };
  }

  // Case 1: entire batch fits verbatim!
  if (totalChars <= limitChars && nonEmpty.length <= limitBlocks) {
    const parts: Fragment[] = nonEmpty.map((p) => {
      pageByBlockId[p.blockId] = p.page;
      return { id: p.blockId, start: 0, text: p.text };
    });
    return {
      passage: {
        doc: args.docId,
        page: 0,
        revision: args.revision,
        selection: false,
        parts,
        truncated: false,
      },
      pagesCovered: nonEmpty.map((p) => p.page),
      totalPages,
      startPage,
      endPage,
      batchIndex: currentIdx,
      ranges,
      hasMorePages: Boolean(nextRange),
      nextRange,
      prevRange,
      totalChars,
      sampledChars: totalChars,
      pageByBlockId,
    };
  }

  // Case 2: trim proportionally while keeping every page in this batch represented.
  const targetSlots = Math.min(
    nonEmpty.length,
    limitBlocks,
    Math.max(1, Math.floor(limitChars / 220)),
  );
  const chosenIndices = new Set<number>();
  if (targetSlots === 1) {
    chosenIndices.add(0);
  } else {
    for (let i = 0; i < targetSlots; i++) {
      const idx = Math.round((i * (nonEmpty.length - 1)) / (targetSlots - 1));
      chosenIndices.add(idx);
    }
  }
  const chosen = [...chosenIndices].sort((a, b) => a - b).map((idx) => nonEmpty[idx]);
  const baseShare = Math.max(80, Math.floor(limitChars / chosen.length));

  const parts: Fragment[] = [];
  const pagesCovered: number[] = [];
  let remaining = limitChars;

  for (let i = 0; i < chosen.length && remaining > 0; i++) {
    const item = chosen[i];
    const slotsLeft = chosen.length - i;
    const budget = Math.min(remaining, Math.max(baseShare, Math.floor(remaining / slotsLeft)));
    const slice = trimToWordBoundary(item.text, budget);
    if (!slice.trim()) continue;
    parts.push({ id: item.blockId, start: 0, text: slice });
    pagesCovered.push(item.page);
    pageByBlockId[item.blockId] = item.page;
    remaining -= slice.length;
  }

  const sampledChars = parts.reduce((sum, p) => sum + p.text.length, 0);
  return {
    passage: {
      doc: args.docId,
      page: 0,
      revision: args.revision,
      selection: false,
      parts,
      truncated: sampledChars < totalChars,
    },
    pagesCovered,
    totalPages,
    startPage,
    endPage,
    batchIndex: currentIdx,
    ranges,
    hasMorePages: Boolean(nextRange),
    nextRange,
    prevRange,
    totalChars,
    sampledChars,
    pageByBlockId,
  };
}

/** Extracts a page number from a whole-document `blockId` (`p12-b0` -> 12). */
export function pageFromBlockId(blockId: string, lookup?: Record<string, number>): number | undefined {
  if (lookup && lookup[blockId] !== undefined) return lookup[blockId];
  const match = /^p(\d+)-b\d+$/.exec(blockId);
  if (!match) return undefined;
  const page = Number(match[1]);
  return Number.isInteger(page) && page >= 1 ? page : undefined;
}

/**
 * Resolves the real PDF page for a citation produced from a whole-document passage
 * by matching the quote verbatim against the included fragments.
 */
export function resolveCitationPage(
  result: WholeDocPassageResult | undefined,
  quote: string,
  fallbackPage?: number,
): number {
  if (fallbackPage && fallbackPage >= 1) return fallbackPage;
  if (result && quote.trim()) {
    const match = result.passage.parts.find((part) => part.text.includes(quote));
    if (match) {
      const resolved = pageFromBlockId(match.id, result.pageByBlockId);
      if (resolved) return resolved;
    }
  }
  return result?.startPage ?? 1;
}

/**
 * Loads a single 50-page batch (default: pages 1–50) of a PDF locally in the browser,
 * or full TXT/Notes text. Reuses an already-open `PDFDocumentProxy` when inside the PDF reader.
 */
export async function loadWholeDocPassage(args: {
  entry: Entry;
  pdfDoc?: PDFDocumentProxy;
  startPage?: number;
  endPage?: number;
  signal: AbortSignal;
  onProgress?: (loaded: number, total: number) => void;
}): Promise<WholeDocPassageResult> {
  const { entry, signal, onProgress } = args;

  if (entry.kind === 'PDF') {
    let ownedDoc: PDFDocumentProxy | undefined;
    let doc = args.pdfDoc;
    try {
      if (!doc) {
        const blob = await content(entry.id);
        signal.throwIfAborted();
        if (!(blob instanceof Blob)) {
          throw Error('PDF file is unavailable in this browser.');
        }
        ownedDoc = await openPDF(blob, signal);
        doc = ownedDoc;
      }

      const total = doc.numPages;
      const startPage = Math.max(1, Math.min(total, args.startPage ?? 1));
      const endPage = Math.max(
        startPage,
        Math.min(total, args.endPage ?? Math.min(total, startPage + WHOLE_DOC_PAGES_PER_BATCH - 1)),
      );
      const batchTotal = endPage - startPage + 1;
      const pages: DocPageText[] = [];
      for (let pageNo = startPage; pageNo <= endPage; pageNo++) {
        signal.throwIfAborted();
        onProgress?.(pageNo - startPage + 1, batchTotal);
        const extracted = await extractPage(doc, entry.id, pageNo, signal);
        const ver = current(extracted);
        pages.push({
          page: pageNo,
          blockId: `p${pageNo}-b0`,
          text: ver.text,
        });
      }

      return buildWholeDocPassage({
        docId: entry.id,
        revision: `pdf-p${startPage}-${endPage}-of-${total}`,
        pages,
        totalDocPages: total,
        startPage,
        endPage,
      });
    } finally {
      if (ownedDoc) {
        await ownedDoc.destroy().catch(() => {});
      }
    }
  }

  // TXT or Notes
  const data = await content(entry.id);
  signal.throwIfAborted();
  if (!data) {
    throw Error('Document text is unavailable in this browser.');
  }
  const fullText = typeof data === 'string' ? data : (await data.text()).trim();
  const allPages = splitTextIntoSections(fullText);
  const total = Math.max(1, allPages.length);
  const startPage = Math.max(1, Math.min(total, args.startPage ?? 1));
  const endPage = Math.max(
    startPage,
    Math.min(total, args.endPage ?? Math.min(total, startPage + WHOLE_DOC_PAGES_PER_BATCH - 1)),
  );
  const slice = allPages.slice(startPage - 1, endPage);
  onProgress?.(1, 1);

  return buildWholeDocPassage({
    docId: entry.id,
    revision: `text-s${startPage}-${endPage}-of-${total}-${fullText.length}`,
    pages: slice,
    totalDocPages: total,
    startPage,
    endPage,
  });
}
