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
import { IconButton } from './ui';
import { Appearance } from './appearance';

const sections = [
  { name: 'Today', href: '/today', guide: 'today', icon: Compass },
  { name: 'Library', href: '/', guide: 'library', icon: LibraryBig },
  { name: 'Study plan', href: '/study-plan', guide: 'plan', icon: CalendarDays },
  { name: 'Rooms', href: '/rooms', guide: 'rooms', icon: MessagesSquare },
  { name: 'Profile', href: '/profile', guide: 'profile', icon: UserRound },
];
function NavItem({ item, active }: { item: (typeof sections)[number]; active: boolean }) {
  return (
    <Link data-guide={item.guide} href={item.href} aria-current={active ? 'page' : undefined}>
      <item.icon />
      {item.name}
    </Link>
  );
}
export function Masthead() {
  const path = usePathname();
  const { settings, change } = useAppearance();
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
        <nav aria-label="Main">
          {sections.map((item) => (
            <NavItem key={item.href} item={item} active={path === item.href} />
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
            label={night ? 'Switch to Paper' : 'Switch to Night'}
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
