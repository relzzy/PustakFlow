import { BN_MESSAGES } from './locales/bn';
import { EN_MESSAGES } from './locales/en';
import { GU_MESSAGES } from './locales/gu';
import { HI_MESSAGES } from './locales/hi';
import { KN_MESSAGES } from './locales/kn';
import { ML_MESSAGES } from './locales/ml';
import { MR_MESSAGES } from './locales/mr';
import { OD_MESSAGES } from './locales/od';
import { PA_MESSAGES } from './locales/pa';
import { TA_MESSAGES } from './locales/ta';
import { TE_MESSAGES } from './locales/te';
import {
  DEFAULT_LOCALE,
  INTERFACE_LOCALES,
  type CopyLookupResult,
  type CopyParams,
  type CopyValue,
  type InterfaceLocale,
  type InterfaceScreenId,
  type LocaleCompletenessReport,
  type LocaleDictionary,
  type PluralCategory,
  type ScreenAuditItem,
} from './types';

export {
  DEFAULT_LOCALE,
  INTERFACE_LOCALES,
  INTERFACE_SCREENS,
  type CopyLookupResult,
  type CopyParams,
  type CopyValue,
  type InterfaceLocale,
  type InterfaceScreenId,
  type LocaleCompletenessReport,
  type LocaleDictionary,
  type PluralCategory,
  type PluralForms,
  type ScreenAuditItem,
} from './types';

export const INTERFACE_COPY: Record<InterfaceLocale, LocaleDictionary> = {
  en: EN_MESSAGES,
  hi: HI_MESSAGES,
  bn: BN_MESSAGES,
  ta: TA_MESSAGES,
  te: TE_MESSAGES,
  kn: KN_MESSAGES,
  ml: ML_MESSAGES,
  mr: MR_MESSAGES,
  gu: GU_MESSAGES,
  pa: PA_MESSAGES,
  od: OD_MESSAGES,
};

/**
 * Stable, locale-independent identifiers for navigation & analytics hooks.
 * Never derive DOM IDs or route keys from translated labels.
 */
export const SCREEN_NAV_IDS: Record<InterfaceScreenId, string> = {
  navigation: 'pf-nav',
  library: 'pf-nav-library',
  today: 'pf-nav-today',
  profile: 'pf-nav-profile',
  studyPlan: 'pf-nav-study-plan',
  reader: 'pf-screen-reader',
  smriti: 'pf-screen-smriti',
  rooms: 'pf-nav-rooms',
  accessibility: 'pf-screen-accessibility',
};

const SCREEN_KEY_PREFIX: Record<InterfaceScreenId, string> = {
  navigation: 'nav.',
  library: 'library.',
  today: 'today.',
  profile: 'profile.',
  studyPlan: 'studyPlan.',
  reader: 'reader.',
  smriti: 'smriti.',
  rooms: 'rooms.',
  accessibility: 'a11y.',
};

export type InterfaceCopyKey = keyof typeof EN_MESSAGES & string;

export function getNavItemId(screen: InterfaceScreenId): string {
  return SCREEN_NAV_IDS[screen];
}

export function normalizeLocale(input?: string | null): InterfaceLocale {
  if (!input || typeof input !== 'string') return DEFAULT_LOCALE;
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return DEFAULT_LOCALE;
  const base = trimmed.split(/[-_]/)[0];
  switch (base) {
    case 'en':
    case 'hi':
    case 'bn':
    case 'ta':
    case 'te':
    case 'kn':
    case 'ml':
    case 'mr':
    case 'gu':
    case 'pa':
    case 'od':
      return base;
    case 'or':
      return 'od';
    default:
      return DEFAULT_LOCALE;
  }
}

export function resolvePluralCategory(locale: InterfaceLocale, count: number): PluralCategory {
  if (!Number.isFinite(count)) return 'other';
  const normalized = Math.abs(count);
  if (normalized === 0) return 'zero';
  try {
    const rule = new Intl.PluralRules(locale).select(normalized);
    if (rule === 'zero' || rule === 'one') return rule;
    return 'other';
  } catch {
    return normalized === 1 ? 'one' : 'other';
  }
}

