import { locate, type Citation } from './source';
import type { Block, Version } from './repository';
export const promptVersion = 'passage-1';
export const maxInput = 3200;
export type Fragment = { id: string; text: string; start: number };
export type Passage = {
  doc: string;
  page?: number;
  revision: string;
  selection: boolean;
  parts: Fragment[];
  truncated: boolean;
  error?: string;
};
export type StudySource = {
  doc: string;
  page?: number;
  version?: Version;
  notes?: string;
  anchor?: () => number;
  jump: (c: Citation) => void;
};

export function capture(source: StudySource): Passage {
  const { doc, page, notes } = source;
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
  const root = document.querySelector('#content .prose, #content .textLayer');
  const chosen = !!range && !range.collapsed && !!root?.contains(range.commonAncestorContainer);
  const data = source.version;
  const text = notes ?? data?.text ?? '';
  const base = {
    doc,
    page,
    revision: data?.revision ?? 'notes-1',
    selection: chosen,
    parts: [],
    truncated: false,
  };
  if (!text.trim())
    return { ...base, error: 'This page has no readable text. Extract or correct the page first.' };
  let start = 0,
    end = text.length;
  if (chosen) {
    if (
      root?.classList.contains('prose') &&
      range.startContainer === root.firstChild &&
      range.endContainer === root.firstChild
    ) {
      start = range.startOffset;
      end = range.endOffset;
    } else {
      const hit = locate(text, selection!.toString());
      if (!hit?.unique)
        return {
          ...base,
          error: 'This selection could not be located precisely. Select it in Reading instead.',
        };
      start = hit.start;
      end = hit.end;
    }
  } else if (notes) {
    const offset = source.anchor?.() ?? 0;
    const previous = notes.lastIndexOf('\n\n', offset);
    start = Math.max(0, previous < 0 ? 0 : previous + 2);
    if (offset - start >= maxInput) start = offset;
    const next = notes.indexOf('\n\n', offset + 1);
    if (next > start) end = next;
  }
  const until = Math.min(end, start + maxInput);
  const blocks: Block[] = data?.blocks ?? [{ id: 's' + start + '-b0', start, end: until }];
  const parts: Fragment[] = [];
  let truncated = until < end;
  for (const b of blocks) {
    const from = Math.max(start, b.start),
      to = Math.min(until, b.end);
    if (to <= from) continue;
    const piece = text.slice(from, to);
    if (!piece.trim()) continue;
    if (parts.length === 24) {
      truncated = true;
      break;
    }
    parts.push({ id: b.id, text: piece, start: from });
  }
  return {
    ...base,
    parts,
    truncated,
    error: parts.length ? undefined : 'Select a passage containing text.',
  };
}
export function verifyQuote(parts: Fragment[], id: string, quote: string) {
  const block = parts.find((b) => b.id === id);
  if (!block) return;
  const hit = locate(block.text, quote);
  if (!hit) return;
  return {
    blockId: id,
    quote: block.text.slice(hit.start, hit.end),
    start: block.start + hit.start,
    end: block.start + hit.end,
  };
}
export async function cacheKey(p: Passage, model: string) {
  const bytes = new TextEncoder().encode(
    JSON.stringify([promptVersion, model, p.doc, p.page, p.revision, p.selection, p.parts]),
  );
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('');
}
