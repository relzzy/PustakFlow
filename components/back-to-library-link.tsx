'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { pageCopy, usePageLocale } from '@/lib/interface-copy/page-copy';

export function BackToLibraryLink({ className = 'button outline' }: { className?: string }) {
  const locale = usePageLocale();
  return (
    <Link className={className} href="/">
      <ArrowLeft />
      {pageCopy('common.backToLibrary', locale)}
    </Link>
  );
}
