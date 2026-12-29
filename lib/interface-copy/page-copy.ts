'use client';

import { normalizePageLocale, type PageLocale } from './page-copy-data';
import { useInterfaceLocale } from './use-locale';

export {
  PAGE_LOCALES,
  PAGE_COPY,
  normalizePageLocale,
  pageCopy,
  uiCopy,
  type PageLocale,
  type PageCopyKey,
} from './page-copy-data';

/**
 * Live client hook backed by `useInterfaceLocale()` (same account preference
 * as the shell, with safe `'en'` fallback outside `<InterfaceLocaleProvider>`).
 */
export function usePageLocale(): PageLocale {
  return normalizePageLocale(useInterfaceLocale().locale);
}
