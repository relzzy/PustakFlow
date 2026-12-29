'use client';

import { usePrivatePreferences } from '@/lib/auth';
import { normalizePageLocale, type PageLocale } from './page-copy-data';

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
 * Live client hook reading `usePrivatePreferences().preferences.language`.
 * Falls back safely to `'en'` when rendered outside `<AccountProvider>` (e.g. SSR unit tests).
 */
export function usePageLocale(): PageLocale {
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    return normalizePageLocale(usePrivatePreferences().preferences.language);
  } catch {
    return 'en';
  }
}
