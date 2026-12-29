import { SmritiTour } from '@/components/reader-tour/spotlight';
import { SmritiCompanion } from '@/components/smriti/companion';
import '@fontsource-variable/source-serif-4/standard.css';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/noto-sans-kannada';
import '@fontsource-variable/noto-sans-devanagari';
import './globals.css';
import { AccountProvider } from '@/lib/auth';
import { SessionProvider } from '@/lib/session';
import { DocumentLangSync, InterfaceLocaleProvider } from '@/lib/interface-copy/use-locale';

export const metadata = {
  title: 'PustakFlow',
  description: 'A quiet space to read your own text.',
};
export const viewport = { interactiveWidget: 'resizes-content' };

// Reads only the opaque active scope pointer and its scoped appearance preference before paint.
const THEME_INIT_SCRIPT = `try{var s=localStorage.getItem('pustakflow.active-scope');var k=s&&s.indexOf('user:')===0?'pustakflow.scope.u_'+s.slice(5)+'.appearance':'pustakflow.scope.guest.appearance';var a=JSON.parse(localStorage.getItem(k)||'null');if(a&&a.theme==='night')document.documentElement.dataset.theme='night'}catch{}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <a href="#content" className="skip">
          Skip to content
        </a>
        <AccountProvider>
          <SessionProvider>
            <InterfaceLocaleProvider>
              <DocumentLangSync />
              {children}
              <SmritiCompanion />
              <SmritiTour />
            </InterfaceLocaleProvider>
          </SessionProvider>
        </AccountProvider>
      </body>
    </html>
  );
}
