'use client';
import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  ListChecks,
  Minus,
  Network,
  Pause,
  PenLine,
  Play,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useAppearance, useSession } from '@/lib/session';
import { type Page, type Entry, type Position, writePage, pageNumbers } from '@/lib/repository';
import { current, version, type Citation } from '@/lib/source';
import { openPDF, extractPage } from '@/lib/pdf';
import { readingStyle } from '@/lib/reading-style';
import { usePosition } from '@/lib/use-position';
import type { ParsedPlanDestination } from '@/lib/study-plan';
import { ReaderToolbar, Ribbon } from './reader-toolbar';
import { IconButton, Button, Modal } from './ui';
import { Outline } from './outline';
import { Original } from './pdf-page';
import { Extract } from './extract';
import { ShowSource, highlight } from './show-source';
import { WholeDocumentStudyModal } from './whole-doc-study-modal';
import type { WholeDocAction } from '@/lib/whole-doc-study';

function PageJump({ n, count, go }: { n: number; count: number; go: (n: number) => void }) {
  return (
    <form
      className="page-jump"
      onSubmit={(e) => {
        e.preventDefault();
        const input = e.currentTarget.querySelector('input')!;
        go(+input.value);
        input.blur();
      }}
    >
      <IconButton label="Previous page" disabled={n === 1} onClick={() => go(n - 1)}>
        <ChevronLeft />
      </IconButton>
      <input
        key={n}
        aria-label="Page number"
        defaultValue={n}
        inputMode="numeric"
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          const value = +e.target.value;
          if (Number.isInteger(value) && value >= 1 && value <= count && value !== n) go(value);
          else e.target.value = String(n);
        }}
      />
      <span>of {count}</span>
      <IconButton label="Next page" disabled={n === count} onClick={() => go(n + 1)}>
        <ChevronRight />
      </IconButton>
    </form>
  );
}

