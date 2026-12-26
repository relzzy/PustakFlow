'use client';

import type { ReactNode } from 'react';
import { getCopy, type InterfaceLocale } from '@/lib/interface-copy';
import { PAPER_NIGHT_CONTRAST_NOTES, type ThemeName } from './contrast';
import styles from './accessibility.module.css';

export type SafeAreaEdge = 'top' | 'bottom' | 'left' | 'right';

export type SafeAreaInsetProps = {
  edges?: readonly SafeAreaEdge[];
  className?: string;
  children: ReactNode;
};

export function SafeAreaInset({
  edges = ['bottom'],
  className,
  children,
}: SafeAreaInsetProps) {
  const classes = [styles.reducedMotionSafe];
  if (edges.includes('top')) classes.push(styles.safeAreaTop);
  if (edges.includes('bottom')) classes.push(styles.safeAreaBottom);
  if (edges.includes('left')) classes.push(styles.safeAreaLeft);
  if (edges.includes('right')) classes.push(styles.safeAreaRight);
  if (className) classes.push(className);
  return <div className={classes.join(' ')}>{children}</div>;
}

export type SrOnlyProps = {
  as?: 'span' | 'p' | 'div';
  children: ReactNode;
};

export function SrOnly({ as = 'span', children }: SrOnlyProps) {
  const Tag = as;
  return <Tag className={styles.srOnly}>{children}</Tag>;
}

export type LiveRegionProps = {
  politeness?: 'polite' | 'assertive';
  atomic?: boolean;
  className?: string;
  children: ReactNode;
};

export function LiveRegion({
  politeness = 'polite',
  atomic = true,
  className,
  children,
}: LiveRegionProps) {
  return (
    <div
      role={politeness === 'assertive' ? 'alert' : 'status'}
      aria-live={politeness}
      aria-atomic={atomic}
      className={className ?? styles.srOnly}
    >
      {children}
    </div>
  );
}

export type MotionPreferenceNoteProps = {
  locale?: InterfaceLocale;
  className?: string;
};

export function MotionPreferenceNote({
  locale = 'en',
  className,
}: MotionPreferenceNoteProps) {
  return (
    <p className={className ?? styles.note} lang={locale} dir="auto">
      {getCopy('a11y.reducedMotionNote', locale)}
    </p>
  );
}

export type ContrastSummaryProps = {
  theme?: ThemeName;
  locale?: InterfaceLocale;
  className?: string;
};

export function ContrastSummary({
  theme = 'paper',
  locale = 'en',
  className,
}: ContrastSummaryProps) {
  const notes = PAPER_NIGHT_CONTRAST_NOTES[theme] ?? PAPER_NIGHT_CONTRAST_NOTES.paper;
  return (
    <section
      className={className ?? styles.contrastBox}
      aria-label={getCopy('a11y.contrastSummary', locale)}
      data-contrast-theme={theme}
    >
      <p className={styles.contrastTitle} lang={locale} dir="auto">
        {getCopy('a11y.contrastSummary', locale)}
      </p>
      <ul className={styles.contrastList}>
        {notes.map((note) => (
          <li key={note.id} className={styles.contrastRow}>
            <span>
              {note.label} ({note.foregroundToken} / {note.backgroundToken})
            </span>
            <span className={styles.ratioBadge}>{note.ratio.toFixed(2)}:1</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
