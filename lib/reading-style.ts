import type { Appearance } from './session';
export function readingStyle(settings: Appearance) {
  return {
    '--offset': settings.size * 0.125 + 'rem',
    '--leading': { Tight: 1.5, Regular: 1.75, Loose: 2 }[settings.spacing],
    '--measure': { Narrow: '52ch', Medium: '66ch', Wide: '80ch' }[settings.width],
    '--margin': { Narrow: '24px', Medium: '22px', Wide: '20px' }[settings.width],
    '--face': settings.font === 'Serif' ? 'var(--literary)' : 'var(--tools)',
  } as React.CSSProperties;
}
