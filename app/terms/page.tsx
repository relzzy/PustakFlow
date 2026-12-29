import type { Metadata } from 'next';
import Link from 'next/link';
import { LEGAL_EFFECTIVE_DATE, LegalLayout, type LegalSectionLink } from '@/components/legal-layout';

export const metadata: Metadata = {
  title: 'Terms of Service — PustakFlow',
  description:
    'Terms governing your use of PustakFlow, including document ownership, the AI processing license for uploaded PDFs and notes, Live Rooms rules, and service availability.',
};

const SECTIONS: ReadonlyArray<LegalSectionLink> = [
  { id: 'acceptance', label: 'Acceptance of terms' },
  { id: 'accounts', label: 'Accounts & eligibility' },
  { id: 'ownership', label: 'Your content & ownership' },
  { id: 'ai-license', label: 'Document Upload & AI License' },
  { id: 'ai-outputs', label: 'AI-generated study outputs' },
  { id: 'acceptable-use', label: 'Acceptable use' },
  { id: 'live-rooms', label: 'Live Rooms & moderation' },
  { id: 'availability', label: 'Availability & beta notice' },
  { id: 'liability', label: 'Limitation of liability' },
  { id: 'changes', label: 'Changes to these terms' },
  { id: 'contact', label: 'Contact' },
];