export function PDFReader({
  entry,
  file,
  destination,
}: {
  entry: Entry;
  file: Blob;
  destination?: ParsedPlanDestination;
}) {
  const [doc, setDoc] = useState<PDFDocumentProxy>(),
    [error, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    let opened: PDFDocumentProxy | undefined;
    openPDF(file, controller.signal)
      .then((pdf) => {
        opened = pdf;
        if (!mounted || controller.signal.aborted) {
          void pdf.destroy().catch(() => {});
          return;
        }
        setDoc(pdf);
      })
      .catch(() => {
        if (mounted && !controller.signal.aborted) fail(true);
      });
    return () => {
      mounted = false;
      controller.abort();
      if (opened) void opened.destroy().catch(() => {});
    };
  }, [file]);
  if (!doc)
    return (
      <main className="wrap desk" id="content">
        <Link href="/" className="back">
          <ArrowLeft />
          Library
        </Link>
        <p role="status">
          {error ? 'This PDF could not be opened. Try an unlocked copy.' : 'Opening PDF…'}
        </p>
      </main>
    );
  return <Book entry={entry} doc={doc} destination={destination} />;
}
function Book({
  entry,
  doc,
  destination,
}: {
  entry: Entry;
  doc: PDFDocumentProxy;
  destination?: ParsedPlanDestination;
}) {
  const { update } = useSession(),
    { settings } = useAppearance();
  const save = usePosition(entry.id);
  const smriti = useSearchParams().get('from') === 'smriti';
  const initialTarget = (() => {
    if (destination?.kind === 'pdf-page') {
      if (destination.startPage < 1 || destination.startPage > doc.numPages) {
        return {
          position: entry.position ?? { offset: 0, page: 1 },
          notice: `Assigned page ${destination.startPage} is unavailable (document has ${doc.numPages} ${doc.numPages === 1 ? 'page' : 'pages'}). Showing your saved position.`,
        };
      }
      const clampedEnd = Math.min(doc.numPages, Math.max(destination.startPage, destination.endPage));
      const label =
        destination.startPage === clampedEnd
          ? `Study block: Page ${destination.startPage} of ${doc.numPages}`
          : `Study block: Pages ${destination.startPage}–${clampedEnd} of ${doc.numPages}`;
      return {
        position: {
          ...(entry.position ?? {}),
          page: destination.startPage,
          offset: 0,
        },
        notice: smriti ? `Smriti source · Page ${destination.startPage}` : label,
      };
    }
    if (destination?.kind === 'invalid') {
      return {
        position: entry.position ?? { offset: 0, page: 1 },
        notice: 'Assigned target link is invalid — showing your saved position.',
      };
    }
    return { position: entry.position ?? { offset: 0, page: 1 }, notice: '' };
  })();
  const [pos, setPos] = useState<Position>(initialTarget.position);
  const [planNotice, setPlanNotice] = useState(initialTarget.notice);
  const n = pos.page ?? 1,
    zoom = pos.zoom ?? 1;
  const [toolsOpen, setToolsOpen] = useState(false);
  const [focus, setFocus] = useState(false),
    [paused, pause] = useState(false);
  const [page, setPage] = useState<Page>(),
    [original, setOriginal] = useState<PDFPageProxy>();
  const [error, fail] = useState(''),
    [progress, count] = useState<number>();
  const [edit, editText] = useState<string>(),
    [source, cite] = useState<Citation>(),
    [wholeDocAction, setWholeDocAction] = useState<WholeDocAction | null>(null);
  const scroll = useRef<HTMLDivElement>(null),
    ratio = useRef(pos.offset);
  const id = entry.id,
    active = page?.number === n ? page : undefined;
  const visible = original?.pageNumber === n ? original : undefined;
  const text = active ? current(active) : undefined;
  // This reader mounts only after the local file has opened on the client.
  const [phone] = useState(() => window.matchMedia('(max-width: 44rem)').matches);
  const mode =
    pos.mode ?? (phone && text?.text.trim() && !active?.uncertain ? 'Reading' : 'Original');
  const go = useCallback(
    (next: Position, quote?: Citation) => {
      if (!next.page || !Number.isInteger(next.page) || next.page < 1 || next.page > doc.numPages)
        return;
      ratio.current = next.offset;
      setPos(next);
      save(next, true);
      cite(quote);
      fail('');
    },
    [doc, save],
  );
  function navigate(page: number) {
    go({ ...pos, page, offset: 0 });
  }
  function jump(ref: Citation) {
    go({ ...pos, mode, page: ref.page, offset: 0 }, ref);
  }
  useEffect(() => {
    let live = true;
    let result: PDFPageProxy | undefined;
    doc
      .getPage(n)
      .then((value) => {
        if (live) {
          result = value;
          setOriginal(value);
        }
      })
      .catch(() => {
        if (live) fail('Unable to open this page.');
      });
    return () => {
      live = false;
      result?.cleanup();
    };
  }, [doc, n]);
  useEffect(() => {
    const controller = new AbortController(),
      signal = controller.signal;
    async function run() {
      const local = await extractPage(doc, id, n, signal);
      signal.throwIfAborted();
      setPage(local);
      if (n === 1) void update(id, { excerpt: current(local).text.trim().slice(0, 200) });
      const done = new Set(await pageNumbers(id));
      if (!signal.aborted) count(done.size);
      if (paused) return;
      // One job at a time, nearest neighbours first. Navigation cancels this queue.
      for (let d = 1; d < doc.numPages && done.size < doc.numPages; d++) {
        for (const i of [n + d, n - d]) {
          if (i < 1 || i > doc.numPages || done.has(i)) continue;
          signal.throwIfAborted();
          await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
          await extractPage(doc, id, i, signal);
          signal.throwIfAborted();
          done.add(i);
          count(done.size);
        }
      }
    }
    run().catch(() => {
      if (!signal.aborted) {
        pause(true);
        fail('Local extraction stopped. Check free storage or try another page.');
      }
    });
    return () => controller.abort();
  }, [doc, id, n, paused, update]);
  useLayoutEffect(() => {
    const el = scroll.current!;
    const restore = () => {
      el.scrollTop = ratio.current * Math.max(0, el.scrollHeight - el.clientHeight);
    };
    restore();
    const observer = new ResizeObserver(restore);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [pos, settings, visible, text, focus]);
  useEffect(() => {
    const prose = scroll.current?.querySelector<HTMLElement>('.prose');
    if (!source || !prose || mode !== 'Reading') return;
    const frame = requestAnimationFrame(() => highlight(prose, source));
    return () => {
      cancelAnimationFrame(frame);
      CSS.highlights?.delete('source');
    };
  }, [source, mode, text]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.shiftKey ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        [...document.querySelectorAll('[role=dialog],[role=menu]')].some(
          (el) => el.getClientRects().length,
        ) ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        !window.getSelection()?.isCollapsed
      )
        return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        go({ ...pos, page: n + (e.key === 'ArrowLeft' ? -1 : 1), offset: 0 });
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [pos, n, go]);
  async function change(value?: string) {
    if (!active) return;
    try {
      const saved = await writePage(
        id,
        { ...active, correction: value ? version(value, n, crypto.randomUUID()) : undefined },
        'correction',
      );
      setPage(saved);
      editText(undefined);
      cite(undefined);
      if (n === 1) void update(id, { excerpt: current(saved).text.trim().slice(0, 200) });
    } catch {
      fail('Could not save this correction. Check browser storage.');
    }
  }
  const ribbon = (
    <Ribbon
      marked={!!entry.mark}
      mark={() => update(id, { mark: { ...pos, offset: ratio.current } })}
      remove={() => update(id, { mark: undefined })}
      jump={() => {
        if (entry.mark) go(entry.mark);
      }}
    />
  );
  const preview = text?.blocks.find((b) => b.end - b.start > 48) ?? text?.blocks[0];
  const sample = preview && text ? text.text.slice(preview.start, preview.end) : '';
  const sentence = sample.match(/^.{25,119}?[.!?।](?=\s|$)/u)?.[0];
  const excerpt =
    sentence ?? (sample.length > 120 ? sample.slice(0, 120).replace(/\s+\S*$/u, '') : sample);
  function showPassage(fallback: Citation) {
    const selected = window.getSelection();
    if (selected?.rangeCount && !selected.isCollapsed && text) {
      const range = selected.getRangeAt(0);
      const node = scroll.current?.querySelector('.prose')?.firstChild;
      if (node && range.startContainer === node && range.endContainer === node) {
        const start = range.startOffset,
          end = Math.min(start + 600, range.endOffset);
        const quote = text.text.slice(start, end);
        if (quote.trim())
          return go({ ...pos, mode: 'Original', offset: 0 }, { ...fallback, start, end, quote });
      }
    }
    go({ ...pos, mode: 'Original', offset: 0 }, fallback);
  }
  return (
    <div className={'reader pdf-reader' + (focus ? ' focused' : '')} style={readingStyle(settings)}>
      <ReaderToolbar
        key={[n, mode, text?.revision, zoom].join('-')}
        navigation={<Outline doc={doc} navigate={navigate} />}
        source={{ doc: id, page: n, version: text, jump }}
        title={entry.title}
        focus={focus}
        setFocus={setFocus}
        ribbon={<div className="pdf-mark">{ribbon}</div>}
      />
      <div className={'pdf-tools' + (toolsOpen ? ' tools-open' : '')}>
        <div className="pdf-progress" style={{ width: (100 * n) / doc.numPages + '%' }} />
        <div className="segments">
          {(['Original', 'Reading'] as const).map((v) => (
            <button
              key={v}
              aria-pressed={mode === v}
              onClick={() => go({ ...pos, mode: v, offset: ratio.current })}
            >
              {v}
            </button>
          ))}
        </div>
        <PageJump n={n} count={doc.numPages} go={navigate} />
        <IconButton
          label="Page tools"
          className="page-tools-toggle"
          aria-expanded={toolsOpen}
          onClick={() => setToolsOpen(!toolsOpen)}
        >
          <SlidersHorizontal />
        </IconButton>
        {mode === 'Original' ? (
          <div className="zoom">
            <IconButton
              label="Zoom out"
              disabled={zoom <= 0.5}
              onClick={() => go({ ...pos, zoom: zoom - 0.25, offset: ratio.current })}
            >
              <Minus />
            </IconButton>
            <button
              disabled={zoom === 1}
              onClick={() => go({ ...pos, zoom: 1, offset: ratio.current })}
              title="Fit to width"
              aria-label="Fit to width"
            >
              {zoom === 1 ? 'Fit width' : zoom * 100 + '%'}
            </button>
            <IconButton
              label="Zoom in"
              disabled={zoom >= 3}
              onClick={() => go({ ...pos, zoom: zoom + 0.25, offset: ratio.current })}
            >
              <Plus />
            </IconButton>
          </div>
        ) : (
          <div className="pdf-actions">
            {active && text && (
              <>
                <Button variant="quiet" onClick={() => editText(text.text)}>
                  <PenLine />
                  Correct text
                </Button>
                {preview && (
                  <ShowSource
                    source={{
                      quote: excerpt,
                      start: preview.start,
                      end: preview.start + excerpt.length,
                      page: n,
                      revision: text.revision,
                    }}
                    jump={showPassage}
                  />
                )}
              </>
            )}
          </div>
        )}
      </div>
      <div
        className={
          'pdf-status pdf-doc-study-bar' +
          (active && (!text?.text.trim() || error || active.uncertain) ? ' attention' : '')
        }
      >
        <div className="pdf-doc-actions" role="group" aria-label="Whole PDF study actions">
          <button
            type="button"
            className="pdf-doc-action-btn"
            onClick={() => setWholeDocAction('visual')}
          >
            <Network size={15} aria-hidden="true" />
            Visual
          </button>
          <button
            type="button"
            className="pdf-doc-action-btn"
            onClick={() => setWholeDocAction('explanation')}
          >
            <BookOpenText size={15} aria-hidden="true" />
            Explanation
          </button>
          <button
            type="button"
            className="pdf-doc-action-btn"
            onClick={() => setWholeDocAction('exam')}
          >
            <GraduationCap size={15} aria-hidden="true" />
            Exam ready
          </button>
          <button
            type="button"
            className="pdf-doc-action-btn"
            onClick={() => setWholeDocAction('quiz')}
          >
            <ListChecks size={15} aria-hidden="true" />
            Quiz
          </button>
        </div>
        {active?.label && active.label !== String(n) && <span>Printed {active.label}</span>}
        {progress !== undefined && progress < doc.numPages && (
          <button
            onClick={() => {
              fail('');
              pause(!paused);
            }}
          >
            {paused ? <Play /> : <Pause />}
            {paused ? 'Resume' : 'Pause'} · {progress} of {doc.numPages} extracted
          </button>
        )}
        {active?.uncertain && !active.correction && <span>Check column order</span>}
        {active?.correction && <span>Corrected text</span>}
        {active?.ocr && !active.correction && <span>Extracted text</span>}
        {active && (active.ocr || !text?.text.trim() || active.uncertain) && (
          <Extract
            key={n}
            doc={doc}
            id={id}
            page={active}
            onPage={(p) => {
              setPage(p);
              if (n === 1) void update(id, { excerpt: current(p).text.slice(0, 200) });
            }}
          />
        )}
        {error && <span role="alert">{error}</span>}
      </div>
      {wholeDocAction && (
        <WholeDocumentStudyModal
          entry={entry}
          pdfDoc={doc}
          initialAction={wholeDocAction}
          open={true}
          onClose={() => setWholeDocAction(null)}
          onJumpToCitation={(ref) => {
            jump(ref);
          }}
        />
      )}
      {planNotice && (
        <div className="plan-target-banner" role="status">
          <span>{planNotice}</span>
          <button type="button" className="button quiet" onClick={() => setPlanNotice('')}>
            Dismiss
          </button>
        </div>
      )}
      {source && (
        <div className="source-note">
          <span>
            {source.revision !== 'local-1' ? 'Edited or extracted text · ' : ''}Page {source.page} ·
            “{source.quote}”
          </span>
          <IconButton label="Dismiss excerpt" onClick={() => cite(undefined)}>
            <X />
          </IconButton>
        </div>
      )}
      <main
        className="pdf-scroll"
        aria-label={'Page ' + n + ' of ' + doc.numPages}
        id="content"
        ref={scroll}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget,
            span = el.scrollHeight - el.clientHeight;
          if (span > 0) {
            ratio.current = el.scrollTop / span;
            save({ ...pos, offset: ratio.current });
          }
        }}
      >
        {mode === 'Original' ? (
          visible && (
            <div className="pdf-frame">
              <Original
                page={visible}
                zoom={zoom}
                source={source}
                sourceText={source ? text?.text : undefined}
              />
            </div>
          )
        ) : (
          <article className="reading-sheet">
            <div className="page-caption">
              Page {n} <span>of</span> {doc.numPages}
            </div>
            {text?.text.trim() ? (
              <div dir="auto" className="prose">
                {text.text}
              </div>
            ) : (
              <p className="no-text">
                {active
                  ? 'No selectable text on this page. Use Extract text above or switch to Original.'
                  : 'Reading page…'}
              </p>
            )}
          </article>
        )}
      </main>
      <Modal
        title="Correct page text"
        open={edit !== undefined}
        close={() => editText(undefined)}
        variant="add-modal"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void change(edit?.trim());
          }}
        >
          <label className="field">
            Page {n} · Original preserved
            <textarea
              className="input"
              value={edit ?? ''}
              onChange={(e) => editText(e.target.value)}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            {active?.correction && (
              <Button variant="quiet" onClick={() => change()}>
                Restore extraction
              </Button>
            )}
            <Button type="submit" disabled={!edit?.trim()}>
              Save correction
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
