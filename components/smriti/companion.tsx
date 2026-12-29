'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { GUEST_SCOPE, useAccount } from '@/lib/auth';
import { extraCopy } from '@/lib/interface-copy/extra-copy';
import { useInterfaceLocale } from '@/lib/interface-copy/use-locale';
import { SmritiMascot } from './mascot';
import styles from './companion.module.css';

function OpeningSpaceMessage() {
  const { locale } = useInterfaceLocale();
  return (
    <p className={styles.empty} role="status">
      {extraCopy(locale, 'smriti.openingSpace')}
    </p>
  );
}

const Workspace = dynamic(() => import('./workspace'), {
  loading: () => <OpeningSpaceMessage />,
});

export function SmritiCompanion() {
  const path = usePathname();
  const { scope, status } = useAccount();
  if (status === 'pending' || path.startsWith('/auth')) return null;
  return <Launcher key={scope + path} path={path} />;
}

function Launcher({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  const { status, scope, user, configured, preferences } = useAccount();
  const { locale, t } = useInterfaceLocale();
  const askLabel = t('smriti.title');
  const signedIn = status === 'signed-in' && user && scope === 'user:' + user.id;
  const close = () => setOpen(false);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label={askLabel}
        data-guide="smriti"
        title={askLabel}
        className={styles.bubble}
        data-reader={path.startsWith('/read/')}
      >
        <SmritiMascot portrait />
        <span>{askLabel}</span>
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
              <SmritiMascot portrait />
            </span>
            <div>
              <Dialog.Title>
                <span tabIndex={-1} id="smriti-title">
                  {extraCopy(locale, 'smriti.name')}
                </span>
              </Dialog.Title>
              <Dialog.Description>{extraCopy(locale, 'smriti.companionSubtitle')}</Dialog.Description>
            </div>
            <Dialog.Close className={styles.close} aria-label={extraCopy(locale, 'smriti.close')}>
              <X size={21} />
            </Dialog.Close>
          </header>
          {signedIn ? (
            <Workspace
              scope={scope}
              member={{ account: user.id, preferences }}
              path={path}
              close={close}
            />
          ) : status === 'guest' && scope === GUEST_SCOPE ? (
            <Workspace scope={scope} path={path} close={close} canSignIn={configured} />
          ) : (
            <p role="status" className={styles.empty}>
              {extraCopy(locale, 'smriti.checkingLibrary')}
            </p>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
