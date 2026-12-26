import { locate, mapTextRange, type Citation } from './source';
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

type Span = { start: number; end: number };

export function capture(source: StudySource): Passage | undefined {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return;
  const range = selection.getRangeAt(0);
  const root = document.querySelector('#content .prose, #content .textLayer');
  if (!root || !range.intersectsNode(root)) return;
  // Clip drags that cross the heading or page margin to the actual text.
  const clipped = range.cloneRange();
  if (!root.contains(range.startContainer)) clipped.setStart(root, 0);
  if (!root.contains(range.endContainer)) clipped.setEnd(root, root.childNodes.length);
  if (clipped.collapsed) return;
  if (
    root.classList.contains('prose') &&
    clipped.startContainer === root.firstChild &&
    clipped.endContainer === root.firstChild
  ) {
    return passageFor(source, { start: clipped.startOffset, end: clipped.endOffset });
  }
  const before = document.createRange();
  before.selectNodeContents(root);
  before.setEnd(clipped.startContainer, clipped.startOffset);
  const start = before.toString().length;
  const text = source.notes ?? source.version?.text ?? '';
  const span = mapTextRange(root.textContent, text, start, start + clipped.toString().length);
  if (span) return passageFor(source, span);
  return {
    doc: source.doc,
    page: source.page,
    revision: source.version?.revision ?? 'notes-1',
    selection: true,
    parts: [],
    truncated: false,
    error:
      'This highlight does not match the extracted text. Choose paragraphs or switch to Reading.',
  };
}

export function passageFor(source: StudySource, span?: Span): Passage {
  const { doc, page, notes } = source;
  const data = source.version;
  const text = notes ?? data?.text ?? '';
  const base = {
    doc,
    page,
    revision: data?.revision ?? 'notes-1',
    selection: !!span,
    parts: [],
    truncated: false,
  };
  if (!text.length)
    return { ...base, error: 'This page has no readable text. Extract or correct the page first.' };
  let start = 0,
    end = text.length;
  if (span) {
    start = span.start;
    end = span.end;
  } else if (notes) {
    const offset = source.anchor?.() ?? 0;
    const previous = notes.lastIndexOf('\n\n', offset);
    start = Math.max(0, previous < 0 ? 0 : previous + 2);
    if (offset - start >= maxInput) start = offset;
    const next = notes.indexOf('\n\n', offset + 1);
    if (next > start) end = next;
  }
  let until = Math.min(end, start + maxInput);
  if (until < end && /[\uD800-\uDBFF]/.test(text[until - 1])) until--;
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
