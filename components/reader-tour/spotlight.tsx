'use client';

import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePathname } from 'next/navigation';
import { useAccount, useTourCheckpoint } from '@/lib/auth';
import { useSession } from '@/lib/session';
import { extraCopy } from '@/lib/interface-copy/extra-copy';
import { normalizeLocale } from '@/lib/interface-copy';
import {
  availableStep,
  deskStep,
  deskSteps,
  dialogue,
  nextDeskCheckpoint,
  type DeskStep,
} from '@/lib/reader-tour/desk';
import { INITIAL_TOUR_CHECKPOINT } from '@/lib/reader-tour/steps';
import { SmritiMascot, type Mood } from '@/components/smriti/mascot';
import s from './spotlight.module.css';

type Step = DeskStep | 'select';
const mood: Record<Step, Mood> = {
  smriti: 'wave',
  today: 'curious',
  plan: 'read',
  profile: 'wink',
  rooms: 'happy',
  library: 'read',
  add: 'happy',
  select: 'curious',
};

export function SmritiTour() {
  const path = usePathname();
  const { scope, preferences, status } = useAccount();
  const { ready } = useSession();
  const [departing, setDeparting] = useState<string>();
  if (departing && departing !== scope + path) setDeparting(undefined);
  if (!ready || status === 'pending' || path.startsWith('/auth')) return null;
  const checkpoint = preferences.tutorial;
  const reader = path.startsWith('/read/');
  if (!reader && !['/', '/today', '/study-plan', '/profile', '/rooms'].includes(path)) return null;
  const step = reader
    ? checkpoint?.status === 'active' && checkpoint.step === 'select'
      ? 'select'
      : undefined
    : deskStep(checkpoint);
  if (!step) return null;
  const target = step === 'select' ? step : availableStep(step, path);
  return (
    <Guide
      key={scope + ':' + target}
      step={target}
      waiting={!!departing}
      onLeave={() => setDeparting(scope + path)}
    />
  );
}

// Keep both the actual target and the guide accessible. Never disable a whole nav or
// parent containing the target, and never undo an existing inert state on cleanup.
function restrictTo(guide: HTMLElement, target?: HTMLElement) {
  const locked: HTMLElement[] = [];
  function visit(root: HTMLElement) {
    for (const child of root.children) {
      if (!(child instanceof HTMLElement) || child.inert || child === guide || child === target)
        continue;
      if (child.contains(guide) || (target && child.contains(target))) visit(child);
      else if (!child.matches('style,script,link,meta,next-route-announcer')) {
        child.inert = true;
        locked.push(child);
      }
    }
  }
  visit(document.body);
  return () => {
    for (const node of locked) node.inert = false;
  };
}

