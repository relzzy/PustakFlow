'use client';

import Link from 'next/link';
import { extraCopy, type ExtraCopyKey } from '@/lib/interface-copy/extra-copy';
import { useInterfaceLocale } from '@/lib/interface-copy/use-locale';
import '@/app/legal.css';

export type LegalPageSlug = 'privacy' | 'terms' | 'cookies';

const LEGAL_ITEMS: ReadonlyArray<{ slug: LegalPageSlug; href: string; key: ExtraCopyKey }> = [
  { slug: 'privacy', href: '/privacy', key: 'legal.privacyPolicy' },
  { slug: 'terms', href: '/terms', key: 'legal.termsOfService' },
  { slug: 'cookies', href: '/cookies', key: 'legal.cookiePolicy' },
];

export type LegalLinksProps = {
  current?: LegalPageSlug;
  className?: string;
};

export function LegalLinks({ current, className }: LegalLinksProps) {
  const { locale } = useInterfaceLocale();
  const classes = className ? `legal-links ${className}` : 'legal-links';
  return (
    <nav aria-label={extraCopy(locale, 'legal.ariaLabel')} className={classes}>
      {LEGAL_ITEMS.map((item, index) => (
        <span key={item.slug} className="legal-links-item">
          {index > 0 && (
            <span className="legal-links-sep" aria-hidden="true">
              ·
            </span>
          )}
          <Link href={item.href} aria-current={current === item.slug ? 'page' : undefined}>
            {extraCopy(locale, item.key)}
          </Link>
        </span>
      ))}
    </nav>
  );
}
