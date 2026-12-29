import Link from 'next/link';
import '@/app/legal.css';

export type LegalPageSlug = 'privacy' | 'terms' | 'cookies';

const LEGAL_ITEMS: ReadonlyArray<{ slug: LegalPageSlug; href: string; label: string }> = [
  { slug: 'privacy', href: '/privacy', label: 'Privacy Policy' },
  { slug: 'terms', href: '/terms', label: 'Terms of Service' },
  { slug: 'cookies', href: '/cookies', label: 'Cookie Policy' },
];

export type LegalLinksProps = {
  current?: LegalPageSlug;
  className?: string;
};

export function LegalLinks({ current, className }: LegalLinksProps) {
  const classes = className ? `legal-links ${className}` : 'legal-links';
  return (
    <nav aria-label="Legal policies" className={classes}>
      {LEGAL_ITEMS.map((item, index) => (
        <span key={item.slug} className="legal-links-item">
          {index > 0 && (
            <span className="legal-links-sep" aria-hidden="true">
              ·
            </span>
          )}
          <Link href={item.href} aria-current={current === item.slug ? 'page' : undefined}>
            {item.label}
          </Link>
        </span>
      ))}
    </nav>
  );
}
