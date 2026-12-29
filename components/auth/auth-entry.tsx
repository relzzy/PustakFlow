'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { ArrowLeft, LogIn, LogOut } from 'lucide-react';
import { useAccount, safeNextPath } from '@/lib/auth';
import { Button } from '@/components/ui';
import { Heading, Paper } from '@/components/paper';
import styles from './auth.module.css';

const QUERY_ERRORS: Record<string, string> = {
  canceled: 'Google sign-in was canceled. You can continue reading as guest.',
  expired: 'Your session expired. Sign in again or continue reading as guest.',
  oauth: 'Google sign-in could not be completed. Please try again or continue as guest.',
  'missing-code': 'The sign-in callback was missing a verification code.',
  unconfigured: 'Accounts are not configured on this server yet. Guest reading stays available.',
};

export function AuthEntry({
  nextParam,
  errorParam,
}: {
  nextParam?: string;
  errorParam?: string;
}) {
  const {
    status,
    configured,
    storageBlocked,
    user,
    preferences,
    error,
    legacy,
    migrating,
    signInWithGoogle,
    signOut,
    migrateLegacy,
    dismissLegacy,
    clearError,
  } = useAccount();

  const [busy, setBusy] = useState(false);
  const [migrationMessage, setMigrationMessage] = useState('');
  const migrationAbortRef = useRef<AbortController | null>(null);

  const safeTarget = safeNextPath(nextParam, '/');
  const queryError = errorParam ? QUERY_ERRORS[errorParam] : undefined;
  const activeError = error?.message || queryError;

  async function handleGoogleSignIn() {
    clearError();
    setBusy(true);
    try {
      await signInWithGoogle(safeTarget);
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    try {
      await signOut();
      setMigrationMessage('');
    } finally {
      setBusy(false);
    }
  }

  async function handleMigrate() {
    setMigrationMessage('');
    const controller = new AbortController();
    migrationAbortRef.current = controller;
    const result = await migrateLegacy(controller.signal);
    if (result.canceled) {
      setMigrationMessage('Import canceled. Your original library was left untouched.');
    } else if (result.error) {
      setMigrationMessage(result.error);
    } else if (result.failed > 0) {
      setMigrationMessage(
        `Copied ${result.copied} item(s). ${result.failed} could not be copied — you can retry safely.`,
      );
    } else {
      setMigrationMessage(
        `Copied ${result.copied} item(s) (${result.skippedDuplicates} already present). Your earlier library remains intact.`,
      );
    }
  }

  function handleCancelMigration() {
    migrationAbortRef.current?.abort();
  }

  return (
    <main id="content" className={styles.page}>
      <Heading title="Account">
        <p className={styles.intro}>
          Sign in to sync your library, learning track, and study progress across sessions.
        </p>
      </Heading>

      <Paper className={styles.card}>
        {storageBlocked && (
          <p role="alert" className={`${styles.notice} ${styles.noticeWarning}`}>
            Browser storage is restricted in this tab. Reading works temporarily in memory, and
            changes may not persist after closing this window.
          </p>
        )}

        {activeError && (
          <p role="alert" className={`${styles.notice} ${styles.noticeWarning}`}>
            {activeError}
          </p>
        )}

        {status === 'pending' && (
          <p role="status" aria-live="polite" className={styles.intro}>
            Verifying session…
          </p>
        )}

        {status === 'signed-in' && user && (
          <>
            <div className={styles.statusRow}>
              <div>
                <p className={styles.statusLabel}>Signed in</p>
                <p className={styles.statusValue} dir="auto">
                  {preferences.displayName || user.emailHint || 'Reader account'}
                </p>
              </div>
              <Button variant="outline" disabled={busy} onClick={handleSignOut}>
                <LogOut aria-hidden="true" />
                Sign out
              </Button>
            </div>

            <p className={styles.privacyNote}>
              Your preferences and library stay synced with this account.
            </p>
          </>
        )}

        {status === 'guest' && (
          <>
            {!configured ? (
              <p className={styles.notice}>
                Sign-in isn’t available right now. You can continue as a guest.
              </p>
            ) : (
              <div className={styles.actions}>
                <Button disabled={busy} onClick={handleGoogleSignIn}>
                  <LogIn aria-hidden="true" />
                  Continue with Google
                </Button>
              </div>
            )}

            <div className={styles.actions}>
              <Link href={safeTarget} className="button outline">
                Continue as guest
              </Link>
            </div>
          </>
        )}

        {legacy.checked && legacy.exists && !legacy.dismissed && !legacy.migrated && status !== 'pending' && (
          <section className={styles.migrationCard} aria-labelledby="legacy-migration-heading">
            <h2 id="legacy-migration-heading" className={styles.migrationTitle}>
              Earlier saved books found
            </h2>
            <p className={styles.privacyNote}>
              Found {legacy.documentCount}{' '}
              {legacy.documentCount === 1 ? 'document' : 'documents'} saved earlier on this
              device. Copy {legacy.documentCount === 1 ? 'it' : 'them'} into{' '}
              {status === 'signed-in' ? 'this account' : 'your guest space'}?
            </p>
            <div className={styles.actions}>
              {migrating ? (
                <Button variant="outline" onClick={handleCancelMigration}>
                  Cancel import
                </Button>
              ) : (
                <>
                  <Button onClick={handleMigrate}>Copy to this space</Button>
                  <Button variant="quiet" onClick={dismissLegacy}>
                    Not now
                  </Button>
                </>
              )}
            </div>
          </section>
        )}

        {migrationMessage && (
          <p role="status" aria-live="polite" className={styles.notice}>
            {migrationMessage}
          </p>
        )}

        <nav className={styles.legalRow} aria-label="Legal">
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
          <Link href="/cookies">Cookie Policy</Link>
        </nav>
      </Paper>

      <Link href={safeTarget} className={styles.backLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to reading
      </Link>
    </main>
  );
}
