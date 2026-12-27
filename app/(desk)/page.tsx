'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import {
  BookOpenText,
  Ellipsis,
  FileText,
  GraduationCap,
  ListChecks,
  Network,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import { type Entry, useSession } from '@/lib/session';
import type { WholeDocAction } from '@/lib/whole-doc-study';
import { AddDocument } from '@/components/add-document';
import { BookArt } from '@/components/artwork';
import { Paper, Heading } from '@/components/paper';
import { Button, Field, IconButton, Modal, SessionNote } from '@/components/ui';
import { WholeDocumentStudyModal } from '@/components/whole-doc-study-modal';

function excerpt(text: string) {
  if (text.length <= 240) return text;
  const part = text.slice(0, 240);
  const end = part.lastIndexOf(' ');
  return (
    (end > 170 ? part.slice(0, end) : Array.from(text.slice(0, 242)).slice(0, 200).join('')) + '…'
  );
}

function EntryRow({ entry, onRemove }: { entry: Entry; onRemove: () => void }) {
  const { update } = useSession();
  const [action, setAction] = useState<'Rename' | 'Remove' | null>(null);
  const [studyAction, setStudyAction] = useState<WholeDocAction | null>(null);
  const [name, setName] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const rename = action === 'Rename';
  return (
    <li className="entry">
      <FileText className="entry-icon" />
      <Link href={'/read/' + entry.id}>
        <h2 dir="auto">{entry.title}</h2>
        <p aria-hidden="true" dir="auto">
          {entry.temporary ? 'Temporary · ' : ''}
          {entry.count
            ? 'PDF · ' +
              (entry.position?.page
                ? 'Page ' + entry.position.page + ' of ' + entry.count
                : entry.count + ' pages') +
              (entry.excerpt ? ' · ' : '')
            : ''}
          {excerpt(entry.excerpt ?? '')}
        </p>
      </Link>
      <Menu.Root modal={false}>
        <Menu.Trigger asChild>
          <IconButton ref={trigger} label={'Options for ' + entry.title}>
            <Ellipsis />
          </IconButton>
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content
            className="popup options"
            align="end"
            sideOffset={4}
            collisionPadding={12}
            onCloseAutoFocus={(e) => {
              if (action || studyAction) e.preventDefault();
            }}
          >
            <Menu.Item onSelect={() => setStudyAction('visual')}>
              <Network />
              Visual diagram
            </Menu.Item>
            <Menu.Item onSelect={() => setStudyAction('explanation')}>
              <BookOpenText />
              Explanation
            </Menu.Item>
            <Menu.Item onSelect={() => setStudyAction('exam')}>
              <GraduationCap />
              Exam ready
            </Menu.Item>
            <Menu.Item onSelect={() => setStudyAction('quiz')}>
              <ListChecks />
              Quiz
            </Menu.Item>
            <Menu.Separator className="menu-separator" />
            <Menu.Item
              onSelect={() => {
                setName(entry.title);
                setAction('Rename');
              }}
            >
              <Pencil />
              Rename
            </Menu.Item>
            <Menu.Item className="remove" onSelect={() => setAction('Remove')}>
              <Trash2 />
              Remove
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
      {studyAction && (
        <WholeDocumentStudyModal
          entry={entry}
          initialAction={studyAction}
          open={true}
          onClose={() => setStudyAction(null)}
        />
      )}
      <Modal
        title={rename ? 'Rename document' : 'Remove document?'}
        open={!!action}
        close={() => setAction(null)}
        returnTo={trigger}
        variant="confirm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (rename) {
              if (!name.trim()) return;
              update(entry.id, { title: name.trim() });
            } else onRemove();
            setAction(null);
          }}
        >
          {rename ? (
            <Field
              label="Title"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          ) : (
            <p>
              “{entry.title}” will be removed along with its bookmarks, corrections and
              explanations. This does not delete anything retained by Sarvam. This cannot be undone.
            </p>
          )}
          <div className="actions">
            <Button variant="quiet" onClick={() => setAction(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={rename ? 'primary' : 'danger'}
              disabled={rename && !name.trim()}
            >
              {rename ? 'Save changes' : 'Remove'}
            </Button>
          </div>
        </form>
      </Modal>
    </li>
  );
}

export default function Library() {
  const { entries, remove, ready, unavailable } = useSession();
  const [query, setQuery] = useState('');
  const matches = entries.filter((e) =>
    e.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  if (!ready) return <p role="status">Opening your library…</p>;
  const populated = entries.length > 0;
  return (
    <>
      <div className="page-top">
        <Heading title="Library">
          <p>A quiet space for your reading.</p>
        </Heading>
        {populated && <AddDocument />}
      </div>
      {populated ? (
        <div className="collection">
          {entries.length > 1 && (
            <label className="search">
              <Search />
              <input
                type="search"
                placeholder="Search titles"
                aria-label="Search titles"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          )}
          {matches.length ? (
            <ul>
              {matches.map((item) => (
                <EntryRow
                  key={item.id}
                  entry={item}
                  onRemove={() => {
                    remove(item.id);
                    setQuery('');
                    document.querySelector<HTMLElement>('#content')?.focus();
                  }}
                />
              ))}
            </ul>
          ) : (
            <Paper className="empty-state">
              <h2>No matching titles</h2>
              <Button variant="outline" onClick={() => setQuery('')}>
                Clear search
              </Button>
            </Paper>
          )}
        </div>
      ) : (
        <Paper className="invitation">
          <span className="cloth" aria-hidden="true" />
          <BookArt />
          <div className="invitation-copy">
            <h2>What would you like to read?</h2>
            <p>Open a PDF or TXT file, or paste your notes.</p>
            <AddDocument />
          </div>
        </Paper>
      )}
      {unavailable ? (
        <p className="storage-warning" role="alert">
          Browser storage unavailable. Only temporary documents are shown.
        </p>
      ) : (
        <SessionNote />
      )}
    </>
  );
}
