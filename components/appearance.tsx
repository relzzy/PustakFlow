'use client';
import * as Popover from '@radix-ui/react-popover';
import { Minus, Plus, Moon, Sun, Settings, RotateCcw, X } from 'lucide-react';
import { useAppearance, defaults } from '@/lib/session';
import { extraCopy } from '@/lib/interface-copy/extra-copy';
import { useInterfaceLocale } from '@/lib/interface-copy/use-locale';
import { IconButton, Button } from './ui';
import type { ReactNode } from 'react';

function Choices<T extends string>({
  name,
  options,
  value,
  onSelect,
  render,
}: {
  name: string;
  options: T[];
  value: T;
  onSelect: (v: T) => void;
  render?: (v: T) => ReactNode;
}) {
  return (
    <fieldset>
      <legend>{name}</legend>
      <div className="segments">
        {options.map((choice) => (
          <button key={choice} onClick={() => onSelect(choice)} aria-pressed={choice === value}>
            {render?.(choice) ?? choice}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
export function Appearance({ reader = false }: { reader?: boolean }) {
  const { settings: s, change } = useAppearance();
  const { locale, t } = useInterfaceLocale();
  const prefsLabel = t('nav.readingPreferences');
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <IconButton label={prefsLabel} className={reader ? 'aa' : ''}>
          {reader ? 'Aa' : <Settings />}
        </IconButton>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label={prefsLabel}
          sideOffset={8}
          collisionPadding={12}
          align="end"
          className="popup preferences"
        >
          <div className="flex items-center justify-between">
            <h2>{prefsLabel}</h2>
            <Popover.Close asChild>
              <IconButton className="close" label={t('nav.close')}>
                <X />
              </IconButton>
            </Popover.Close>
          </div>
          <Choices
            name={extraCopy(locale, 'appearance.theme')}
            options={['paper', 'night']}
            value={s.theme}
            onSelect={(theme) => change({ theme })}
            render={(v) =>
              v === 'paper' ? (
                <>
                  <Sun />
                  {t('reader.themePaper')}
                </>
              ) : (
                <>
                  <Moon />
                  {t('reader.themeNight')}
                </>
              )
            }
          />
          <Choices
            name={t('reader.typeface')}
            options={['Serif', 'Sans']}
            value={s.font}
            onSelect={(font) => change({ font })}
            render={(v) => (
              <span className={v === 'Serif' ? 'serif' : ''}>
                {v === 'Serif'
                  ? extraCopy(locale, 'appearance.serif')
                  : extraCopy(locale, 'appearance.sans')}
              </span>
            )}
          />
          <div className="size-row">
            <span>{t('reader.textSize')}</span>
            <div className="flex items-center">
              <IconButton
                label={t('reader.decreaseTextSize')}
                disabled={s.size <= -2}
                onClick={() => change({ size: s.size - 1 })}
              >
                <Minus />
              </IconButton>
              <output>
                <span className="desktop-size">{20 + s.size * 2}</span>
                <span className="mobile-size">{18 + s.size * 2}</span> px
              </output>
              <IconButton
                label={t('reader.increaseTextSize')}
                disabled={s.size >= 6}
                onClick={() => change({ size: s.size + 1 })}
              >
                <Plus />
              </IconButton>
            </div>
          </div>
          <Choices
            name={t('reader.lineSpacing')}
            options={['Tight', 'Regular', 'Loose']}
            value={s.spacing}
            onSelect={(spacing) => change({ spacing })}
            render={(v) =>
              v === 'Tight'
                ? extraCopy(locale, 'appearance.tight')
                : v === 'Regular'
                  ? extraCopy(locale, 'appearance.regular')
                  : extraCopy(locale, 'appearance.loose')
            }
          />
          <Choices
            name={t('reader.readingWidth')}
            options={['Narrow', 'Medium', 'Wide']}
            value={s.width}
            onSelect={(width) => change({ width })}
            render={(v) =>
              v === 'Narrow'
                ? extraCopy(locale, 'appearance.narrow')
                : v === 'Medium'
                  ? extraCopy(locale, 'appearance.medium')
                  : extraCopy(locale, 'appearance.wide')
            }
          />
          <Button
            variant="quiet"
            className="reset"
            disabled={Object.keys(defaults).every(
              (k) => s[k as keyof typeof s] === defaults[k as keyof typeof s],
            )}
            onClick={() => change(defaults)}
          >
            <RotateCcw />
            {t('nav.reset')}
          </Button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
