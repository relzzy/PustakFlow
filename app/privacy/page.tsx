import type { Metadata } from 'next';
import Link from 'next/link';
import { LEGAL_EFFECTIVE_DATE, LegalLayout, type LegalSectionLink } from '@/components/legal-layout';

export const metadata: Metadata = {
  title: 'Privacy Policy — PustakFlow',
  description:
    'How PustakFlow handles account information, uploaded PDFs and notes, AI processing with Sarvam AI, Live Rooms, browser storage, and your data rights.',
};

const SECTIONS: ReadonlyArray<LegalSectionLink> = [
  { id: 'overview', label: 'Overview' },
  { id: 'information-collected', label: 'Information we collect' },
  { id: 'document-storage', label: 'Cloud storage & local cache' },
  { id: 'ai-processing', label: 'AI processing (Sarvam AI)' },
  { id: 'live-rooms', label: 'Live Rooms' },
  { id: 'children-schools', label: 'Children & school accounts' },
  { id: 'dpdp-rights', label: 'DPDP Act 2023 & your rights' },
  { id: 'retention-deletion', label: 'Retention & deletion' },
  { id: 'security', label: 'Security' },
  { id: 'changes', label: 'Changes to this policy' },
  { id: 'contact', label: 'Contact' },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalLayout
      active="privacy"
      title="Privacy Policy"
      subtitle="A plain-English explanation of what PustakFlow stores, when content is processed by AI, how Live Rooms work, and how you can access, export, or delete your data."
      effectiveDate={LEGAL_EFFECTIVE_DATE}
      sections={SECTIONS}
    >
      <section id="overview">
        <h2>Overview</h2>
        <div className="legal-summary">
          <p className="legal-summary-title">In short</p>
          <ul>
            <li>Signed-in PDFs are stored privately for your account, with a browser cache for offline reading.</li>
            <li>Guest readings stay on this device in your browser.</li>
            <li>Study features send the needed text, page images, or audio to Sarvam AI only to fulfill your request.</li>
            <li>No advertising networks, no data selling, and no cross-site tracking cookies.</li>
          </ul>
        </div>
        <p>
          PustakFlow is a reading and study application built to help you read PDFs and notes,
          understand difficult passages, generate study plans, and review what you learn. This
          Privacy Policy explains what information PustakFlow handles when you use the app as a
          guest or with a signed-in account.
        </p>
        <p>
          We keep our practices straightforward: we do not sell your personal information, we do not
          run advertising networks, and we do not place cross-site tracking cookies. For details on
          cookies and browser storage, see our <Link href="/cookies">Cookie Policy</Link>. For the
          terms covering document uploads and AI processing, see our{' '}
          <Link href="/terms">Terms of Service</Link>.
        </p>
      </section>

      <section id="information-collected">
        <h2>Information we collect</h2>
        <p>Depending on how you use PustakFlow, the app processes the following categories:</p>
        <ul>
          <li>
            <strong>Account information:</strong> When you sign in, our authentication provider
            stores your sign-in email address and session identifier. You may also save an optional
            display name, preferred interface and explanation language, explanation depth, study
            goals, and learning track.
          </li>
          <li>
            <strong>Uploaded documents and study notes:</strong> PDFs, plain-text readings, pasted
            notes, highlights, reading positions, study plans, generated lessons, quizzes, review
            cards, and Smriti study memory notes.
          </li>
          <li>
            <strong>Live Rooms messages and attachments:</strong> If you join a study room, we
            process the pseudonymous display name or alias you use in that room, messages you post,
            and any optional attachments you share.
          </li>
          <li>
            <strong>Essential technical data:</strong> Standard HTTP request metadata needed to
            deliver pages, verify same-origin requests, enforce usage limits, keep sessions secure,
            and prevent abuse.
          </li>
        </ul>
      </section>

      <section id="document-storage">
        <h2>Cloud storage &amp; local cache</h2>
        <p>
          Where your uploaded PDFs and notes live depends on whether you are signed in or reading as
          a guest:
        </p>
        <ul>
          <li>
            <strong>Signed-in accounts:</strong> Uploaded PDFs and text documents are stored in
            private, owner-scoped cloud storage tied exclusively to your account (protected by
            per-user access controls so other users cannot list, read, or delete your files). To
            keep opening fast and allow offline reading, a local cache is also kept in your
            browser.
          </li>
          <li>
            <strong>Guest mode (signed out):</strong> Your readings, notes, highlights, and study
            plans stay in your browser&apos;s local storage and IndexedDB on that device. They are
            not synced to a cloud account.
          </li>
          <li>
            <strong>Temporary reading:</strong> When temporary reading is turned on, new reading
            activity is not added to Smriti memory.
          </li>
        </ul>
      </section>

      <section id="ai-processing">
        <h2>AI processing (Sarvam AI)</h2>
        <p>
          PustakFlow uses <strong>Sarvam AI</strong> to power study features such as optical
          character recognition (OCR) and text extraction for scanned pages, simplified
          explanations, visual diagrams and concept maps, exam-ready summaries, translations,
          quizzes, spoken teach-back feedback, and the Smriti study assistant.
        </p>
        <div className="legal-callout">
          <p className="legal-callout-title">What is sent for AI processing</p>
          <p>
            When you use these features, PustakFlow sends the relevant document text, selected page
            images, voice clip, or question needed to complete your request to Sarvam AI. Guest
            assistant requests omit account identifiers and sign-in cookies.
          </p>
        </div>
        <p>
          By uploading a document and using study features, you authorize this processing as
          described in our <Link href="/terms#ai-license">Terms of Service</Link>. We do not send
          your documents to advertisers. Please note that content processed by Sarvam AI —
          including any temporary retention windows for OCR and document extraction — is also
          handled under Sarvam AI&apos;s own terms, security practices, and retention policies.
        </p>
      </section>

      <section id="live-rooms">
        <h2>Live Rooms</h2>
        <p>
          Live Rooms are optional study spaces where learners discuss topics together using a
          pseudonymous name or room alias rather than their private email address.
        </p>
        <ul>
          <li>
            Messages and attachments shared in a room are visible to other members of that room and
            may be reviewed or removed under room moderation rules.
          </li>
          <li>
            Please do not share private emails, phone numbers, home addresses, passwords, or
            government ID numbers in Live Rooms.
          </li>
          <li>
            Private documents stored in your Library are never shared with a room automatically.
          </li>
        </ul>
      </section>

      <section id="children-schools">
        <h2>Children &amp; school accounts</h2>
        <p>
          PustakFlow is designed with separation between general accounts and any optional school
          pilot cohorts. School pilot features are disabled by default and are only enabled when
          explicitly configured by an operator. School cohort accounts are never pooled into general
          adult study rooms, and cloud personalization defaults to off for minor and school-pilot
          accounts.
        </p>
        <p>
          General community rooms use pseudonymous names and are not intended to expose personal
          contact details. If a student or younger learner uses PustakFlow, we encourage parent,
          guardian, or educator guidance. If you believe a child has submitted personal information
          without appropriate authorization, contact us using the placeholder contact details below
          so it can be reviewed and removed.
        </p>
      </section>

      <section id="dpdp-rights">
        <h2>DPDP Act 2023 &amp; your rights</h2>
        <p>
          This policy is written with awareness of India&apos;s Digital Personal Data Protection Act,
          2023 (DPDP Act), applicable provisions of India&apos;s Information Technology Rules, and
          common privacy principles. Depending on applicable law, you can exercise the following
          rights:
        </p>
        <ul>
          <li>
            <strong>Access &amp; portability:</strong> View your account details, preferences, and
            saved memory items in your Profile, and export your local reading data from your device.
          </li>
          <li>
            <strong>Correction:</strong> Update your display name, language preferences, explanation
            depth, study goals, learning track, and Smriti memory items at any time.
          </li>
          <li>
            <strong>Withdraw optional choices:</strong> Turn off optional features such as progress
            sync or Smriti memory, or turn on temporary reading or Clear on sign-out in your Profile.
          </li>
          <li>
            <strong>Erasure &amp; deletion:</strong> Remove individual documents from your Library,
            erase browser-local data from your device, or request deletion of your account.
          </li>
        </ul>
      </section>

      <section id="retention-deletion">
        <h2>Retention &amp; deletion</h2>
        <ul>
          <li>
            <strong>Cloud documents &amp; account data:</strong> Retained while your account remains
            active so your library and settings remain available across sessions. Deleting a
            document removes its cloud record and owner-scoped storage file. Deleting your account
            removes your account-scoped data stored by PustakFlow, subject to brief operational
            backups or legal obligations.
          </li>
          <li>
            <strong>Browser-local cache:</strong> Remains in your browser until you delete a
            document, erase local data from Profile, enable Clear on sign-out, or clear site data in
            your browser settings.
          </li>
          <li>
            <strong>Live Rooms messages:</strong> Retained as part of the room conversation until
            deleted or moderated.
          </li>
          <li>
            <strong>Third-party AI processing:</strong> Deleting content in PustakFlow removes it
            from PustakFlow&apos;s storage, but does not retroactively delete copies that may be
            retained by Sarvam AI under its own retention policies.
          </li>
        </ul>
      </section>

      <section id="security">
        <h2>Security</h2>
        <p>
          PustakFlow uses encrypted HTTPS connections in transit, authenticated session handling,
          owner-scoped row-level access controls on cloud documents, same-origin checks, and basic
          rate limiting on API routes. No online service can guarantee absolute security, so avoid
          uploading highly sensitive personal records such as identity documents, financial
          statements, or medical files.
        </p>
      </section>

      <section id="changes">
        <h2>Changes to this policy</h2>
        <p>
          We may update this Privacy Policy as PustakFlow evolves. When we make changes, we will
          update the effective date at the top of this page. Continued use of PustakFlow after an
          update means you acknowledge the revised policy.
        </p>
      </section>

      <section id="contact">
        <h2>Contact</h2>
        <div className="legal-contact">
          <p>
            <strong>Privacy &amp; grievance contact:</strong>{' '}
            <code>privacy@pustakflow.example</code>
          </p>
          <p>
            This is a placeholder contact address for the hackathon submission. Before launching
            publicly, the deployment operator should replace it with a monitored email address and
            applicable grievance officer details.
          </p>
        </div>
      </section>
    </LegalLayout>
  );
}
