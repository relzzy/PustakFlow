'use client';
import Link from 'next/link';
import { Activity, useRef, useState, useEffect } from 'react';
import {
  ArrowLeft,
  Maximize,
  Minimize,
  BookOpenText,
  Network,
  ListChecks,
  TextSelect,
  X,
  Sparkles,
  Undo2,
  BookmarkCheck,
  BookmarkMinus,
  MapPin,
} from 'lucide-react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { IconButton, Modal } from './ui';
import { ParagraphPicker, pickerSourceKey, type PickerDraft } from './paragraph-picker';
import { Study, type StudyTab } from './study';
import { ReaderTour } from './reader-tour';
import { useAccount, useTourCheckpoint } from '@/lib/auth';
import { getActiveTourCheckpoint, nextTourCheckpoint } from '@/lib/integration/adapters';
import { capture, passageFor, type StudySource, type Passage } from '@/lib/explanation';
import { Appearance } from './appearance';
import { useTouchSelection } from './use-touch-selection';
import { pageCopy, usePageLocale } from '@/lib/interface-copy/page-copy';

type RibbonProps = { marked: boolean; mark: () => void; remove: () => void; jump: () => void };
export function Ribbon({ marked, mark, remove, jump }: RibbonProps) {
  const locale = usePageLocale();
  const [open, setOpen] = useState(false);
  const { checkpoint, saveTourCheckpoint } = useTourCheckpoint();
  function markWithTour() {
    mark();
    void saveTourCheckpoint(nextTourCheckpoint(checkpoint, 'bookmarked'));
  }
  return (
    <Menu.Root
      modal={false}
      open={open}
      onOpenChange={(show) => {
        if (show && !marked) markWithTour();
        else setOpen(show);
      }}
    >
      <Menu.Trigger asChild>
        <IconButton
          data-tour-anchor="reader-bookmark"
          className={marked ? 'ribbon marked' : 'ribbon'}
          label={
            marked
              ? pageCopy('reader.bookmarkOptions', locale)
              : pageCopy('reader.markHere', locale)
          }
        >
          <span className="cloth" />
        </IconButton>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="popup options" align="end" sideOffset={8} collisionPadding={12}>
          <Menu.Item onSelect={jump}>
            <BookmarkCheck />
            {pageCopy('reader.jumpBookmark', locale)}
          </Menu.Item>
          <Menu.Item onSelect={markWithTour}>
            <MapPin />
            {pageCopy('reader.moveBookmark', locale)}
          </Menu.Item>
          <Menu.Item className="remove" onSelect={remove}>
            <BookmarkMinus />
            {pageCopy('reader.removeBookmark', locale)}
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function ReaderToolbar({
  title,
  focus,
  setFocus,
  ribbon,
  source,
  navigation,
}: {
  title: string;
  focus: boolean;
  setFocus: (value: boolean) => void;
  ribbon: React.ReactNode;
  source: StudySource;
  navigation?: React.ReactNode;
}) {
  const [panel, setPanel] = useState<{
    passage: Passage;
    tab: StudyTab;
    anchor: number;
    id: number;
  }>();
  const { scope: accountScope, preferences } = useAccount();
  const locale = usePageLocale();
  const { checkpoint, saveTourCheckpoint } = useTourCheckpoint();
  const [pickerDraft, setPickerDraft] = useState<PickerDraft>();
  const currentSourceKey = pickerSourceKey(source);
  const activePickerDraft =
    pickerDraft &&
    pickerDraft.sourceKey === currentSourceKey &&
    pickerDraft.scope === accountScope
      ? pickerDraft
      : undefined;
  const tour = getActiveTourCheckpoint(checkpoint);
  const emitTour = (event: Parameters<typeof nextTourCheckpoint>[1]) => {
    void saveTourCheckpoint(nextTourCheckpoint(checkpoint, event));
  };
  const session = useRef(0);
  const [picking, setPicking] = useState(false);
  const [showingSource, setShowingSource] = useState(false);
  const studying = panel && !showingSource;
  useTouchSelection(studying);
  const [selection, setSelection] = useState<Passage>();
  const dock = useRef<HTMLDivElement>(null);
  const frozen = useRef<Passage | undefined>(undefined);
  const studyButton = useRef<HTMLButtonElement>(null);
  const focusButton = useRef<HTMLButtonElement>(null);
  const exit = useRef<HTMLButtonElement>(null);
  const restore = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (studying) return;
    let frame = 0;
    function update() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!frozen.current) setSelection(capture(source));
      });
    }
    function release() {
      frozen.current = undefined;
      update();
    }
    document.addEventListener('selectionchange', update);
    document.addEventListener('pointercancel', release);
    document.addEventListener('pointerdown', release, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('selectionchange', update);
      document.removeEventListener('pointercancel', release);
      document.removeEventListener('pointerdown', release, true);
    };
  }, [source, studying]);

  useEffect(() => {
    const bar = dock.current;
    if (
      !selection ||
      !bar ||
      !window.matchMedia('(min-width: 44.01rem) and (pointer: fine)').matches
    )
      return;
    // Float above or below the range only when it will not cover the text.
    function position() {
      const native = window.getSelection();
      if (!bar || !native?.rangeCount || native.isCollapsed) return;
      const rect = native.getRangeAt(0).getBoundingClientRect();
      const top = document.querySelector('.reader-bar')?.getBoundingClientRect();
      const minY =
        (document.querySelector('.pdf-scroll')?.getBoundingClientRect().top ?? top?.bottom ?? 64) +
        8;
      const y = rect.top - bar.offsetHeight - 12;
      const next = y >= minY ? y : rect.bottom + 12;
      const half = bar.offsetWidth / 2 + 10;
      const center = Math.min(innerWidth - half, Math.max(half, rect.left + rect.width / 2));
      if (next >= minY && next + bar.offsetHeight < innerHeight - 12) {
        bar.style.setProperty('--dock-y', next + 'px');
        bar.style.setProperty('--dock-x', center + 'px');
      } else {
        bar.style.removeProperty('--dock-y');
        bar.style.removeProperty('--dock-x');
      }
    }
    position();
    window.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    return () => {
      window.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      bar.style.removeProperty('--dock-y');
      bar.style.removeProperty('--dock-x');
    };
  }, [selection]);

  function remember() {
    // Focus changes and touch menus may collapse the native range before click.
    frozen.current = capture(source) ?? selection;
  }
  function clear() {
    frozen.current = undefined;
    window.getSelection()?.removeAllRanges();
    setSelection(undefined);
    CSS.highlights?.delete('source');
  }
  function open(tab: StudyTab, choose = false) {
    const passage = frozen.current ?? capture(source) ?? selection ?? passageFor(source);
    restore.current = focus ? exit.current : studyButton.current;
    const anchor = passage.parts[0]?.start ?? source.anchor?.() ?? 0;
    setShowingSource(false);
    session.current++;
    setPanel({ passage, tab, anchor, id: session.current });
    setPicking(choose && !!(source.notes || source.version?.text.trim()));
    if (!choose && tour.status === 'active') {
      if (tour.step === 'select' && passage.parts.length > 0) emitTour('selected');
      else if (tour.step === 'preview' && tab === 'lesson') emitTour('previewed');
    }
    clear();
  }
  function close() {
    setPanel(undefined);
    setPicking(false);
    setShowingSource(false);
  }

  useEffect(() => {
    if (!focus || studying) return;
    exit.current?.focus({ preventScroll: true });
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setFocus(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focus, studying, setFocus]);

  const selectedLength = selection?.parts.reduce((sum, part) => sum + part.text.length, 0);
  const scope = selection
    ? pageCopy('reader.selectedText', locale)
    : source.page
      ? pageCopy('common.pageLabel', locale, { page: source.page })
      : pageCopy('reader.currentSection', locale);
  return (
    <>
      <header className="reader-bar" data-studying={studying || undefined}>
        <div className="reader-start">
          <Link href="/" className="back" aria-label={pageCopy('common.backToLibrary', locale)}>
            <ArrowLeft />
            <span>{pageCopy('common.library', locale)}</span>
          </Link>
          <span className="reader-title" dir="auto" title={title}>
            {title}
          </span>
        </div>
        <div className="reader-tools">
          {navigation}
          <Appearance reader />
          <IconButton
            label={pageCopy('reader.enterFocus', locale)}
            ref={focusButton}
            onClick={() => setFocus(true)}
          >
            <Maximize />
          </IconButton>
          {ribbon}
          <button
            className="study-trigger"
            ref={studyButton}
            onPointerDown={remember}
            onClick={() => open('lesson')}
          >
            <Sparkles /> {pageCopy('study.study', locale)}
          </button>
        </div>
      </header>
      {focus && (
        <IconButton
          className="exit-focus"
          label={pageCopy('reader.exitFocus', locale)}
          ref={exit}
          onClick={() => {
            setFocus(false);
            requestAnimationFrame(() => focusButton.current?.focus());
          }}
        >
          <Minimize />
        </IconButton>
      )}
      {!studying && (!focus || selection || showingSource) && (
        <div
          ref={dock}
          className={'reading-dock' + (selection ? ' has-selection' : '')}
          role="group"
          aria-label={pageCopy('reader.studyActions', locale)}
          onPointerDown={remember}
          onMouseDown={(e) => e.preventDefault()}
        >
          {showingSource && !selection ? (
            <button className="resume-study" onClick={() => setShowingSource(false)}>
              <Undo2 /> {pageCopy('reader.backToStudy', locale)}
            </button>
          ) : selection ? (
            <button
              className="clear-selection"
              onClick={clear}
              aria-label={pageCopy('reader.clearSelection', locale)}
            >
              <X />
              <span>
                {selectedLength
                  ? pageCopy('common.charsShort', locale, { count: selectedLength })
                  : pageCopy('reader.clear', locale)}
              </span>
            </button>
          ) : (
            <button data-guide="select" className="choose-text" onClick={() => open('lesson', true)}>
              <TextSelect />
              <span>
                {pageCopy('reader.select', locale)}
                <span className="dock-extra">{pageCopy('reader.selectExtra', locale)}</span>
              </span>
            </button>
          )}
          <button className="quick-diagram" onClick={() => open('lesson')}>
            <Network /> {pageCopy('study.diagram', locale)}
          </button>
          <button onClick={() => open('explain')}>
            <BookOpenText /> {pageCopy('study.explain', locale)}
          </button>
          <button onClick={() => open('quiz')}>
            <ListChecks /> {pageCopy('study.quiz', locale)}
          </button>
          <span className="sr-only" role="status">
            {scope}
          </span>
        </div>
      )}
      {/* Keep the selected diagram node, quiz and scroll position while viewing its citation. */}
      <Activity mode={showingSource ? 'hidden' : 'visible'}>
        <Modal
          title={picking ? pageCopy('reader.chooseParagraphs', locale) : pageCopy('study.study', locale)}
          open={!!panel}
          close={close}
          returnTo={restore}
          variant="drawer study-drawer"
        >
          {panel && tour.status === 'active' && (
            <div style={{ marginBottom: '0.75rem' }}>
              <ReaderTour
                checkpoint={tour}
                language={
                  preferences.language === 'kn' || preferences.language === 'hi'
                    ? preferences.language
                    : 'en'
                }
                inline
                onEvent={(event) => emitTour(event)}
              />
            </div>
          )}
          {panel &&
            (picking ? (
              <ParagraphPicker
                key={`${accountScope}:${currentSourceKey}`}
                source={source}
                scope={accountScope}
                anchor={panel.anchor}
                draft={activePickerDraft}
                onDraftChange={setPickerDraft}
                back={() => setPicking(false)}
                apply={(passage) => {
                  setPanel({ ...panel, passage, anchor: passage.parts[0].start });
                  emitTour('selected');
                  setPicking(false);
                }}
              />
            ) : (
              <Study
                key={panel.id}
                passage={panel.passage}
                initialTab={panel.tab}
                onPreviewOpened={() => emitTour('previewed')}
                onAnswered={() => emitTour('answered')}
                choose={
                  source.notes || source.version?.text.trim()
                    ? (tab) => {
                        setPanel({ ...panel, tab });
                        setPicking(true);
                      }
                    : undefined
                }
                jump={(ref) => {
                  emitTour('sourceShown');
                  setShowingSource(true);
                  requestAnimationFrame(() => source.jump(ref));
                }}
              />
            ))}
        </Modal>
      </Activity>
    </>
  );
}