export default function TermsOfServicePage() {
  return (
    <LegalLayout
      active="terms"
      title="Terms of Service"
      subtitle="The rules for using PustakFlow, written clearly — including how you retain ownership of your documents and the permission that lets PustakFlow study them with AI seamlessly."
      effectiveDate={LEGAL_EFFECTIVE_DATE}
      sections={SECTIONS}
    >
      <section id="acceptance">
        <h2>Acceptance of terms</h2>
        <div className="legal-summary">
          <p className="legal-summary-title">In short</p>
          <ul>
            <li>You keep full ownership of every PDF and note you upload.</li>
            <li>Uploading lets PustakFlow and Sarvam AI process your document so study features work seamlessly.</li>
            <li>AI study outputs can make mistakes — verify key facts against your source text.</li>
            <li>Keep Live Rooms respectful, private, and free of personal contact details.</li>
          </ul>
        </div>
        <p>
          By accessing or using PustakFlow, you agree to be bound by these Terms of Service, along
          with our <Link href="/privacy">Privacy Policy</Link> and{' '}
          <Link href="/cookies">Cookie Policy</Link>. If you do not agree with these terms, please
          do not use the service.
        </p>
      </section>

      <section id="accounts">
        <h2>Accounts &amp; eligibility</h2>
        <p>
          You can read locally in guest mode or sign in with an account to keep documents in private
          cloud storage and sync preferences. If you create an account, you agree to:
        </p>
        <ul>
          <li>Provide accurate sign-in information and keep your credentials secure.</li>
          <li>
            Use the service responsibly for your own learning and under parent, guardian, or school
            supervision if required by applicable law for your age group.
          </li>
          <li>Accept responsibility for activity that occurs under your signed-in session.</li>
        </ul>
      </section>

      <section id="ownership">
        <h2>Your content &amp; ownership</h2>
        <p>
          <strong>You retain full ownership</strong> of the PDFs, notes, highlights, and study
          materials you upload or write in PustakFlow. Using PustakFlow does not transfer your
          intellectual property rights to us.
        </p>
        <p>
          By uploading content, you confirm that you have the legal right or permission to store and
          study it — for example, your own notes, open educational resources, public-domain works, or
          course materials licensed for your personal study.
        </p>
      </section>

      <section id="ai-license">
        <h2>Document Upload &amp; AI Processing License</h2>
        <div className="legal-callout">
          <p className="legal-callout-title">Seamless study authorization</p>
          <p>
            By uploading PDFs, text files, or notes to PustakFlow, you grant PustakFlow and its AI
            processing services (including Sarvam AI) a limited, non-exclusive license to store,
            read, index, extract text from (including OCR on scanned pages), summarize, diagram,
            explain, translate, convert to or from speech, and quiz you on the uploaded document —
            without requiring repeated per-action permission prompts.
          </p>
        </div>
        <p>This license is strictly scoped to delivering PustakFlow features to you:</p>
        <ul>
          <li>
            It covers only the document processing needed to power reading, search, Smriti study
            assistance, explanations, visual diagrams, exam-ready lessons, translations, audio
            teach-back, study plans, and quizzes.
          </li>
          <li>
            It does not allow PustakFlow to sell your uploaded documents or publish your private
            Library files publicly or to Live Rooms.
          </li>
          <li>
            You can end future processing of any document at any time by deleting it from your
            Library or deleting your account. See our <Link href="/privacy#retention-deletion">Privacy Policy</Link>{' '}
            for retention details.
          </li>
        </ul>
      </section>

      <section id="ai-outputs">
        <h2>AI-generated study outputs</h2>
        <p>
          Explanations, summaries, diagrams, translations, spoken feedback, and quizzes are
          generated automatically using AI models. Automated outputs can be incomplete, outdated, or
          inaccurate — especially on complex formulas, scanned handwriting, or dense academic text.
        </p>
        <p>
          Always verify important concepts, equations, dates, and definitions against your original
          textbook or instructor materials. PustakFlow is a study aid, not a substitute for official
          academic, legal, medical, or professional advice.
        </p>
      </section>

      <section id="acceptable-use">
        <h2>Acceptable use</h2>
        <p>When using PustakFlow, you agree not to:</p>
        <ul>
          <li>
            Upload illegal, abusive, defamatory, malicious, or infringing material, or files
            containing viruses or executable payloads.
          </li>
          <li>
            Attempt to bypass authentication, access another user&apos;s cloud storage or account,
            probe private endpoints, or disrupt the platform.
          </li>
          <li>
            Abuse rate limits, automate bulk scraping or AI generation, or resell access to
            PustakFlow&apos;s AI endpoints.
          </li>
          <li>
            Upload highly sensitive personal information (such as passwords, bank details, or
            government ID scans) that is unrelated to studying.
          </li>
        </ul>
      </section>

      <section id="live-rooms">
        <h2>Live Rooms &amp; moderation</h2>
        <p>
          Live Rooms are shared study spaces designed for constructive peer learning. By joining a
          room, you agree to:
        </p>
        <ul>
          <li>Keep discussions respectful, safe, and focused on learning.</li>
          <li>
            Avoid harassment, hate speech, spam, self-promotion, exam-cheating requests, or
            unauthorized sharing of copyrighted textbooks.
          </li>
          <li>
            Protect privacy by never posting personal phone numbers, home addresses, private email
            addresses, or other people&apos;s identifying information.
          </li>
        </ul>
        <p>
          Room hosts and moderators may remove messages or attachments, apply slow mode, restrict
          posting, or remove participants who violate these rules.
        </p>
      </section>

      <section id="availability">
        <h2>Service availability &amp; hackathon notice</h2>
        <p>
          PustakFlow is provided on an <strong>&ldquo;as is&rdquo; and &ldquo;as available&rdquo;</strong>{' '}
          basis, including as an active hackathon and ongoing development project.
        </p>
        <p>
          Features, storage limits, AI provider availability, and usage quotas may change, pause, or
          be discontinued at any time without prior notice. Because cloud and browser-local storage
          can be affected by outages or browser clearing, please keep your own backup copies of
          important PDFs and notes.
        </p>
      </section>

      <section id="liability">
        <h2>Limitation of liability</h2>
        <p>
          To the maximum extent permitted by applicable law, PustakFlow and its contributors provide
          no warranties of merchantability, fitness for a particular purpose, or uninterrupted
          accuracy, and will not be liable for any indirect, incidental, special, consequential, or
          punitive damages, loss of data, exam outcomes, or service interruptions arising from your
          use of the app.
        </p>
      </section>

      <section id="changes">
        <h2>Changes to these terms</h2>
        <p>
          We may revise these Terms of Service from time to time. When we do, we will update the
          effective date at the top of this page. Continuing to use PustakFlow after revised terms
          are posted means you accept the updated terms.
        </p>
      </section>

      <section id="contact">
        <h2>Contact</h2>
        <div className="legal-contact">
          <p>
            <strong>Terms &amp; legal contact:</strong> <code>legal@pustakflow.example</code>
          </p>
          <p>
            This is a placeholder contact address for the hackathon submission. Before launching
            publicly, the deployment operator should replace it with a monitored email address.
          </p>
        </div>
      </section>
    </LegalLayout>
  );
}
