'use client';
import { useEffect } from 'react';

function selectAt(root: Element, x: number, y: number) {
  const selection = window.getSelection();
  if (
    !root.isConnected ||
    !selection?.isCollapsed ||
    document.activeElement?.matches('input,textarea')
  )
    return;
  const point = document.caretPositionFromPoint?.(x, y);
  const legacy = point ? null : document.caretRangeFromPoint?.(x, y);
  const node = point?.offsetNode ?? legacy?.startContainer;
  const offset = point?.offset ?? legacy?.startOffset;
  if (!(node instanceof Text) || !root.contains(node) || offset === undefined) return;

  // Start with the pressed sentence in reflowed text, or the physical text run
  // in Original PDF view. Bound the work for multi-megabyte notes.
  const left = Math.max(0, offset - 600);
  const text = node.data.slice(left, offset + 600);
  const segments = new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text);
  const hit = segments.containing(Math.min(offset - left, text.length - 1));
  if (!hit || !hit.segment.trim()) return;
  const start = left + hit.index + hit.segment.length - hit.segment.trimStart().length;
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, start + hit.segment.trim().length);
  selection.removeAllRanges();
  selection.addRange(range);
}

// Some touch browsers turn a stationary long press into a plain click.
// Let native selection, drag handles, scrolling and pinch zoom take priority.
export function useTouchSelection(studying: boolean | undefined) {
  useEffect(() => {
    if (studying || !Intl.Segmenter) return;
    let press: { root: Element; x: number; y: number; time: number } | undefined;
    let timer = 0;
    function cancel() {
      window.clearTimeout(timer);
      press = undefined;
    }
    function start(event: TouchEvent) {
      cancel();
      const root =
        event.target instanceof Element &&
        event.target.closest('#content .prose, #content .textLayer span');
      if (!root || event.touches.length !== 1 || !window.getSelection()?.isCollapsed) return;
      const { clientX: x, clientY: y } = event.touches[0];
      press = { root, x, y, time: event.timeStamp };
    }
    function move(event: TouchEvent) {
      const touch = event.touches[0];
      if (press && (!touch || Math.hypot(touch.clientX - press.x, touch.clientY - press.y) > 8))
        cancel();
    }
    function end(event: TouchEvent) {
      const held = press;
      press = undefined;
      if (!held || event.timeStamp - held.time < 480 || !window.getSelection()?.isCollapsed) return;
      timer = window.setTimeout(() => selectAt(held.root, held.x, held.y), 60);
    }
    document.addEventListener('touchstart', start, { passive: true });
    document.addEventListener('touchmove', move, { passive: true });
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', cancel);
    document.addEventListener('selectionchange', checkNative);
    function checkNative() {
      if (!window.getSelection()?.isCollapsed) cancel();
    }
    return () => {
      cancel();
      document.removeEventListener('touchstart', start);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', cancel);
      document.removeEventListener('selectionchange', checkNative);
    };
  }, [studying]);
}
