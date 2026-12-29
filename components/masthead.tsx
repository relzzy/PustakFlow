'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LibraryBig,
  CalendarDays,
  Compass,
  MessagesSquare,
  UserRound,
  Sun,
  Moon,
} from 'lucide-react';
import { useAppearance } from '@/lib/session';
import { useInterfaceLocale } from '@/lib/interface-copy/use-locale';
import { IconButton } from './ui';
import { Appearance } from './appearance';

const sections = [
  { key: 'nav.today', href: '/today', guide: 'today', icon: Compass },
  { key: 'nav.library', href: '/', guide: 'library', icon: LibraryBig },
  { key: 'nav.studyPlan', href: '/study-plan', guide: 'plan', icon: CalendarDays },
  { key: 'nav.rooms', href: '/rooms', guide: 'rooms', icon: MessagesSquare },
  { key: 'nav.profile', href: '/profile', guide: 'profile', icon: UserRound },
] as const;
function NavItem({
  item,
  label,
  active,
}: {
  item: (typeof sections)[number];
  label: string;
  active: boolean;
}) {
  return (
    <Link data-guide={item.guide} href={item.href} aria-current={active ? 'page' : undefined}>
      <item.icon />
      {label}
    </Link>
  );
}
export function Masthead() {
  const path = usePathname();
  const { settings, change } = useAppearance();
  const { t } = useInterfaceLocale();
  const night = settings.theme === 'night';
  const activeIndex = sections.findIndex((item) => path === item.href);
  return (
    <header className="masthead">
      <div className="wrap mast-inner">
        <Link href="/" className="wordmark">
          <svg aria-hidden="true" width="38" height="36" viewBox="0 0 38 36" fill="currentColor">
            <path d="M1 8q10 0 17 6v18Q10 27 1 27zM37 8q-10 0-17 6v18q8-5 17-5z" />
            <path d="M5 5V2q8 1 13 9Q12 6 5 5M33 5V2q-8 1-13 9 6-5 13-6" />
            <path
              fill="var(--clay)"
              d="M26 10l5-1.8v15L28.5 22 26 25z"
              stroke="var(--canvas)"
              strokeWidth="1.5"
            />
          </svg>
          PustakFlow
        </Link>
        <nav aria-label={t('nav.mainLabel')}>
          {sections.map((item) => (
            <NavItem key={item.href} item={item} label={t(item.key)} active={path === item.href} />
          ))}
          {activeIndex >= 0 && (
            <span
              className="underline"
              style={{
                width: `${100 / sections.length}%`,
                transform: `translateX(${activeIndex * 100}%)`,
              }}
            />
          )}
        </nav>
        <div className="mast-tools">
          <IconButton
            label={night ? t('nav.switchToPaper') : t('nav.switchToNight')}
            onClick={() => change({ theme: night ? 'paper' : 'night' })}
          >
            {night ? <Sun /> : <Moon />}
          </IconButton>
          <span />
          <Appearance />
        </div>
      </div>
    </header>
  );
}
