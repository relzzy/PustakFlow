'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { ArrowLeft, LogIn, LogOut, ShieldCheck } from 'lucide-react';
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
        `Copied ${result.copied} item(s) (${result.skippedDuplicates} already present). Your original browser library remains intact.`,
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
          Keep your reading library private to this device. Sign in only if you want separate
          account spaces and saved preferences.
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
              <ShieldCheck size={15} aria-hidden="true" style={{ display: 'inline', verticalAlign: '-2px', marginRight: '0.35rem' }} />
              Only your private display name, language ({preferences.language}), optional learning
              paths ({preferences.paths.length}), and tutorial progress are stored with your
              account. Books, PDFs, notes, quizzes, and voice recordings stay inside this browser.
            </p>
          </>
        )}

        {status === 'guest' && (
          <>
            {!configured ? (
              <p className={styles.notice}>
                Google sign-in is not configured in this environment yet. Set{' '}
                <code>NEXT_PUBLIC_SUPABASE_URL</code> and{' '}
                <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to enable accounts. Guest reading
                works normally right now.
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
              Existing browser library found
            </h2>
            <p className={styles.privacyNote}>
              Found {legacy.documentCount}{' '}
              {legacy.documentCount === 1 ? 'document' : 'documents'} in the earlier shared{' '}
              <code>pustakflow</code> database. Nothing is claimed automatically. Copy it into{' '}
              {status === 'signed-in' ? 'this account space' : 'your guest space'}? The original
              database will remain untouched.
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

        <p className={styles.privacyNote}>
          Browser isolation separates accounts inside PustakFlow, but anyone with full access to
          this device and browser profile can still inspect local browser storage.
        </p>
      </Paper>

      <Link href={safeTarget} className={styles.backLink}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to reading
      </Link>
    </main>
  );
}
