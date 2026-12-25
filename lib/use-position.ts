'use client';
import { useCallback, useEffect, useRef } from 'react';
import { useSession } from './session';
import type { Position } from './repository';

export function usePosition(id: string) {
  const { update } = useSession();
  const pending = useRef<Position | null>(null);
  const timer = useRef<number>(undefined);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    if (pending.current) {
      void update(id, { position: pending.current });
      pending.current = null;
    }
  }, [id, update]);
  useEffect(() => {
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', flush);
      flush();
    };
  }, [flush]);
  return useCallback(
    (position: Position, now = false) => {
      pending.current = position;
      window.clearTimeout(timer.current);
      if (now) flush();
      else timer.current = window.setTimeout(flush, 220);
    },
    [flush],
  );
}
