'use client';
import * as Popover from '@radix-ui/react-popover';
import { Minus, Plus, Moon, Sun, Settings, RotateCcw, X } from 'lucide-react';
import { useAppearance, defaults } from '@/lib/session';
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
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <IconButton label="Reading preferences" className={reader ? 'aa' : ''}>
          {reader ? 'Aa' : <Settings />}
        </IconButton>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          aria-label="Reading preferences"
          sideOffset={8}
          collisionPadding={12}
          align="end"
          className="popup preferences"
        >
          <div className="flex items-center justify-between">
            <h2>Reading preferences</h2>
            <Popover.Close asChild>
              <IconButton className="close" label="Close">
                <X />
              </IconButton>
            </Popover.Close>
          </div>
          <Choices
            name="Theme"
            options={['paper', 'night']}
            value={s.theme}
            onSelect={(theme) => change({ theme })}
            render={(v) =>
              v === 'paper' ? (
                <>
                  <Sun />
                  Paper
                </>
              ) : (
                <>
                  <Moon />
                  Night
                </>
              )
            }
          />
          <Choices
            name="Typeface"
            options={['Serif', 'Sans']}
            value={s.font}
            onSelect={(font) => change({ font })}
            render={(v) => <span className={v === 'Serif' ? 'serif' : ''}>{v}</span>}
          />
          <div className="size-row">
            <span>Text size</span>
            <div className="flex items-center">
              <IconButton
                label="Decrease text size"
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
                label="Increase text size"
                disabled={s.size >= 6}
                onClick={() => change({ size: s.size + 1 })}
              >
                <Plus />
              </IconButton>
            </div>
          </div>
          <Choices
            name="Line spacing"
            options={['Tight', 'Regular', 'Loose']}
            value={s.spacing}
            onSelect={(spacing) => change({ spacing })}
          />
          <Choices
            name="Reading width"
            options={['Narrow', 'Medium', 'Wide']}
            value={s.width}
            onSelect={(width) => change({ width })}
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
            Reset
          </Button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
