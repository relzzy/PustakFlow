'use client';
import { BookOpen } from 'lucide-react';
import { Button } from './ui';
import { locate, type Citation } from '@/lib/source';

export function ShowSource({
  source,
  jump,
}: {
  source: Citation;
  jump: (source: Citation) => void;
}) {
  return (
    <Button
      variant="quiet"
      className="source-button"
      onMouseDown={(e) => {
        if (!window.getSelection()?.isCollapsed) e.preventDefault();
      }}
      onClick={() => jump(source)}
    >
      <BookOpen />
      Show source
    </Button>
  );
}
// Highlight only an unambiguous text-layer match, never inferred image coordinates.
export function highlight(root: HTMLElement, citation: Citation) {
  if (!CSS.highlights) return false;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  const nodes: { node: Text; at: number }[] = [];
  let text = '';
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.nodeName === 'BR') text += '\n';
    if (node.nodeType === Node.TEXT_NODE) {
      nodes.push({ node, at: text.length });
      text += node.data;
    }
  }
  const hit = locate(text, citation.quote);
  if (!hit) return false;
  const exact = text.slice(citation.start, citation.end) === citation.quote;
  if ((!exact || root.classList.contains('textLayer')) && !hit.unique) return false;
  const { start, end } = exact ? citation : hit;
  const range = document.createRange();

  for (const { node, at } of nodes) {
    if (start >= at && start < at + node.length) range.setStart(node, start - at);
    if (end > at && end <= at + node.length) {
      range.setEnd(node, end - at);
      break;
    }
  }
  if (range.collapsed) return false;
  CSS.highlights.set('source', new Highlight(range));
  const rect = range.getBoundingClientRect();
  const scroll = root.closest('.pdf-scroll');
  if (scroll)
    scroll.scrollBy(0, rect.top - scroll.getBoundingClientRect().top - scroll.clientHeight * 0.35);
  else window.scrollBy(0, rect.top - innerHeight * 0.35);
  return true;
}
