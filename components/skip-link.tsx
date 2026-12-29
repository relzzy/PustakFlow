'use client';

import { useInterfaceLocale } from '@/lib/interface-copy/use-locale';

export function SkipLink() {
  const { t } = useInterfaceLocale();
  return (
    <a href="#content" className="skip">
      {t('nav.skipToContent')}
    </a>
  );
}
