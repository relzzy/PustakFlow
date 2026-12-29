import type { PDFDocumentProxy } from 'pdfjs-dist';
export async function openPDF(file: Blob, signal: AbortSignal): Promise<PDFDocumentProxy> {
  const pdf = await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc = '/pdfjs/build/pdf.worker.min.mjs';
  const chunkSize = 262144;
  const initial = new Uint8Array(await file.slice(0, chunkSize).arrayBuffer());
  class LocalRange extends pdf.PDFDataRangeTransport {
    closed = false;
    requestDataRange(start: number, end: number) {
      file
        .slice(start, end)
        .arrayBuffer()
        .then((bytes) => {
          if (!this.closed) this.onDataRange(start, new Uint8Array(bytes));
        })
        .catch(() => release());
    }
    abort() {
      this.closed = true;
    }
  }
  const transport = new LocalRange(file.size, initial, true);
  signal.throwIfAborted();
  const task = pdf.getDocument({
    ...(file.size <= chunkSize
      ? { data: initial }
      : {
          range: transport,
          rangeChunkSize: chunkSize,
          disableStream: true,
          disableAutoFetch: true,
        }),
    verbosity: pdf.VerbosityLevel.ERRORS,
    isEvalSupported: false,
    cMapUrl: '/pdfjs/cmaps/',
    cMapPacked: true,
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
    iccUrl: '/pdfjs/iccs/',
    canvasMaxAreaInBytes: 64000000,
  });
  const release = () => {
    void task.destroy().catch(() => {});
  };
  signal.addEventListener('abort', release, { once: true });
  try {
    const doc = await task.promise;
    if (!doc.numPages) throw Error();
    return doc;
  } catch (e) {
    release();
    if (e instanceof Error && e.name === 'PasswordException')
      throw Error('This PDF is encrypted. Open an unlocked copy instead.');
    throw Error('Cannot open this PDF. It may be corrupt or empty.');
  } finally {
    signal.removeEventListener('abort', release);
  }
}
export async function inspect(file: File, signal: AbortSignal) {
  if (!/^%PDF-/.test(await file.slice(0, 8).text()))
    throw Error('This file does not contain a PDF header.');
  const doc = await openPDF(file, signal);
  try {
    await doc.getPage(1);
    return doc.numPages;
  } finally {
    await doc.destroy();
  }
}

import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { version } from './source';
import { readPage, writePage, type Page } from './repository';

export function extract(items: TextItem[], width: number, n: number, label?: string): Page {
  let raw = '',
    uncertain = false,
    previous: TextItem | undefined;
  for (const item of items) {
    if (!item.str) {
      if (item.hasEOL && !raw.endsWith('\n')) raw += '\n';
      continue;
    }
    if (previous) {
      const [, , , , x, y] = item.transform;
      const dy = previous.transform[5] - y,
        dx = x - previous.transform[4] - previous.width;
      const h = Math.max(1, item.height, previous.height);
      if (dy < -h * 2 || (Math.abs(dy) < h * 0.35 && dx > width * 0.14)) uncertain = true;
      // Reflow a wrapped line only when the baselines and font sizes agree.
      const lastLine =
        raw
          .slice(Math.max(0, raw.length - 220))
          .trimEnd()
          .split('\n')
          .at(-1) ?? '';
      const continuing =
        dy > h * 0.78 &&
        // Some textbooks use 1.6–1.8 line spacing. Preserve paragraph
        // breaks after punctuation while joining mid-sentence continuations.
        (dy <= h * 1.55 || (dy <= h * 1.8 && !/[.!?।:]$/u.test(lastLine))) &&
        Math.abs(item.height - previous.height) < h * 0.15 &&
        lastLine.length >= 28 &&
        !/[=∑∫±≤≥]/u.test(lastLine) &&
        !/^\s*(?:[•▪◦]|\d+\.)\s/.test(item.str);
      if (continuing) {
        raw = raw.trimEnd() + ' ';
      } else if (
        Math.abs(dy) > h * 1.55 ||
        (dy > h * 0.78 && Math.abs(item.height - previous.height) > h * 0.2)
      ) {
        raw = raw.replace(/\n$/, '') + '\n\n';
      } else if (Math.abs(dy) > h * 0.78 && !raw.endsWith('\n')) raw += '\n';
      else if (dx > h * 0.22 && !/\s$/.test(raw) && !/^\s/.test(item.str)) raw += ' ';
    }
    raw += item.str;
    if (item.hasEOL) raw += '\n';
    previous = item;
  }
  return {
    number: n,
    label,
    uncertain,
    raw: items.map((t) => t.str + (t.hasEOL ? '\n' : '')).join(''),
    local: version(raw, n, 'local-1'),
  };
}
const labelsByDoc = new WeakMap<PDFDocumentProxy, Promise<string[] | null>>();
export async function extractPage(
  doc: PDFDocumentProxy,
  id: string,
  n: number,
  signal: AbortSignal,
) {
  const cached = await readPage(id, n);
  if (cached) return cached;
  signal.throwIfAborted();
  const page = await doc.getPage(n);
  const data = await page.getTextContent({ disableNormalization: true });
  signal.throwIfAborted();
  if (!labelsByDoc.has(doc))
    labelsByDoc.set(
      doc,
      doc.getPageLabels().catch(() => null),
    );
  const labels = await labelsByDoc.get(doc);
  const result = extract(
    data.items.filter((item): item is TextItem => 'str' in item),
    page.view[2] - page.view[0],
    n,
    labels?.[n - 1],
  );
  signal.throwIfAborted();
  return writePage(id, result, 'local');
}