export function interpolateCopy(template: string, params?: CopyParams): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) => {
    if (!Object.prototype.hasOwnProperty.call(params, name)) return match;
    const value = params[name];
    return value === undefined || value === null ? match : String(value);
  });
}

function resolveCopyTemplate(
  value: CopyValue,
  locale: InterfaceLocale,
  count?: number,
): string {
  if (typeof value === 'string') return value;
  const resolvedCount = typeof count === 'number' && Number.isFinite(count) ? count : 0;
  const category = resolvePluralCategory(locale, resolvedCount);
  if (category === 'zero' && typeof value.zero === 'string' && value.zero.trim().length > 0) {
    return value.zero;
  }
  if (category === 'one' && typeof value.one === 'string' && value.one.trim().length > 0) {
    return value.one;
  }
  return value.other;
}

function isNonEmptyCopyValue(value: CopyValue | undefined): value is CopyValue {
  if (value === undefined) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value.one !== 'string' || value.one.trim().length === 0) return false;
  if (typeof value.other !== 'string' || value.other.trim().length === 0) return false;
  if (value.zero !== undefined && value.zero.trim().length === 0) return false;
  return true;
}

/**
 * Look up a localized copy string with safe fallback chain:
 * requested locale -> English (`en`) -> raw key string. Never throws.
 */
export function lookupCopy(
  key: string,
  locale?: string | null,
  params?: CopyParams & { count?: number },
): CopyLookupResult {
  const requestedLocale = typeof locale === 'string' ? locale : undefined;
  const resolvedLocale = normalizeLocale(locale);
  const dict = INTERFACE_COPY[resolvedLocale];
  const candidate =
    dict && Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined;

  if (isNonEmptyCopyValue(candidate)) {
    const raw = resolveCopyTemplate(candidate, resolvedLocale, params?.count);
    const matchesRequested =
      requestedLocale === undefined ||
      requestedLocale.trim().toLowerCase().split(/[-_]/)[0] === resolvedLocale;
    return {
      key,
      text: interpolateCopy(raw, params),
      locale: resolvedLocale,
      requestedLocale,
      fellBack: !matchesRequested,
    };
  }

  const fallback = Object.prototype.hasOwnProperty.call(EN_MESSAGES, key)
    ? EN_MESSAGES[key]
    : undefined;
  if (isNonEmptyCopyValue(fallback)) {
    const raw = resolveCopyTemplate(fallback, DEFAULT_LOCALE, params?.count);
    return {
      key,
      text: interpolateCopy(raw, params),
      locale: DEFAULT_LOCALE,
      requestedLocale,
      fellBack: true,
    };
  }

  return {
    key,
    text: key,
    locale: DEFAULT_LOCALE,
    requestedLocale,
    fellBack: true,
  };
}

export function getCopy(
  key: string,
  locale?: string | null,
  params?: CopyParams & { count?: number },
): string {
  return lookupCopy(key, locale, params).text;
}

export function getScreenCopy(
  screen: InterfaceScreenId,
  locale?: string | null,
): Record<string, CopyValue> {
  const resolved = normalizeLocale(locale);
  const prefix = SCREEN_KEY_PREFIX[screen];
  const result: Record<string, CopyValue> = {};
  const dict = INTERFACE_COPY[resolved];
  for (const key of Object.keys(EN_MESSAGES)) {
    if (!key.startsWith(prefix)) continue;
    const candidate = dict ? dict[key] : undefined;
    result[key] = isNonEmptyCopyValue(candidate) ? candidate : EN_MESSAGES[key];
  }
  return result;
}

/**
 * Grapheme-safe label truncation using Intl.Segmenter so Kannada and Hindi
 * combining marks, viramas, and emoji surrogate pairs are never split mid-glyph.
 */
