import type { PDFDocumentProxy } from 'pdfjs-dist';
import { maxInput, type Fragment, type Passage } from './explanation';
import { lessonMaxBlocks, type LessonMode } from './lesson';
import { extractPage, openPDF } from './pdf';
import { content, type Entry } from './repository';
import { current } from './source';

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
  totalChars: number;
  sampledChars: number;
  pageByBlockId: Record<string, number>;
};

function trimToWordBoundary(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  if (maxChars <= 0) return '';
  let cut = maxChars;
  if (/[\uD800-\uDBFF]/.test(text[cut - 1])) cut--;
  const space = text.lastIndexOf(' ', cut);
  if (space > Math.floor(maxChars * 0.6)) return text.slice(0, space).trimEnd();
  return text.slice(0, cut).trimEnd();
}

/**
 * Deterministically builds a single grounded `Passage` representing an entire document
 * within the server's `3,200` character / `24` block verified-citation budget.
 * - Includes 100% of the document when it already fits.
 * - Otherwise picks evenly spaced non-empty pages/sections across start, middle, and end.
 */
export function buildWholeDocPassage(args: {
  docId: string;
  revision: string;
  pages: readonly DocPageText[];
  maxChars?: number;
  maxBlocks?: number;
}): WholeDocPassageResult {
  const limitChars = args.maxChars ?? maxInput;
  const limitBlocks = args.maxBlocks ?? lessonMaxBlocks;
  const nonEmpty = args.pages
    .map((p) => ({
      page: p.page,
      blockId: p.blockId,
      text: p.text.replace(/\r\n/g, '\n').trim(),
    }))
    .filter((p) => p.text.length > 0);

  const totalPages = args.pages.length;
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
        error: 'No readable text found in this document. Try Extract text on scanned pages first.',
      },
      pagesCovered: [],
      totalPages,
      totalChars: 0,
      sampledChars: 0,
      pageByBlockId,
    };
  }

  // Case 1: entire document fits verbatim!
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
      totalChars,
      sampledChars: totalChars,
      pageByBlockId,
    };
  }

  // Case 2: pick evenly spaced representative pages/sections spanning the whole document.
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
 * by matching the quote verbatim against the sampled fragments.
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
  return 1;
}

/**
 * Loads all pages/sections of a document locally in the browser.
 * Reuses an already-open `PDFDocumentProxy` when invoked from inside the PDF reader.
 */
export async function loadWholeDocPassage(args: {
  entry: Entry;
  pdfDoc?: PDFDocumentProxy;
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
      const pages: DocPageText[] = [];
      for (let pageNo = 1; pageNo <= total; pageNo++) {
        signal.throwIfAborted();
        onProgress?.(pageNo, total);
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
        revision: `whole-pdf-${total}`,
        pages,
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
  const rawParagraphs = fullText.split(/\n{2,}/).filter((chunk) => chunk.trim().length > 0);
  const pages: DocPageText[] = [];
  let cursor = 0;
  for (let i = 0; i < rawParagraphs.length; i++) {
    const text = rawParagraphs[i].trim();
    const pos = fullText.indexOf(text, cursor);
    const offset = pos >= 0 ? pos : cursor;
    cursor = offset + text.length;
    pages.push({
      page: i + 1,
      blockId: `s${offset}-b0`,
      text,
    });
  }
  onProgress?.(1, 1);

  return buildWholeDocPassage({
    docId: entry.id,
    revision: `whole-text-${fullText.length}`,
    pages,
  });
}
