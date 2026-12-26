'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';

export type FocusableElementLike = {
  isConnected?: boolean;
  disabled?: boolean;
  focus: (options?: { preventScroll?: boolean }) => void;
};

/**
 * Safely captures the currently focused element in browser environments.
 */
export function captureActiveElement(): FocusableElementLike | null {
  if (typeof document === 'undefined') return null;
  const active = document.activeElement;
  if (!active || typeof (active as HTMLElement).focus !== 'function') return null;
  return active as HTMLElement;
}

/**
 * Restores focus to a captured element without throwing if it detached or became disabled.
 */
export function restoreFocusSafely(
  element: FocusableElementLike | null | undefined,
  fallback?: FocusableElementLike | null,
): boolean {
  const candidates = [element, fallback];
  for (const candidate of candidates) {
    if (!candidate) continue;
    if (candidate.isConnected === false) continue;
    if (candidate.disabled === true) continue;
    try {
      candidate.focus({ preventScroll: true });
      return true;
    } catch {
      // Try next fallback candidate.
    }
  }
  return false;
}

/**
 * Captures the trigger element when `active` flips to true and restores focus
 * safely when `active` flips back to false (or on unmount while active).
 */
export function useFocusReturn(
  active: boolean,
  fallbackRef?: { readonly current: FocusableElementLike | null },
): void {
  const openerRef = useRef<FocusableElementLike | null>(null);
  const wasActiveRef = useRef(false);

  useEffect(() => {
    if (active && !wasActiveRef.current) {
      openerRef.current = captureActiveElement();
      wasActiveRef.current = true;
      return;
    }
    if (!active && wasActiveRef.current) {
      wasActiveRef.current = false;
      const opener = openerRef.current;
      openerRef.current = null;
      restoreFocusSafely(opener, fallbackRef?.current);
    }
  }, [active, fallbackRef]);

  useEffect(() => {
    const fallbackEl = fallbackRef?.current ?? null;
    return () => {
      if (wasActiveRef.current) {
        wasActiveRef.current = false;
        const opener = openerRef.current;
        openerRef.current = null;
        restoreFocusSafely(opener, fallbackEl);
      }
    };
  }, [fallbackRef]);
}

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => {};
  }
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', callback);
    return () => mq.removeEventListener('change', callback);
  }
  return () => {};
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * SSR-safe hook tracking `(prefers-reduced-motion: reduce)`.
 */
export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false,
  );
}
