'use client';
import { useState, useEffect, useRef } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ScanText } from 'lucide-react';
import { availability, post, type Availability } from '@/lib/cloud';
import { type Page, type Block, readPage, writePage } from '@/lib/repository';
import { version } from '@/lib/source';
import { extractPage } from '@/lib/pdf';
import { Button, Modal } from './ui';

type Output = {
  index: number;
  blocks: {
    text: string;
    layout_tag?: string;
    bbox_norm?: number[];
    coordinates?: { x1: number; y1: number; x2: number; y2: number };
  }[];
};
async function raster(doc: PDFDocumentProxy, n: number, signal: AbortSignal) {
  const page = await doc.getPage(n);
  const unit = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: Math.min(2.5, 2200 / Math.max(unit.width, unit.height)),
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  signal.throwIfAborted();
  const task = page.render({ canvas, viewport });
  const cancel = () => task.cancel();
  signal.addEventListener('abort', cancel);
  try {
    await task.promise;
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) => (value ? resolve(value) : reject(Error('Could not prepare this page.'))),
        'image/jpeg',
        0.89,
      ),
    );
  } finally {
    signal.removeEventListener('abort', cancel);
    canvas.width = canvas.height = 0;
  }
}
function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', cancel, { once: true });
  });
}
async function request(body: FormData | string, signal: AbortSignal, key?: string) {
  try {
    return await post('parse', body, signal, key);
  } catch (e) {
    if (!(e instanceof TypeError || (e instanceof Error && 'status' in e && e.status === 503)))
      throw e;
    await wait(1500, signal);
    return post('parse', body, signal, key);
  }
}
export function Extract({
  doc,
  id,
  page,
  onPage,
}: {
  doc: PDFDocumentProxy;
  id: string;
  page: Page;
  onPage: (page: Page) => void;
}) {
  const n = page.number;
  const [open, show] = useState(false),
    [end, setEnd] = useState(n),
    [language, languageSet] = useState('indic');
  const [message, report] = useState(''),
    [status, setStatus] = useState(''),
    [error, fail] = useState('');
  const [config, setConfig] = useState<Availability>(),
    [refresh, allow] = useState(false);
  const [existing, setExisting] = useState<number[]>();
  const controller = useRef<AbortController | null>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const pages = Array.from({ length: end - n + 1 }, (_, i) => n + i);
  const selected = pages.filter((p) => refresh || !existing?.includes(p));
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    const check = new AbortController();
    const list = Array.from({ length: end - n + 1 }, (_, i) => n + i);
    Promise.all([availability(check.signal), Promise.all(list.map((i) => readPage(id, i)))])
      .then(([result, stored]) => {
        if (check.signal.aborted) return;
        setConfig(result);
        setExisting(stored.flatMap((p) => (p?.ocr ? [p.number] : [])));
      })
      .catch(() => {
        if (!check.signal.aborted) fail('Could not check availability or saved pages.');
      });
    return () => check.abort();
  }, [id, n, end, open]);
  function close() {
    controller.current?.abort();
    setStatus('');
    show(false);
    setExisting(undefined);
    allow(false);
    fail('');
    report('');
  }
  async function run() {
    if (!config || config.error || status || !selected.length) return;
    const job = new AbortController();
    controller.current = job;
    const signal = AbortSignal.any([job.signal, AbortSignal.timeout(180000)]);
    fail('');
    report('');
    try {
      const data = new FormData();
      data.set('language', language);
      let bytes = 2048;
      for (const [i, p] of selected.entries()) {
        setStatus('Preparing page ' + p + '…');
        const jpeg = await raster(doc, p, signal);
        bytes += jpeg.size;
        if (bytes > config.maxBytes)
          throw Error(
            'The images exceed the server limit. Try a smaller range or a lower-resolution scan.',
          );
        data.append('file', jpeg, 'page-' + (i + 1) + '.jpg');
      }
      setStatus('Submitting selected pages…');
      const { ticket } = await request(data, signal, crypto.randomUUID());
      setStatus('Waiting for Sarvam…');
      let result;
      for (let attempt = 0; attempt < 32; attempt++) {
        await wait(Math.min(6000, 1200 * 1.45 ** attempt), signal);
        result = await request(JSON.stringify({ ticket }), signal);
        if (!result.pending) break;
      }
      if (!result?.pages)
        throw Error('Timed out waiting for extraction. The provider may still finish the job.');
      const done: number[] = [];
      for (const output of result.pages as Output[]) {
        const number = selected[output.index - 1];
        if (!number || done.includes(number)) continue;
        let text = '';
        const blocks: Block[] = [];
        for (const b of output.blocks) {
          if (text) text += '\n\n';
          const start = text.length,
            c = b.coordinates;
          text += b.text;
          blocks.push({
            id: 'p' + number + '-b' + start,
            start,
            end: text.length,
            tag: b.layout_tag,
            box: b.bbox_norm ?? (c ? [c.x1, c.y1, c.x2, c.y2] : undefined),
          });
        }
        const prior = await extractPage(doc, id, number, signal);
        signal.throwIfAborted();
        const saved = await writePage(
          id,
          { ...prior, ocr: version(text, number, 'ocr-' + crypto.randomUUID(), blocks) },
          'ocr',
        );
        signal.throwIfAborted();
        if (n === number) onPage(saved);
        done.push(number);
      }
      const missing = selected.filter((i) => !done.includes(i));
      if (!done.length) throw Error('No usable blocks returned. Existing page text was kept.');
      setExisting([...(existing ?? []), ...done]);
      allow(false);
      report(
        'Saved extraction for ' +
          done.join(', ') +
          '. ' +
          (missing.length
            ? 'No result for ' + missing.join(', ') + '.'
            : 'Open Reading to review it.'),
      );
    } catch (e) {
      if (!job.signal.aborted)
        fail(
          signal.aborted
            ? 'Extraction timed out. Sarvam may still finish the request.'
            : e instanceof Error
              ? e.message
              : 'Unable to extract these pages.',
        );
    } finally {
      if (!job.signal.aborted) setStatus('');
    }
  }
  return (
    <>
      <button ref={trigger} onClick={() => show(true)}>
        <ScanText />
        {page.ocr
          ? 'Review extraction'
          : page.local.text.trim().length < 35
            ? 'Extract text'
            : 'Improve extraction'}
      </button>
      <Modal
        open={open}
        close={close}
        title="Extract page text"
        variant="extract-modal"
        returnTo={trigger}
      >
        <div className="extract-body">
          <p>
            Send only the selected page images to Sarvam Document AI. Uploads and results are
            retained for 45 days by default. Removing a local document does not delete them at
            Sarvam.
          </p>
          <fieldset className="grid gap-3" disabled={!!status}>
            <label className="field">
              Pages
              <select
                className="input"
                value={end}
                onChange={(e) => {
                  setExisting(undefined);
                  setEnd(+e.target.value);
                  report('');
                }}
              >
                {Array.from({ length: Math.min(3, doc.numPages - n + 1) }, (_, i) => (
                  <option key={i} value={n + i}>
                    {i ? 'Pages ' + n + '–' + (n + i) : 'Page ' + n}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Document language
              <select
                className="input"
                value={language}
                onChange={(e) => languageSet(e.target.value)}
              >
                <option value="indic">Indic languages</option>
                <option value="en-IN">English</option>
                <option value="kn-IN">Kannada</option>
                <option value="hi-IN">Hindi</option>
              </select>
            </label>
            {!!existing?.length && (
              <label>
                <input
                  type="checkbox"
                  checked={refresh}
                  onChange={(e) => allow(e.target.checked)}
                />{' '}
                Refresh existing results for {existing.join(', ')}
              </label>
            )}
          </fieldset>
          {page.correction && (
            <p>Your correction remains the reading text until you restore extraction.</p>
          )}
          {message && <p role="status">{message}</p>}
          {(config?.error || error) && <p role="alert">{config?.error || error}</p>}
          {status && (
            <p role="status">
              {status} Cancelling stops local work. Submitted jobs may still incur charges.
            </p>
          )}
          <div className="actions">
            <Button variant="quiet" onClick={close}>
              {status ? 'Cancel' : 'Close'}
            </Button>
            {!!selected.length && (
              <Button disabled={!existing || !config || !!config.error || !!status} onClick={run}>
                Send {selected.length === 1 ? 'page' : 'pages'} {selected.join(', ')}
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </>
  );
}