function Guide({ step, waiting, onLeave }: { step: Step; waiting: boolean; onLeave: () => void }) {
  const { preferences } = useAccount();
  const { saveTourCheckpoint } = useTourCheckpoint();
  const [dismissed, setDismissed] = useState(false);
  const language = normalizeLocale(preferences.language);
  const smritiName = extraCopy(language, 'smriti.name');
  const copy = dialogue[language];
  const [title, line, action] = copy[step];
  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const advance = useEffectEvent(async () => {
    if (busy.current) return;
    if (step === 'select') {
      setDismissed(true);
      return;
    }
    if (step === 'add') setDismissed(true);
    busy.current = true;
    const result = await saveTourCheckpoint(nextDeskCheckpoint(step));
    if (!result.ok) setDismissed(true);
    busy.current = false;
  });
  function dismiss() {
    setDismissed(true);
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>('[data-guide="' + step + '"]')
        ?.focus({ preventScroll: true }),
    );
    void saveTourCheckpoint({ ...INITIAL_TOUR_CHECKPOINT, status: 'skipped' });
  }
  const leave = useEffectEvent(onLeave);
  const escape = useEffectEvent(dismiss);
  useLayoutEffect(() => {
    if (dismissed) return;
    const guide = root.current!,
      panel = card.current!,
      ring = frame.current!;
    const doc = document.documentElement;
    const originalOverflow = doc.style.overflow;
    doc.style.overflow = 'hidden';
    let target: HTMLElement | undefined;
    let release = () => {};
    let previousDescription: string | null = null;
    let raf = 0;
    const selector = '[data-guide="' + step + '"]';

    function position() {
      if (!target) return;
      const r = target.getBoundingClientRect();
      const w = doc.clientWidth,
        h = window.innerHeight;
      const center = r.left + r.width / 2;
      const above = r.top > h - r.bottom;
      const room = (above ? r.top : h - r.bottom) - 36;
      const width = Math.min(w - 28, 398);
      const left = Math.min(w - width - 14, Math.max(14, center - width / 2));
      guide.dataset.side = above ? 'above' : 'below';
      guide.dataset.compact = String(room < 328);
      panel.style.width = width + 'px';
      panel.style.left = left + 'px';
      panel.style.maxHeight = Math.max(95, room) + 'px';
      panel.style.setProperty('--arrow', Math.min(width - 29, Math.max(29, center - left)) + 'px');
      panel.style.top = above ? 'auto' : r.bottom + 22 + 'px';
      panel.style.bottom = above ? h - r.top + 22 + 'px' : 'auto';
      Object.assign(ring.style, {
        left: r.left - 4 + 'px',
        top: r.top - 4 + 'px',
        width: r.width + 8 + 'px',
        height: r.height + 8 + 'px',
      });
      guide.dataset.ready = 'true';
    }
    function restore() {
      if (!target) return;
      if (previousDescription === null) target.removeAttribute('aria-describedby');
      else target.setAttribute('aria-describedby', previousDescription);
      resize.unobserve(target);
    }
    function update() {
      const found = waiting
        ? undefined
        : Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
            (node) => node.getClientRects().length,
          );
      release();
      release = restrictTo(guide, found);
      if (found !== target) {
        restore();
        target = found;
        if (target) {
          previousDescription = target.getAttribute('aria-describedby');
          target.setAttribute('aria-describedby', 'smriti-instructions');
          const bounds = target.getBoundingClientRect();
          if (bounds.top < 10 || bounds.bottom > window.innerHeight - 10)
            target.scrollIntoView({ block: 'center', behavior: 'instant' });
          resize.observe(target);
          target.focus({ preventScroll: true });
        } else guide.dataset.ready = 'false';
      }
      position();
    }
    function schedule() {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    }
    function guardPointer(event: PointerEvent) {
      const node = event.target as Node;
      if (!guide.contains(node) && !target?.contains(node)) event.preventDefault();
    }
    function click(event: MouseEvent) {
      const node = event.target as Node;
      if (skip.current?.contains(node)) return;
      if (
        !target?.contains(node) ||
        busy.current ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      // On first visit the assistant launcher starts the tour. Other steps
      // activate the original Link or button, including the import dialog.
      if (step === 'smriti') {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      if (target instanceof HTMLAnchorElement && target.pathname !== location.pathname) leave();
      void advance();
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        escape();
      } else if (event.key === 'Tab') {
        event.preventDefault();
        const next = document.activeElement === target ? skip.current : (target ?? skip.current);
        next?.focus({ preventScroll: true });
      }
    }
    const resize = new ResizeObserver(schedule);
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { subtree: true, childList: true });
    resize.observe(doc);
    if (waiting) guide.dataset.ready = 'false';
    update();
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    document.addEventListener('pointerdown', guardPointer, true);
    document.addEventListener('click', click, true);
    document.addEventListener('keydown', key, true);
    return () => {
      observer.disconnect();
      resize.disconnect();
      cancelAnimationFrame(raf);
      document.removeEventListener('pointerdown', guardPointer, true);
      document.removeEventListener('click', click, true);
      document.removeEventListener('keydown', key, true);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      restore();
      release();
      doc.style.overflow = originalOverflow;
    };
  }, [step, dismissed, waiting]);
  if (dismissed) return null;
  const index = step === 'select' ? deskSteps.length : deskSteps.indexOf(step) + 1;
  return createPortal(
    <div ref={root} className={s.guide} data-smriti-step={step} lang={language}>
      <div className={s.frame} ref={frame} aria-hidden="true" />
      <aside className={s.card} ref={card} aria-label={smritiName}>
        <div className={s.speech}>
          <div className={s.rail}>
            {step === 'select' ? (
              <strong>{smritiName}</strong>
            ) : (
              <span>
                {index} / {deskSteps.length}
              </span>
            )}
            {step !== 'select' && (
              <div className={s.progress} aria-hidden="true">
                {deskSteps.map((key, i) => (
                  <i key={key} data-done={i < index} />
                ))}
              </div>
            )}
            <button ref={skip} type="button" onClick={dismiss}>
              {copy.skip}
            </button>
          </div>
          <div id="smriti-instructions" role="status" aria-live="polite" aria-atomic="true">
            <div className={s.row}>
              <div className={s.art}>
                <SmritiMascot mood={mood[step]} />
              </div>
              <div className={s.words}>
                <h2>{title}</h2>
                <p>{line}</p>
              </div>
            </div>
            <p className={s.action}>{action}</p>
          </div>
          <p className={s.wait}>{copy.wait}</p>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
