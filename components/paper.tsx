import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { SmallArt } from './artwork';

export function Paper({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <section className={'paper ' + className}>{children}</section>;
}
export function Heading({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="heading">
      <h1>
        <svg aria-hidden="true" viewBox="0 0 22 32" width="22" height="32">
          <path d="M0 4Q0 1 4 1H21V27L13 22 5 27V5H0Z" fill="currentColor" />
          <path d="M0 5Q0 1 3 1T6 5" fill="var(--ink)" opacity=".42" />
        </svg>
        {title}
      </h1>
      {children}
    </div>
  );
}
export function EmptyState({
  title,
  children,
  rooms = false,
}: {
  title: string;
  children: React.ReactNode;
  rooms?: boolean;
}) {
  return (
    <>
      <Heading title={title} />
      <Paper className="empty-state">
        <SmallArt rooms={rooms} />
        <p>{children}</p>
        <Link className="button outline" href="/">
          <ArrowLeft />
          Back to Library
        </Link>
      </Paper>
    </>
  );
}
