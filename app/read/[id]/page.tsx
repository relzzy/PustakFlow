'use client';
import { readingStyle } from '@/lib/reading-style';
import { useParams, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useLayoutEffect, useMemo } from 'react';
import { highlight } from '@/components/show-source';
import { PDFReader } from '@/components/pdf-reader';
import { usePosition } from '@/lib/use-position';
import { content } from '@/lib/repository';
import Link from 'next/link';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { type Entry, useSession, useAppearance } from '@/lib/session';
import { useAccountScope } from '@/lib/auth';
import { recordLastOpened } from '@/lib/integration/adapters';
import { parsePlanDestinationParams, type ParsedPlanDestination } from '@/lib/study-plan';
import { ReaderToolbar, Ribbon } from '@/components/reader-toolbar';
import { deriveTitle } from '@/lib/title';
import { Paper, Heading } from '@/components/paper';

// The document is rendered as one inert text node. A character offset stays
// valid when the font changes, even for a single very long paragraph.
function lineTop(range: Range, text: Text, index: number) {
  range.setStart(text, index);
  range.setEnd(text, index + 1);
  return range.getBoundingClientRect().top;
}
function findPlace(text: Text, top: number) {
  const range = document.createRange();
  let start = 0,
    end = text.length - 1;
  while (start < end) {
    const mid = Math.floor((start + end) / 2);
    if (lineTop(range, text, mid) < top) start = mid + 1;
    else end = mid;
  }
  return { offset: start, y: lineTop(range, text, start) };
}

function ReadingTitle({ title }: { title: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [expanded, toggle] = useState(false);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const element = heading.current!;
    const observer = new ResizeObserver(() => {
      if (!expanded) setLong(element.scrollHeight > element.clientHeight + 1);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded]);
  return (
    <div className="reading-heading">
      <h1 dir="auto" id="reading-title" className={expanded ? '' : 'short-title'} ref={heading}>
        {title}
      </h1>
      {long && (
        <button
          aria-expanded={expanded}
          aria-controls="reading-title"
          onClick={() => toggle(!expanded)}
        >
          {expanded ? 'Collapse title' : 'Show full title'}
        </button>
      )}
    </div>
  );
}

function Reader({
  entry,
  destination,
}: {
  entry: Entry & { text: string };
  destination: ParsedPlanDestination;
}) {
  const { settings } = useAppearance();
  const smriti = useSearchParams().get('from') === 'smriti';
  const { update } = useSession();
  const [focus, setFocus] = useState(false);
  const save = usePosition(entry.id);
  const resolvedTarget = useMemo(() => {
    if (destination.kind === 'text-offset') {
      if (destination.startOffset >= entry.text.length && entry.text.length > 0) {
        return {
          offset: entry.position?.offset,
          label: 'Assigned section is no longer in range — showing your saved position.',
        };
      }
      const clampedStart = Math.max(0, Math.min(entry.text.length - 1, destination.startOffset));
      const rangeText =
        destination.startParagraph && destination.endParagraph
          ? destination.startParagraph === destination.endParagraph
            ? `Paragraph ${destination.startParagraph}`
            : `Paragraphs ${destination.startParagraph}–${destination.endParagraph}`
          : 'Assigned study section';
      return { offset: clampedStart, label: `Study block: ${rangeText}` };
    }
    if (destination.kind === 'invalid') {
      return {
        offset: entry.position?.offset,
        label: 'Assigned target link is invalid — showing your saved position.',
      };
    }
    return { offset: entry.position?.offset, label: '' };
  }, [destination, entry.position?.offset, entry.text.length]);
  const initial = useRef(resolvedTarget.offset);
  const isTextTargetRef = useRef(destination.kind === 'text-offset');
  const prose = useRef<HTMLDivElement>(null);
  const place = useRef<{ offset: number; y: number } | null>(null);
  const [notice, announce] = useState('');
  const [planNotice, setPlanNotice] = useState(smriti ? '' : resolvedTarget.label);
  const saved = entry.mark !== undefined;
  const openingTitle = useMemo(
    () => deriveTitle(entry.text.split(/[\r\n]/, 1)[0].trim()),
    [entry.text],
  );
  function readingTop() {
    return (document.querySelector('.reader-bar')?.clientHeight ?? 0) + 12;
  }
  function locate() {
    return findPlace(prose.current!.firstChild as Text, readingTop());
  }
  function jump() {
    if (entry.mark === undefined) return;
    if (entry.mark.offset === 0) {
      window.scrollTo(0, 0);
      return;
    }
    const y = lineTop(document.createRange(), prose.current!.firstChild as Text, entry.mark.offset);
    window.scrollBy(0, y - readingTop());
  }
  useLayoutEffect(() => {
    const text = prose.current!.firstChild as Text;
    if (initial.current !== undefined) {
      if (initial.current === 0 && isTextTargetRef.current) {
        window.scrollTo(0, 0);
      } else if (initial.current > 0) {
        const safeOffset = Math.min(text.length - 1, Math.max(0, initial.current));
        const y = lineTop(document.createRange(), text, safeOffset);
        window.scrollBy(0, y - readingTop());
      }
      initial.current = undefined;
    }
    const anchor = place.current;
    if (anchor && window.scrollY > 0) {
      const y = lineTop(document.createRange(), text, anchor.offset);
      window.scrollBy(0, y - anchor.y);
    }
    let frame = 0;
    function track() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        place.current = window.scrollY > 0 ? findPlace(text, readingTop()) : null;
        save({ offset: place.current?.offset ?? 0 });
      });
    }
    track();
    window.addEventListener('scroll', track, { passive: true });
    return () => {
      window.removeEventListener('scroll', track);
      cancelAnimationFrame(frame);
    };
  }, [settings, save]);
  useEffect(() => {
    if (smriti && destination.kind === 'text-offset' && prose.current) {
      const { startOffset: start, endOffset: end } = destination;
      if (start < end && end <= entry.text.length) {
        highlight(prose.current, {
          start, end, quote: entry.text.slice(start, end), revision: 'notes-1',
        });
      }
    }
    return () => { CSS.highlights?.delete('source'); };
  }, [smriti, destination, entry.text]);
  const ribbon = (
    <Ribbon
      marked={saved}
      jump={jump}
      mark={() => {
        update(entry.id, { mark: { offset: locate().offset } });
        announce(saved ? 'Bookmark moved' : 'Place marked');
      }}
      remove={() => {
        update(entry.id, { mark: undefined });
        announce('Bookmark removed');
      }}
    />
  );
  const minutes = useMemo(
    () => Math.max(1, Math.ceil((entry.text.match(/\S+/g)?.length ?? 0) / 220)),
    [entry.text],
  );
  const style = readingStyle(settings);
  return (
    <div className={'reader' + (focus ? ' focused' : '')} style={style}>
      <ReaderToolbar
        source={{
          doc: entry.id,
          notes: entry.text,
          anchor: () => locate().offset,
          jump: (ref) => {
            if (!highlight(prose.current!, ref)) {
              const y = lineTop(
                document.createRange(),
                prose.current!.firstChild as Text,
                ref.start,
              );
              window.scrollBy(0, y - readingTop());
            }
          },
        }}
        title={entry.title}
        focus={focus}
        setFocus={setFocus}
        ribbon={<div className="phone-mark">{ribbon}</div>}
      />
      <span role="status" className="sr-only">
        {notice}
      </span>
      {planNotice && (
        <div className="plan-target-banner" role="status">
          <span>{planNotice}</span>
          <button type="button" className="button quiet" onClick={() => setPlanNotice('')}>
            Dismiss
          </button>
        </div>
      )}
      <main id="content" tabIndex={-1} className="reading-sheet">
        <div className="mark-track">{ribbon}</div>
        <article>
          <div className="page-caption">
            <BookOpen /> {entry.kind === 'TXT' ? 'Text' : 'Notes'} <span>·</span> {minutes} min read
          </div>
          {entry.title === openingTitle ? (
            <h1 className="sr-only">{entry.title}</h1>
          ) : (
            <>
              <ReadingTitle title={entry.title} />
              <div className="flourish" aria-hidden="true">
                <i />
              </div>
            </>
          )}
          <div className="prose" dir="auto" ref={prose}>
            {entry.text}
          </div>
        </article>
      </main>
    </div>
  );
}

