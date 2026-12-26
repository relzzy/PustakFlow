export type ThemeName = 'paper' | 'night';

export type ContrastPairNote = {
  id: string;
  label: string;
  foregroundToken: string;
  foregroundHex: string;
  backgroundToken: string;
  backgroundHex: string;
  ratio: number;
  minimumRequired: number;
  meetsTarget: boolean;
};

/**
 * Exact Paper & Night color tokens copied from `app/globals.css` / `DESIGN.md`.
 */
export const THEME_TOKENS: Record<
  ThemeName,
  {
    canvas: string;
    sheet: string;
    recess: string;
    ink: string;
    muted: string;
    outline: string;
    primary: string;
    onPrimary: string;
    clay: string;
    selection: string;
  }
> = {
  paper: {
    canvas: '#f5f1e8',
    sheet: '#fffdf7',
    recess: '#ebe6da',
    ink: '#292720',
    muted: '#686256',
    outline: '#8a8273',
    primary: '#255645',
    onPrimary: '#fffdf7',
    clay: '#a64d32',
    selection: '#f4dca3',
  },
  night: {
    canvas: '#1e1d19',
    sheet: '#272620',
    recess: '#333129',
    ink: '#f0eadb',
    muted: '#c0b9a9',
    outline: '#958f7f',
    primary: '#a9ccb7',
    onPrimary: '#172b20',
    clay: '#e69b7e',
    selection: '#64502b',
  },
};

export function parseHexColor(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    throw new Error(`Expected 6-digit hex color, received "${hex}"`);
  }
  const r = parseInt(cleaned.slice(0, 2), 16);
  const g = parseInt(cleaned.slice(2, 4), 16);
  const b = parseInt(cleaned.slice(4, 6), 16);
  return [r, g, b];
}

function channelLuminance(byte: number): number {
  const s = byte / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexColor(hex);
  return (
    0.2126 * channelLuminance(r) +
    0.7152 * channelLuminance(g) +
    0.0722 * channelLuminance(b)
  );
}

/**
 * WCAG 2.1 contrast ratio rounded to 2 decimal places.
 */
export function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(foregroundHex);
  const l2 = relativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

function buildThemeNotes(theme: ThemeName): ContrastPairNote[] {
  const t = THEME_TOKENS[theme];
  const pairs: Array<{
    id: string;
    label: string;
    foregroundToken: string;
    foregroundHex: string;
    backgroundToken: string;
    backgroundHex: string;
    minimumRequired: number;
  }> = [
    {
      id: `${theme}-ink-sheet`,
      label: 'Body ink on sheet',
      foregroundToken: '--ink',
      foregroundHex: t.ink,
      backgroundToken: '--sheet',
      backgroundHex: t.sheet,
      minimumRequired: 12.6,
    },
    {
      id: `${theme}-ink-canvas`,
      label: 'Body ink on canvas',
      foregroundToken: '--ink',
      foregroundHex: t.ink,
      backgroundToken: '--canvas',
      backgroundHex: t.canvas,
      minimumRequired: 12.6,
    },
    {
      id: `${theme}-muted-sheet`,
      label: 'Secondary ink on sheet',
      foregroundToken: '--muted',
      foregroundHex: t.muted,
      backgroundToken: '--sheet',
      backgroundHex: t.sheet,
      minimumRequired: 5.3,
    },
    {
      id: `${theme}-muted-canvas`,
      label: 'Secondary ink on canvas',
      foregroundToken: '--muted',
      foregroundHex: t.muted,
      backgroundToken: '--canvas',
      backgroundHex: t.canvas,
      minimumRequired: 5.3,
    },
    {
      id: `${theme}-on-primary`,
      label: 'Button text on primary action',
      foregroundToken: '--on-primary',
      foregroundHex: t.onPrimary,
      backgroundToken: '--primary',
      backgroundHex: t.primary,
      minimumRequired: 4.5,
    },
    {
      id: `${theme}-outline-sheet`,
      label: 'Input outline on sheet',
      foregroundToken: '--outline',
      foregroundHex: t.outline,
      backgroundToken: '--sheet',
      backgroundHex: t.sheet,
      minimumRequired: 3.0,
    },
    {
      id: `${theme}-clay-sheet`,
      label: 'Clay alert text on sheet',
      foregroundToken: '--clay',
      foregroundHex: t.clay,
      backgroundToken: '--sheet',
      backgroundHex: t.sheet,
      minimumRequired: 4.5,
    },
    {
      id: `${theme}-ink-selection`,
      label: 'Body ink on selection highlight',
      foregroundToken: '--ink',
      foregroundHex: t.ink,
      backgroundToken: '--selection',
      backgroundHex: t.selection,
      minimumRequired: 4.5,
    },
  ];

  return pairs.map((pair) => {
    const ratio = contrastRatio(pair.foregroundHex, pair.backgroundHex);
    return {
      ...pair,
      ratio,
      meetsTarget: ratio >= pair.minimumRequired,
    };
  });
}

export const PAPER_NIGHT_CONTRAST_NOTES: Record<ThemeName, readonly ContrastPairNote[]> = {
  paper: buildThemeNotes('paper'),
  night: buildThemeNotes('night'),
};
