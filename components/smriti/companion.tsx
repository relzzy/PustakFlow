'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { ArrowUpRight, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { useState } from 'react';
import { useAccount } from '@/lib/auth';
import styles from './companion.module.css';

const Workspace = dynamic(() => import('./workspace'), {
  loading: () => (
    <p className={styles.empty} role="status">
      Opening your study space…
    </p>
  ),
});

function Mark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className={styles.mark}>
      <path d="M4 14q9 0 14 6v15q-6-6-14-6zm32 0q-9 0-14 6v15q6-6 14-6z" fill="currentColor" />
      <path d="M20 1q.9 7.7 8.5 8.5Q21 10 20 18q-1-8-8.5-8.5Q19 9 20 1" fill="var(--sun)" />
    </svg>
  );
}

export function SmritiCompanion() {
  const path = usePathname();
  const { scope, status } = useAccount();
  if (status === 'pending' || path.startsWith('/auth')) return null;
  return <Launcher key={scope + path} path={path} />;
}

function Launcher({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  const { status, scope, user, configured, preferences } = useAccount();
  const signedIn = status === 'signed-in' && user && scope === 'user:' + user.id;
  const close = () => setOpen(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label="Ask Smriti"
        title="Ask Smriti"
        className={styles.bubble}
        data-reader={path.startsWith('/read/')}
      >
        <Mark />
        <span>Ask Smriti</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.veil} />
        <Dialog.Content
          className={styles.panel}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            document.getElementById('smriti-title')?.focus();
          }}
        >
          <header className={styles.head}>
            <span className={styles.seal}>
              <Mark />
            </span>
            <div>
              <Dialog.Title>
                <span tabIndex={-1} id="smriti-title">
                  Smriti
                </span>
              </Dialog.Title>
              <Dialog.Description>Your study companion</Dialog.Description>
            </div>
            <Dialog.Close className={styles.close} aria-label="Close Smriti">
              <X size={21} />
            </Dialog.Close>
          </header>
          {signedIn ? (
            <Workspace
              scope={scope}
              account={user.id}
              preferences={preferences}
              path={path}
              close={close}
            />
          ) : (
            <div className={styles.guest}>
              <h3>Where would you like to start?</h3>
              <p>
                Sign in to ask about your books, check a source or see what’s next in your study
                plan.
              </p>
              {configured ? (
                <Link
                  className={styles.primary}
                  href={'/auth?next=' + encodeURIComponent(path)}
                  onClick={close}
                >
                  Sign in to use Smriti <ArrowUpRight size={18} />
                </Link>
              ) : (
                <p role="status">Sign-in is unavailable on this installation.</p>
              )}
              <small>Guest reading stays separate from your account.</small>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
