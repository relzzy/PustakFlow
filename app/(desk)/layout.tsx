import { DeskFooter } from '@/components/desk-footer';
import { Masthead } from '@/components/masthead';

export default function Desk({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Masthead />
      <main tabIndex={-1} id="content" className="wrap desk">
        {children}
      </main>
      <DeskFooter />
    </>
  );
}
