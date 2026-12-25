import '@fontsource-variable/source-serif-4/standard.css';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/noto-sans-kannada';
import '@fontsource-variable/noto-sans-devanagari';
import './globals.css';
import { SessionProvider } from '@/lib/session';

export const metadata = {
  title: 'PustakFlow',
  description: 'A quiet space to read your own text.',
};
export const viewport = { interactiveWidget: 'resizes-content' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(JSON.parse(localStorage.getItem('pustakflow.appearance'))?.theme==='night')document.documentElement.dataset.theme='night'}catch{}`,
          }}
        />
        <a href="#content" className="skip">
          Skip to content
        </a>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
