'use client';
import { useCallback, useEffect, useRef } from 'react';
import { useSession } from './session';
import { getScopeSignal } from './auth/scope';
import type { Position } from './repository';

export function usePosition(id: string) {
  const { update } = useSession();
  const pending = useRef<{ position: Position; scope: string } | null>(null);
  const timer = useRef<number>(undefined);

  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    const snapshot = pending.current;
    pending.current = null;
    if (snapshot && snapshot.scope === getScopeSignal()) {
      void update(id, { position: snapshot.position });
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
      pending.current = { position, scope: getScopeSignal() };
      window.clearTimeout(timer.current);
      if (now) flush();
      else timer.current = window.setTimeout(flush, 220);
    },
    [flush],
  );
}
