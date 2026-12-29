'use client';

import Link from 'next/link';
import { extraCopy } from '@/lib/interface-copy/extra-copy';
import { useInterfaceLocale } from '@/lib/interface-copy/use-locale';

export function DeskFooter() {
  const { locale } = useInterfaceLocale();

  return (
    <footer className="wrap desk-footer">
      <span className="desk-footer-brand">PustakFlow</span>
      <nav className="legal-links" aria-label={extraCopy(locale, 'legal.ariaLabel')}>
        <Link href="/privacy">{extraCopy(locale, 'legal.privacyPolicy')}</Link>
        <Link href="/terms">{extraCopy(locale, 'legal.termsOfService')}</Link>
        <Link href="/cookies">{extraCopy(locale, 'legal.cookiePolicy')}</Link>
      </nav>
    </footer>
  );
}
