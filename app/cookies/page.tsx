import type { Metadata } from 'next';
import Link from 'next/link';
import { LEGAL_EFFECTIVE_DATE, LegalLayout, type LegalSectionLink } from '@/components/legal-layout';

export const metadata: Metadata = {
  title: 'Cookie & Local Storage Policy — PustakFlow',
  description:
    'Details on PustakFlow strictly necessary authentication cookies, browser localStorage and IndexedDB for offline reading and preferences, zero tracking cookies, and how to clear site data.',
};

const SECTIONS: ReadonlyArray<LegalSectionLink> = [
  { id: 'overview', label: 'Overview' },
  { id: 'no-tracking', label: 'No advertising or tracking cookies' },
  { id: 'auth-cookies', label: 'Strictly necessary cookies' },
  { id: 'browser-storage', label: 'IndexedDB & localStorage' },
  { id: 'temporary-mode', label: 'Guest & temporary reading' },
  { id: 'how-to-clear', label: 'How to clear cookies & storage' },
  { id: 'changes', label: 'Changes & contact' },
];

export default function CookiesPolicyPage() {
  return (
    <LegalLayout
      active="cookies"
      title="Cookie & Local Storage Policy"
      subtitle="A clear inventory of the session cookies, IndexedDB databases, and localStorage entries PustakFlow uses to keep you signed in, remember preferences, and support offline reading."
      effectiveDate={LEGAL_EFFECTIVE_DATE}
      sections={SECTIONS}
    >
      <section id="overview">
        <h2>Overview</h2>
        <div className="legal-summary">
          <p className="legal-summary-title">In short</p>
          <ul>
            <li>Cookies are used strictly for keeping you signed in safely.</li>
            <li>IndexedDB and localStorage keep your theme, study plans, and offline reading cache.</li>
            <li>Zero advertising cookies, ad pixels, or cross-site trackers.</li>
            <li>You can export and clear local data anytime from Profile or your browser settings.</li>
          </ul>
        </div>
        <p>
          Modern web apps store small pieces of information in your browser using cookies,{' '}
          <code>localStorage</code>, and <code>IndexedDB</code>. PustakFlow uses these strictly to
          run core features — keeping your signed-in session active, applying your chosen Paper or
          Night theme without flashing, saving your study plans, and keeping readings fast and
          available offline.
        </p>
        <p>
          This policy complements our <Link href="/privacy">Privacy Policy</Link> and{' '}
          <Link href="/terms">Terms of Service</Link>.
        </p>
      </section>

      <section id="no-tracking">
        <h2>No advertising or cross-site tracking cookies</h2>
        <div className="legal-callout">
          <p className="legal-callout-title">Zero advertising or tracking cookies</p>
          <p>
            PustakFlow sets <strong>zero advertising cookies</strong>,{' '}
            <strong>zero cross-site tracking cookies</strong>, zero third-party ad pixels, and zero
            behavioral analytics cookies. We do not track your browsing across other websites.
          </p>
        </div>
      </section>

      <section id="auth-cookies">
        <h2>Strictly necessary cookies</h2>
        <p>
          Cookies are used only for essential authentication and session security when you sign in.
          Because these cookies are strictly necessary to keep your account session active and
          enforce owner-scoped access to your private documents, disabling them prevents signing in.
        </p>
        <div className="legal-table-wrap">
          <table className="legal-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Purpose</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <code>sb-*-auth-token</code>
                </td>
                <td>
                  Managed by our authentication provider (Supabase Auth) to maintain your signed-in
                  session and verify identity on owner-scoped API routes. May be split into chunked
                  cookies for larger tokens.
                </td>
                <td>Session / refresh token lifetime</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="browser-storage">
        <h2>IndexedDB &amp; localStorage</h2>
        <p>
          Most study state and offline caches live in your browser&apos;s scoped storage rather than
          cookies. Storage keys are separated between guest mode and each signed-in account so
          different users on the same device stay isolated.
        </p>
        <div className="legal-table-wrap">
          <table className="legal-table">
            <thead>
              <tr>
                <th>Storage &amp; key</th>
                <th>Purpose</th>
                <th>Scope</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  IndexedDB <code>pustakflow.guest</code> / <code>pustakflow.acct.&lt;id&gt;</code>
                </td>
                <td>
                  Offline reading cache for uploaded PDFs, extracted text, notes, highlights, and
                  saved lessons so documents open quickly and work without a constant connection.
                </td>
                <td>Per guest or account</td>
              </tr>
              <tr>
                <td>
                  <code>pustakflow.active-scope</code>
                </td>
                <td>
                  Opaque pointer remembering whether guest or account-scoped preferences should be
                  applied before first paint.
                </td>
                <td>Browser profile</td>
              </tr>
              <tr>
                <td>
                  <code>pustakflow.scope.*.appearance</code>
                </td>
                <td>
                  Reading appearance settings such as Paper or Night theme, font family, and text
                  size.
                </td>
                <td>Per guest or account</td>
              </tr>
              <tr>
                <td>
                  <code>pustakflow.scope.*.prefs.v1</code>
                </td>
                <td>
                  Language preferences, explanation depth, study goals, temporary reading mode, and
                  Clear on sign-out choice.
                </td>
                <td>Per guest or account</td>
              </tr>
              <tr>
                <td>
                  <code>pustakflow.scope.*.study-plan.v1</code>
                </td>
                <td>Your active study schedule, target date, and completed blocks.</td>
                <td>Per guest or account</td>
              </tr>
              <tr>
                <td>
                  <code>pustakflow.recall.v1</code>
                </td>
                <td>Spaced-repetition review cards and scheduling history for Today reviews.</td>
                <td>Per guest or account</td>
              </tr>
              <tr>
                <td>
                  <code>pustakflow.scope.*.last-opened</code>
                </td>
                <td>Remembers the document you opened most recently to resume quickly.</td>
                <td>Per guest or account</td>
              </tr>
              <tr>
                <td>
                  <code>pustakflow.scope.*.memory-notes</code>
                </td>
                <td>Local Smriti study memory notes when saved in your browser.</td>
                <td>Per guest or account</td>
              </tr>
              <tr>
                <td>
                  <code>pustakflow.scope.*.room-reply-bookmarks</code>
                </td>
                <td>Bookmarks for helpful Live Room replies saved locally for quick reference.</td>
                <td>Per guest or account</td>
              </tr>
              <tr>
                <td>
                  <code>pustakflow.auth-event</code>
                </td>
                <td>
                  Short-lived cross-tab signal (paired with <code>BroadcastChannel</code>) so
                  signing out in one tab clears active views in other open tabs.
                </td>
                <td>Browser profile</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="temporary-mode">
        <h2>Guest &amp; temporary reading</h2>
        <p>
          In guest mode, PustakFlow does not set sign-in session cookies; your readings stay solely
          in your browser&apos;s IndexedDB and localStorage on this device. When you turn on
          temporary reading in Profile, new reading activity is kept out of Smriti memory. You can
          also enable <strong>Clear on sign-out</strong> so device-local reading data is removed
          automatically when you sign out.
        </p>
      </section>

      <section id="how-to-clear">
        <h2>How to clear cookies &amp; local storage</h2>
        <h3>Using PustakFlow controls</h3>
        <ul>
          <li>
            Open <strong>Profile</strong> to export your local reading data before clearing if you
            want to keep a backup copy.
          </li>
          <li>
            Use <strong>Erase local data</strong> (or turn on <strong>Clear on sign-out</strong>) to
            remove device-local caches, study plans, and stored readings from this browser.
          </li>
        </ul>

        <h3>Using your browser settings</h3>
        <ul>
          <li>
            <strong>Chrome / Edge:</strong> Open Settings → Privacy and security → Delete browsing
            data (or Site settings → View permissions and data stored across sites → search for
            PustakFlow and delete its stored cookies and site data).
          </li>
          <li>
            <strong>Firefox:</strong> Open Settings → Privacy &amp; Security → Cookies and Site Data
            → Manage Data, select PustakFlow, and click Remove Selected.
          </li>
          <li>
            <strong>Safari:</strong> Open Settings → Privacy → Manage Website Data, select
            PustakFlow, and click Remove.
          </li>
        </ul>
        <p>
          Clearing browser storage removes guest documents, preferences, and offline caches stored
          on that device. If you are signed in, documents already saved to your private cloud
          storage remain available when you sign back in until you delete them from your Library or
          delete your account.
        </p>
      </section>

      <section id="changes">
        <h2>Changes &amp; contact</h2>
        <p>
          We will update the effective date at the top of this page whenever this policy changes. If
          you have questions about cookies or local storage used by PustakFlow, reach out via the
          placeholder operator contact below:
        </p>
        <div className="legal-contact">
          <p>
            <strong>Privacy contact:</strong> <code>privacy@pustakflow.example</code>
          </p>
          <p>
            This is a placeholder contact address for the hackathon submission. Replace it with the
            deployment operator&apos;s monitored email address before public launch.
          </p>
        </div>
      </section>
    </LegalLayout>
  );
}