export default function ReaderPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const destination = useMemo(
    () => parsePlanDestinationParams(searchParams),
    [searchParams],
  );
  const destinationKey = searchParams.toString();
  const { entries, ready } = useSession();
  const scope = useAccountScope();
  const entry = entries.find((e) => e.id === id);
  useEffect(() => {
    if (entry?.id) recordLastOpened(scope, entry.id);
  }, [entry?.id, scope]);
  if (!ready) return <main id="content" aria-busy="true" />;
  if (!entry)
    return (
      <main id="content" className="wrap missing" tabIndex={-1}>
        <Paper className="empty-state">
          <Heading title="Document unavailable" />
          <p>
            This document isn’t available in this browser. Return to your library to add it again.
          </p>
          <Link href="/" className="button primary">
            <ArrowLeft />
            Back to Library
          </Link>
        </Paper>
      </main>
    );
  return <Loaded key={`${id}:${destinationKey}`} entry={entry} destination={destination} />;
}
function Loaded({ entry, destination }: { entry: Entry; destination: ParsedPlanDestination }) {
  const [data, setData] = useState<Blob | string>();
  const [error, fail] = useState(false);
  useEffect(() => {
    let live = true;
    content(entry.id)
      .then(async (value) => {
        if (!value) throw Error();
        const data =
          value instanceof Blob && entry.kind === 'TXT' ? (await value.text()).trim() : value;
        if (live) setData(data);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [entry.id, entry.kind]);
  if (error)
    return (
      <main className="wrap desk">
        Could not load this document. <Link href="/">Back to Library</Link>
      </main>
    );
  if (!data) return <main aria-busy="true" id="content" />;
  return (
    <>
      {entry.temporary && (
        <p className="storage-warning" role="alert">
          Temporary reading · This document will be lost on refresh or close.
        </p>
      )}
      {typeof data === 'string' ? (
        <Reader entry={{ ...entry, text: data }} destination={destination} />
      ) : (
        <PDFReader entry={entry} file={data} destination={destination} />
      )}
    </>
  );
}