export function truncateLabel(text: string, maxGraphemes: number): string {
  if (!text) return '';
  const limit = Math.max(0, Math.floor(maxGraphemes));
  if (limit === 0) return '';
  const normalized = text.normalize('NFC');
  let graphemes: string[];
  try {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    graphemes = Array.from(segmenter.segment(normalized), (s) => s.segment);
  } catch {
    graphemes = Array.from(normalized);
  }
  if (graphemes.length <= limit) return normalized;
  if (limit === 1) return '…';
  return `${graphemes.slice(0, limit - 1).join('').trimEnd()}…`;
}

export function getLocaleCompletenessReport(): LocaleCompletenessReport {
  const baseKeys = Object.keys(EN_MESSAGES);
  const baseSet = new Set(baseKeys);
  const byLocale = {} as LocaleCompletenessReport['byLocale'];

  for (const locale of INTERFACE_LOCALES) {
    const dict = INTERFACE_COPY[locale];
    if (!dict) {
      byLocale[locale] = {
        presentKeys: 0,
        missingKeys: [...baseKeys],
        extraKeys: [],
        emptyKeys: [],
        complete: false,
      };
      continue;
    }
    const keys = Object.keys(dict);
    const missingKeys: string[] = [];
    const emptyKeys: string[] = [];
    for (const key of baseKeys) {
      if (!Object.prototype.hasOwnProperty.call(dict, key)) {
        missingKeys.push(key);
      } else if (!isNonEmptyCopyValue(dict[key])) {
        emptyKeys.push(key);
      }
    }
    const extraKeys = keys.filter((key) => !baseSet.has(key));
    byLocale[locale] = {
      presentKeys: baseKeys.length - missingKeys.length,
      missingKeys,
      extraKeys,
      emptyKeys,
      complete: missingKeys.length === 0 && emptyKeys.length === 0 && extraKeys.length === 0,
    };
  }

  return {
    baseLocale: DEFAULT_LOCALE,
    totalKeys: baseKeys.length,
    byLocale,
  };
}

/**
 * Per-screen UI copy & accessibility inventory with path-specific owner handoffs
 * for files outside CHE-39's owned scope (do not edit those files from CHE-39).
 */
