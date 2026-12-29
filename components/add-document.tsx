'use client';
import { useRef, useState, useEffect, useEffectEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, FolderOpen, ArrowRight, FileUp, TextCursorInput } from 'lucide-react';
import { type Entry, useSession } from '@/lib/session';
import { useTourCheckpoint } from '@/lib/auth';
import { nextTourCheckpoint } from '@/lib/integration/adapters';
import { deriveTitle } from '@/lib/title';
import { inspect } from '@/lib/pdf';
import { Button, Modal, Field, SessionNote } from './ui';
import { pageCopy, usePageLocale } from '@/lib/interface-copy/page-copy';

type Draft = { entry: Entry; data: Blob | string };
async function fingerprint(file: Blob, signal: AbortSignal) {
  const parts = [];
  for (let start = 0; start < file.size; start += 4194304) {
    signal.throwIfAborted();
    const bytes = await file.slice(start, start + 4194304).arrayBuffer();
    parts.push(await crypto.subtle.digest('SHA-256', bytes));
  }
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', await new Blob(parts).arrayBuffer())),
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('');
}
export function AddDocument() {
  const locale = usePageLocale();
  const [open, setOpen] = useState(false),
    [discard, setDiscard] = useState(false);
  const [paste, setPaste] = useState(false),
    [drag, setDrag] = useState(false);
  const [text, setText] = useState(''),
    [title, setTitle] = useState('');
  const [file, select] = useState<File>(),
    [error, setError] = useState('');
  const [busy, setBusy] = useState(false),
    [duplicate, offer] = useState<Entry>(),
    [temporary, fallback] = useState<Draft>();
  const input = useRef<HTMLInputElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    job = useRef<AbortController | null>(null);
  const { entries, add, unavailable, refresh } = useSession();
  const { checkpoint, saveTourCheckpoint } = useTourCheckpoint();
  const router = useRouter();
  function clear() {
    setError('');
    offer(undefined);
    fallback(undefined);
  }
  function choose(f: File) {
    clear();
    select(undefined);
    if (!/\.(pdf|txt)$/i.test(f.name)) return setError(pageCopy('add.errType', locale));
    if (!f.size) return setError(pageCopy('add.errEmpty', locale));
    if (f.size > (/\.pdf$/i.test(f.name) ? 100 : 2) * 1048576)
      return setError(pageCopy('add.errSize', locale));
    select(f);
  }
  const dropped = useEffectEvent(choose);
  useEffect(() => {
    function over(e: DragEvent) {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        if (!busy) setDrag(true);
      }
    }
    function leave(e: DragEvent) {
      if (!e.relatedTarget) setDrag(false);
    }
    function drop(e: DragEvent) {
      e.preventDefault();
      setDrag(false);
      if (busy || discard) return;
      const files = e.dataTransfer?.files;
      if (!files?.length) return;
      setOpen(true);
      setPaste(false);
      if (files.length !== 1) {
        select(undefined);
        clear();
        setError(pageCopy('add.errOneDoc', locale));
      } else dropped(files[0]);
    }
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('drop', drop);
    };
  }, [busy, discard, locale]);
  useEffect(() => () => job.current?.abort(), []);
  function reset() {
    job.current?.abort();
    setBusy(false);
    setOpen(false);
    setDiscard(false);
    setText('');
    setTitle('');
    select(undefined);
    setPaste(false);
    clear();
  }
  function close() {
    if (busy) {
      job.current?.abort();
      setBusy(false);
      return;
    }
    if (discard) setDiscard(false);
    else if (title || text) setDiscard(true);
    else reset();
  }
  const canStart = paste ? !!text.trim() : !!file;
  function read(id: string) {
    reset();
    router.push('/read/' + id);
  }
  async function start() {
    if (!canStart || busy) return;
    if (duplicate) return read(duplicate.id);
    const controller = new AbortController();
    job.current = controller;
    const signal = controller.signal;
    setBusy(true);
    setError('');
    try {
      let draft = temporary;
      if (!draft) {
        const source = paste ? new Blob([text.trim()]) : file!;
        const kind = paste ? 'Notes' : /\.pdf$/i.test(file!.name) ? 'PDF' : 'TXT';
        if (kind !== 'PDF' && source.size > 2097152) throw Error('Text is limited to 2 MiB.');
        const hash = await fingerprint(source, signal);
        signal.throwIfAborted();
        const old = entries.find((item) => item.hash === hash);
        if (old) {
          offer(old);
          return;
        }
        let body = '',
          count;
        if (kind === 'PDF') count = await inspect(file!, signal);
        else {
          try {
            body = new TextDecoder('utf-8', { fatal: true })
              .decode(await source.arrayBuffer())
              .trim();
          } catch {
            throw Error('Choose a UTF-8 plain text file.');
          }
          if (!body || body.includes('\0')) throw Error('No usable plain text found.');
        }
        const label =
          title.trim() ||
          deriveTitle(
            (paste ? '' : file!.name.replace(/\.[^.]+$/, '').trim()) ||
              body.split(/[\r\n]/, 1)[0] ||
              file!.name,
          );
        const entry: Entry = {
          id: crypto.randomUUID(),
          created: Date.now(),
          title: label,
          hash,
          kind,
          count,
          excerpt: body.slice(0, 240),
        };
        draft = { entry, data: paste ? body : file! };
      }
      signal.throwIfAborted();
      try {
        await add({ ...draft.entry, temporary: !!temporary || unavailable }, draft.data, signal);
        void saveTourCheckpoint(nextTourCheckpoint(checkpoint, 'imported'));
        read(draft.entry.id);
      } catch (err) {
        signal.throwIfAborted();
        if (err instanceof DOMException && err.name === 'ConstraintError') {
          await refresh();
          setError('This document was just added. Try again to open it.');
          return;
        }
        fallback(draft);
        setError(
          'Not enough storage or access denied. You can read temporarily until you close or refresh this tab.',
        );
      }
    } catch (err) {
      if (!signal.aborted)
        setError(err instanceof Error ? err.message : 'Unable to open this document.');
    } finally {
      if (job.current === controller) setBusy(false);
    }
  }
  return (
    <>
      <Button data-guide="add" ref={trigger} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Plus />
        {pageCopy('library.addDocument', locale)}
      </Button>
      {drag && (
        <div className="drop-notice" role="status">
          <FileUp />
          {pageCopy('add.dropNotice', locale)}
        </div>
      )}
      <Modal
        open={open}
        title={discard ? pageCopy('add.discardTitle', locale) : pageCopy('library.addDocument', locale)}
        close={close}
        returnTo={trigger}
        variant={discard ? 'confirm' : 'add-modal'}
      >
        {discard ? (
          <>
            <p>{pageCopy('add.discardBody', locale)}</p>
            <div className="actions">
              <Button variant="outline" onClick={close}>
                {pageCopy('add.keepEditing', locale)}
              </Button>
              <Button variant="danger" onClick={reset}>
                {pageCopy('add.discard', locale)}
              </Button>
            </div>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void start();
            }}
          >
            <div className="segments">
              {[pageCopy('add.openFile', locale), pageCopy('add.pasteText', locale)].map((label, i) => (
                <button
                  type="button"
                  disabled={busy}
                  key={i}
                  aria-pressed={paste === !!i}
                  onClick={() => {
                    setPaste(!!i);
                    clear();
                  }}
                >
                  {i ? <TextCursorInput /> : <FolderOpen />}
                  {label}
                </button>
              ))}
            </div>
            <Field
              disabled={busy}
              label={pageCopy('common.title', locale)}
              optional
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                clear();
              }}
              placeholder={
                !paste && file
                  ? file.name.replace(/\.[^.]+$/, '')
                  : pageCopy('add.titlePlaceholder', locale)
              }
            />
            {paste ? (
              <label className="field">
                {pageCopy('common.text', locale)}
                <textarea
                  disabled={busy}
                  className="input"
                  dir="auto"
                  value={text}
                  placeholder={pageCopy('add.textPlaceholder', locale)}
                  onChange={(e) => {
                    setText(e.target.value);
                    clear();
                  }}
                  onKeyDown={(e) => {
                    if (
                      (e.ctrlKey || e.metaKey) &&
                      e.key === 'Enter' &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      void start();
                    }
                  }}
                />
              </label>
            ) : (
              <>
                <input
                  type="file"
                  hidden
                  ref={input}
                  accept=".pdf,.txt"
                  onChange={(e) => {
                    if (e.target.files?.[0]) choose(e.target.files[0]);
                    e.target.value = '';
                  }}
                />
                <button
                  className="drop-area"
                  disabled={busy}
                  type="button"
                  onClick={() => input.current?.click()}
                >
                  <FileUp />
                  <strong>{file?.name || pageCopy('add.chooseFilePrompt', locale)}</strong>
                  <span>
                    {file ? pageCopy('add.chooseAnother', locale) : pageCopy('add.fileHint', locale)}
                  </span>
                </button>
              </>
            )}
            {duplicate && (
              <p role="status">{pageCopy('add.duplicate', locale, { title: duplicate.title })}</p>
            )}
            {error && <p role="alert">{error}</p>}
            {unavailable ? (
              <p role="alert">{pageCopy('add.storageUnavailTemp', locale)}</p>
            ) : (
              <SessionNote />
            )}
            <div className="actions">
              <Button variant="quiet" onClick={close}>
                {pageCopy('common.cancel', locale)}
              </Button>
              <Button type="submit" disabled={!canStart || busy}>
                {busy
                  ? pageCopy('add.opening', locale)
                  : duplicate
                    ? pageCopy('add.openExisting', locale)
                    : temporary || unavailable
                      ? pageCopy('add.readTemp', locale)
                      : pageCopy('add.startReading', locale)}
                <ArrowRight />
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
