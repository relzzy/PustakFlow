'use client';
import type { PDFPageProxy, RenderTask, TextLayer } from 'pdfjs-dist';
import { useEffect, useState, useRef } from 'react';
import { highlight } from './show-source';
import type { Citation } from '@/lib/source';

export function Original({
  page,
  zoom,
  source,
  sourceText,
}: {
  page: PDFPageProxy;
  zoom: number;
  source?: Citation;
  sourceText?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [error, fail] = useState('');
  useEffect(() => {
    const root = container.current!;
    let sequence = 0,
      active = true,
      task: RenderTask | undefined,
      layer: TextLayer | undefined;
    const canvas = document.createElement('canvas'),
      overlay = document.createElement('div');
    overlay.className = 'textLayer';
    root.replaceChildren(canvas, overlay);
    async function paint(ticket: number) {
      const pdf = await import('pdfjs-dist');
      if (!active || ticket !== sequence) return;
      const unit = page.getViewport({ scale: 1 });
      const view = page.getViewport({ scale: root.clientWidth / unit.width });
      const density = Math.min(
        devicePixelRatio || 1,
        2,
        Math.sqrt(12000000 / (view.width * view.height)),
        8192 / Math.max(view.width, view.height),
      );
      canvas.width = Math.ceil(view.width * density);
      canvas.height = Math.ceil(view.height * density);
      overlay.style.setProperty('--total-scale-factor', String(view.scale));
      task = page.render({ canvas, viewport: view, transform: [density, 0, 0, density, 0, 0] });
      await task.promise;
      if (!active || ticket !== sequence) return;
      const data = await page.getTextContent({ disableNormalization: true });
      if (!active || ticket !== sequence) return;
      layer = new pdf.TextLayer({ textContentSource: data, container: overlay, viewport: view });
      await layer.render();
      if (active && ticket === sequence && source) highlight(overlay, source, sourceText);
    }
    let width = 0;
    const observer = new ResizeObserver(() => {
      if (!root.clientWidth || width === root.clientWidth) return;
      width = root.clientWidth;
      task?.cancel();
      layer?.cancel();
      overlay.replaceChildren();
      paint(++sequence).catch((e) => {
        if (active && e.name !== 'RenderingCancelledException' && e.name !== 'AbortException')
          fail('This page could not be fully rendered. Try Reading or a different page.');
      });
    });
    observer.observe(root);
    return () => {
      active = false;
      observer.disconnect();
      task?.cancel();
      layer?.cancel();
      CSS.highlights?.delete('source');
      canvas.width = canvas.height = 0;
      root.replaceChildren();
    };
  }, [page, source, sourceText, zoom]);
  const view = page.getViewport({ scale: 1 });
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div
        ref={container}
        className="pdf-original"
        style={{ width: zoom * 100 + '%', aspectRatio: view.width + '/' + view.height }}
      />
    </>
  );
}
