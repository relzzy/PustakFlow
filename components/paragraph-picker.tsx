import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import type { StudySource, Passage } from '@/lib/explanation';
import { paragraphChoices, selectedParts } from '@/lib/paragraphs';
import { Button, IconButton } from './ui';

const pageSize = 24;

export type PickerDraft = {
  sourceKey: string;
  scope: string;
  picked: number[];
  offset: number;
};

export function pickerSourceKey(source: Pick<StudySource, 'doc' | 'page' | 'version'>): string {
  return `${source.doc}:${source.page ?? 0}:${source.version?.revision ?? 'notes-1'}`;
}

export function ParagraphPicker({
  source,
  scope,
  anchor,
  draft,
  onDraftChange,
  apply,
  back,
}: {
  source: StudySource;
  scope?: string;
  anchor: number;
  draft?: PickerDraft;
  onDraftChange?: (next: PickerDraft) => void;
  apply: (p: Passage) => void;
  back: () => void;
}) {
  const { notes, version } = source;
  const activeScope = scope ?? 'guest';
  const sourceKey = pickerSourceKey(source);
  const choices = useMemo(() => paragraphChoices({ notes, version }), [notes, version]);
  const validDraft =
    draft && draft.sourceKey === sourceKey && draft.scope === activeScope ? draft : undefined;

  const [offset, setOffset] = useState(() => {
    if (validDraft && Number.isInteger(validDraft.offset) && validDraft.offset >= 0) {
      const maxOffset = Math.max(0, Math.floor(Math.max(0, choices.length - 1) / pageSize) * pageSize);
      return Math.min(validDraft.offset, maxOffset);
    }
    const i = choices.findIndex((p) => p.start + p.text.length > anchor);
    return Math.max(0, Math.floor(Math.max(0, i) / pageSize) * pageSize);
  });
  const [picked, setPicked] = useState<Set<number>>(() => {
    if (!validDraft) return new Set<number>();
    return new Set(validDraft.picked.filter((i) => Number.isInteger(i) && i >= 0 && i < choices.length));
  });

  function updatePicked(next: Set<number>) {
    setPicked(next);
    onDraftChange?.({
      sourceKey,
      scope: activeScope,
      picked: [...next].sort((a, b) => a - b),
      offset,
    });
  }

  function updateOffset(nextOffset: number) {
    setOffset(nextOffset);
    onDraftChange?.({
      sourceKey,
      scope: activeScope,
      picked: [...picked].sort((a, b) => a - b),
      offset: nextOffset,
    });
  }

  const { parts, length, error } = selectedParts(choices, picked);
  return (
    <section className="passage-picker">
      <p>Tap one or more paragraphs to study together.</p>
      <div className="passage-options" key={offset}>
        {choices.slice(offset, offset + pageSize).map((part, index) => {
          const i = offset + index;
          return (
            <button
              key={i}
              type="button"
              aria-pressed={picked.has(i)}
              onClick={() => {
                const next = new Set(picked);
                if (next.has(i)) next.delete(i);
                else next.add(i);
                updatePicked(next);
              }}
            >
              <span>{picked.has(i) ? <Check aria-hidden="true" /> : i + 1}</span>
              <span dir="auto">{part.text}</span>
            </button>
          );
        })}
      </div>
      {choices.length > pageSize && (
        <div className="picker-pages">
          <IconButton
            label="Earlier paragraphs"
            disabled={!offset}
            onClick={() => updateOffset(Math.max(0, offset - pageSize))}
          >
            <ArrowLeft />
          </IconButton>
          {offset + 1}–{Math.min(choices.length, offset + pageSize)} of {choices.length}
          <IconButton
            label="Later paragraphs"
            disabled={offset + pageSize >= choices.length}
            onClick={() => updateOffset(offset + pageSize)}
          >
            <ArrowRight />
          </IconButton>
        </div>
      )}
      <small role="status">
        {error ?? picked.size + ' selected · ' + length + ' / 3,200 characters'}
      </small>
      <div className="picker-actions">
        <Button variant="quiet" onClick={back}>
          Back
        </Button>
        <Button
          variant="quiet"
          disabled={!picked.size}
          onClick={() => updatePicked(new Set())}
        >
          Clear
        </Button>
        <Button
          disabled={!picked.size || !!error}
          onClick={() => {
            onDraftChange?.({
              sourceKey,
              scope: activeScope,
              picked: [...picked].sort((a, b) => a - b),
              offset,
            });
            apply({
              doc: source.doc,
              page: source.page,
              revision: version?.revision ?? 'notes-1',
              selection: true,
              parts,
              truncated: false,
            });
          }}
        >
          Preview <ArrowRight />
        </Button>
      </div>
    </section>
  );
}
