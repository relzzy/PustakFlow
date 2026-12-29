import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import '@/app/legal.css';
import { LegalLinks, type LegalPageSlug } from './legal-links';

export type LegalSectionLink = {
  id: string;
  label: string;
};

export type LegalLayoutProps = {
  active: LegalPageSlug;
  title: string;
  subtitle: string;
  effectiveDate?: string;
  sections: ReadonlyArray<LegalSectionLink>;
  children: ReactNode;
};

const POLICY_NAV: ReadonlyArray<{ slug: LegalPageSlug; href: string; label: string }> = [
  { slug: 'privacy', href: '/privacy', label: 'Privacy' },
  { slug: 'terms', href: '/terms', label: 'Terms' },
  { slug: 'cookies', href: '/cookies', label: 'Cookies' },
];

export const LEGAL_EFFECTIVE_DATE = 'December 29, 2026';

export function LegalLayout({
  active,
  title,
  subtitle,
  effectiveDate = LEGAL_EFFECTIVE_DATE,
  sections,
  children,
}: LegalLayoutProps) {
  return (
    <div className="legal-shell">
      <header className="legal-header">
        <div className="legal-header-inner">
          <Link href="/" className="legal-back">
            <span className="legal-back-arrow" aria-hidden="true">
              ←
            </span>
            Back to PustakFlow
          </Link>
          <nav aria-label="Policy documents" className="legal-nav">
            {POLICY_NAV.map((item) => (
              <Link
                key={item.slug}
                href={item.href}
                aria-current={active === item.slug ? 'page' : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main id="content" tabIndex={-1} className="legal-main">
        <header className="legal-hero">
          <h1>{title}</h1>
          <p className="legal-subtitle">{subtitle}</p>
          <p className="legal-meta">
            Effective date: {effectiveDate}
          </p>
        </header>

        <div className="legal-body">
          {sections.length > 0 && (
            <nav aria-label="On this page" className="legal-toc">
              <p className="legal-toc-title">On this page</p>
              <ol>
                {sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`}>{section.label}</a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          <article className="legal-prose">
            <Fragment>{children}</Fragment>
          </article>
        </div>
      </main>

      <footer className="legal-footer">
        <div className="legal-footer-inner">
          <LegalLinks current={active} />
          <p className="legal-footer-note">PustakFlow — A quiet space to read your own text.</p>
        </div>
      </footer>
    </div>
  );
}
