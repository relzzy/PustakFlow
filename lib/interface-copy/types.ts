export const INTERFACE_LOCALES = [
  'en',
  'hi',
  'bn',
  'ta',
  'te',
  'kn',
  'ml',
  'mr',
  'gu',
  'pa',
  'od',
] as const;

export type InterfaceLocale = (typeof INTERFACE_LOCALES)[number];

export const DEFAULT_LOCALE: InterfaceLocale = 'en';

export const INTERFACE_SCREENS = [
  'navigation',
  'library',
  'today',
  'profile',
  'studyPlan',
  'reader',
  'smriti',
  'rooms',
  'accessibility',
] as const;

export type InterfaceScreenId = (typeof INTERFACE_SCREENS)[number];

export type PluralCategory = 'zero' | 'one' | 'other';

export type PluralForms = {
  zero?: string;
  one: string;
  other: string;
};

export type CopyValue = string | PluralForms;

export type CopyParams = Readonly<Record<string, string | number>>;

export type LocaleDictionary = Readonly<Record<string, CopyValue>>;

export type CopyLookupResult = {
  key: string;
  text: string;
  locale: InterfaceLocale;
  requestedLocale: string | undefined;
  fellBack: boolean;
};

export type LocaleCompletenessReport = {
  baseLocale: InterfaceLocale;
  totalKeys: number;
  byLocale: Record<
    InterfaceLocale,
    {
      presentKeys: number;
      missingKeys: string[];
      extraKeys: string[];
      emptyKeys: string[];
      complete: boolean;
    }
  >;
};

export type ScreenAuditItem = {
  screen: InterfaceScreenId;
  hostPaths: readonly string[];
  owner: string;
  status: 'ready' | 'host_wiring_pending' | 'followup_fix';
  summary: string;
  recommendedKeys: readonly string[];
};
