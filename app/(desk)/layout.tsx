import Link from 'next/link';
import { Masthead } from '@/components/masthead';

export default function Desk({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Masthead />
      <main tabIndex={-1} id="content" className="wrap desk">
        {children}
      </main>
      <footer className="wrap desk-footer">
        <span className="desk-footer-brand">PustakFlow</span>
        <nav className="legal-links" aria-label="Legal">
          <Link href="/privacy">Privacy Policy</Link>
          <Link href="/terms">Terms of Service</Link>
          <Link href="/cookies">Cookie Policy</Link>
        </nav>
      </footer>
    </>
  );
}
