import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import type { StudySource, Passage } from '@/lib/explanation';
import { paragraphChoices, selectedParts } from '@/lib/paragraphs';
import { Button, IconButton } from './ui';

const pageSize = 24;

export function ParagraphPicker({
  source,
  anchor,
  apply,
  back,
}: {
  source: StudySource;
  anchor: number;
  apply: (p: Passage) => void;
  back: () => void;
}) {
  const { notes, version } = source;
  const choices = useMemo(() => paragraphChoices({ notes, version }), [notes, version]);
  const [offset, setOffset] = useState(() => {
    const i = choices.findIndex((p) => p.start + p.text.length > anchor);
    return Math.max(0, Math.floor(i / pageSize) * pageSize);
  });
  const [picked, setPicked] = useState(new Set<number>());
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
                setPicked(next);
              }}
            >
              <span>{picked.has(i) ? <Check /> : i + 1}</span>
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
            onClick={() => setOffset(offset - pageSize)}
          >
            <ArrowLeft />
          </IconButton>
          {offset + 1}–{Math.min(choices.length, offset + pageSize)} of {choices.length}
          <IconButton
            label="Later paragraphs"
            disabled={offset + pageSize >= choices.length}
            onClick={() => setOffset(offset + pageSize)}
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
          disabled={!picked.size || !!error}
          onClick={() =>
            apply({
              doc: source.doc,
              page: source.page,
              revision: version?.revision ?? 'notes-1',
              selection: true,
              parts,
              truncated: false,
            })
          }
        >
          Preview <ArrowRight />
        </Button>
      </div>
    </section>
  );
}