export const INTERFACE_COPY_AUDIT: readonly ScreenAuditItem[] = [
  {
    screen: 'navigation',
    hostPaths: ['components/masthead.tsx', 'components/appearance.tsx'],
    owner: 'Codex (host integration)',
    status: 'host_wiring_pending',
    summary:
      'Replace hard-coded English nav labels, aria-label="Main", theme toggle, and Appearance popover labels with getCopy() + SCREEN_NAV_IDS.',
    recommendedKeys: [
      'nav.mainLabel',
      'nav.today',
      'nav.library',
      'nav.studyPlan',
      'nav.profile',
      'nav.rooms',
      'nav.switchToPaper',
      'nav.switchToNight',
      'nav.readingPreferences',
    ],
  },
  {
    screen: 'library',
    hostPaths: ['app/(desk)/page.tsx', 'components/library-view/**'],
    owner: 'Codex / Agent B',
    status: 'host_wiring_pending',
    summary:
      'Wire localized library headings, search, storage-full/unavailable notices, missing-file recovery, and pluralized reading/lesson counts.',
    recommendedKeys: [
      'library.title',
      'library.import',
      'library.searchPlaceholder',
      'library.deviceOnly',
      'library.temporary',
      'library.bookCount',
      'library.lessonCount',
      'library.missingFile',
    ],
  },
  {
    screen: 'today',
    hostPaths: ['app/(desk)/today/page.tsx', 'components/today/**'],
    owner: 'Codex / Agent A',
    status: 'host_wiring_pending',
    summary:
      'Wire localized Today dashboard headings, due review counts, weak concept counts, honest zero-evidence note, and exam-tomorrow badges.',
    recommendedKeys: [
      'today.title',
      'today.continueReading',
      'today.recentlyAdded',
      'today.dueCardCount',
      'today.weakConceptCount',
      'today.noDelayedEvidence',
      'today.overflowCount',
    ],
  },
  {
    screen: 'profile',
    hostPaths: ['app/(desk)/profile/page.tsx', 'components/profile-view/**', 'components/privacy-view/**'],
    owner: 'Codex / Agent B',
    status: 'host_wiring_pending',
    summary:
      'Expose interfaceLanguage alongside explanationLanguage, localized privacy/data-rights labels, and replay tutorial trigger.',
    recommendedKeys: [
      'profile.title',
      'profile.displayNameLabel',
      'profile.interfaceLanguage',
      'profile.explanationLanguage',
      'profile.replayTutorial',
      'profile.localOnlyNote',
      'profile.explicitSendNote',
      'profile.eraseLocal',
      'profile.deleteAccount',
    ],
  },
  {
    screen: 'studyPlan',
    hostPaths: ['app/(desk)/study-plan/page.tsx', 'lib/study-plan.ts'],
    owner: 'Codex',
    status: 'host_wiring_pending',
    summary:
      'Wire localized study-plan controls, pluralized block/minute counts, break/priority chips, and empty state.',
    recommendedKeys: [
      'studyPlan.title',
      'studyPlan.dailyMinutes',
      'studyPlan.examDate',
      'studyPlan.emergencyMode',
      'studyPlan.blockCount',
      'studyPlan.minutesCount',
    ],
  },
  {
    screen: 'reader',
    hostPaths: [
      'components/reader-toolbar.tsx',
      'components/pdf-reader.tsx',
      'app/pdf.css',
      'app/reader.css',
      'lib/paragraphs.ts',
      'lib/explanation.ts',
    ],
    owner: 'Relzzy (reader owner)',
    status: 'followup_fix',
    summary:
      'CHE-24 findings: keep Study/Select visible in focus mode with bottom scroll padding, raise .pf-node-shell height for Indic 3-line labels, keep narrow touch targets >=44px, preserve Indic grapheme boundaries at 900/3200 chars, and wire localized reader controls.',
    recommendedKeys: [
      'reader.study',
      'reader.diagram',
      'reader.chooseParagraphs',
      'reader.showSource',
      'reader.backToStudy',
      'reader.focusMode',
      'reader.exitFocusMode',
      'reader.selectedCount',
    ],
  },
  {
    screen: 'smriti',
    hostPaths: ['components/smriti-view/**', 'components/weekly-recap/**'],
    owner: 'Relzzy / Agent A',
    status: 'host_wiring_pending',
    summary:
      'Wire localized private Smriti badge, insufficient-evidence message, citation count, paused-memory notice, and disabled-gate fallback.',
    recommendedKeys: [
      'smriti.title',
      'smriti.privateBadge',
      'smriti.insufficientEvidence',
      'smriti.citationCount',
      'smriti.memoryPaused',
      'smriti.disabledNote',
    ],
  },
  {
    screen: 'rooms',
    hostPaths: ['app/(desk)/rooms/page.tsx', 'components/rooms-view/**', 'components/room-moderation/**'],
    owner: 'Codex / Agent B',
    status: 'host_wiring_pending',
    summary:
      'Wire localized optional room guidance, alias privacy hint, unread counts, slow-mode/reconnect/offline/revoked/banned notices, and Ask my room preview.',
    recommendedKeys: [
      'rooms.title',
      'rooms.firstRoomTitle',
      'rooms.noEligibleTitle',
      'rooms.aliasHint',
      'rooms.unreadCount',
      'rooms.slowMode',
      'rooms.sharePreviewNote',
    ],
  },
] as const;

export const INTERFACE_COPY_KEY_LIST: readonly InterfaceCopyKey[] = Object.keys(
  EN_MESSAGES,
) as InterfaceCopyKey[];
