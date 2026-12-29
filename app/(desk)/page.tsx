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
import { pageCopy, usePageLocale } from '@/lib/interface-copy/page-copy';

function excerpt(text: string) {
  if (text.length <= 240) return text;
  const part = text.slice(0, 240);
  const end = part.lastIndexOf(' ');
  return (
    (end > 170 ? part.slice(0, end) : Array.from(text.slice(0, 242)).slice(0, 200).join('')) + '…'
  );
}

function EntryRow({ entry, onRemove }: { entry: Entry; onRemove: () => void }) {
  const locale = usePageLocale();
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
          {entry.temporary ? pageCopy('common.temporary', locale) + ' · ' : ''}
          {entry.count
            ? 'PDF · ' +
              (entry.position?.page
                ? pageCopy('common.pageOf', locale, { page: entry.position.page, total: entry.count })
                : pageCopy('common.pagesCount', locale, { count: entry.count })) +
              (entry.excerpt ? ' · ' : '')
            : ''}
          {excerpt(entry.excerpt ?? '')}
        </p>
      </Link>
      <Menu.Root modal={false}>
        <Menu.Trigger asChild>
          <IconButton ref={trigger} label={pageCopy('library.optionsFor', locale, { title: entry.title })}>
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
              {pageCopy('study.visualDiagram', locale)}
            </Menu.Item>
            <Menu.Item onSelect={() => setStudyAction('explanation')}>
              <BookOpenText />
              {pageCopy('study.explanation', locale)}
            </Menu.Item>
            <Menu.Item onSelect={() => setStudyAction('exam')}>
              <GraduationCap />
              {pageCopy('study.examReady', locale)}
            </Menu.Item>
            <Menu.Item onSelect={() => setStudyAction('quiz')}>
              <ListChecks />
              {pageCopy('study.quiz', locale)}
            </Menu.Item>
            <Menu.Separator className="menu-separator" />
            <Menu.Item
              onSelect={() => {
                setName(entry.title);
                setAction('Rename');
              }}
            >
              <Pencil />
              {pageCopy('library.rename', locale)}
            </Menu.Item>
            <Menu.Item className="remove" onSelect={() => setAction('Remove')}>
              <Trash2 />
              {pageCopy('common.remove', locale)}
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
        title={rename ? pageCopy('library.renameDoc', locale) : pageCopy('library.removeDoc', locale)}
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
              label={pageCopy('common.title', locale)}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={(e) => e.target.select()}
            />
          ) : (
            <p>{pageCopy('library.removeWarning', locale, { title: entry.title })}</p>
          )}
          <div className="actions">
            <Button variant="quiet" onClick={() => setAction(null)}>
              {pageCopy('common.cancel', locale)}
            </Button>
            <Button
              type="submit"
              variant={rename ? 'primary' : 'danger'}
              disabled={rename && !name.trim()}
            >
              {rename ? pageCopy('common.saveChanges', locale) : pageCopy('common.remove', locale)}
            </Button>
          </div>
        </form>
      </Modal>
    </li>
  );
}

export default function Library() {
  const locale = usePageLocale();
  const { entries, remove, ready, unavailable } = useSession();
  const [query, setQuery] = useState('');
  const matches = entries.filter((e) =>
    e.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  if (!ready) return <p role="status">{pageCopy('library.opening', locale)}</p>;
  const populated = entries.length > 0;
  return (
    <>
      <div className="page-top">
        <Heading title={pageCopy('common.library', locale)}>
          <p>{pageCopy('library.quietSubtitle', locale)}</p>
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
                placeholder={pageCopy('library.searchTitles', locale)}
                aria-label={pageCopy('library.searchTitles', locale)}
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
              <h2>{pageCopy('library.noMatchingTitles', locale)}</h2>
              <Button variant="outline" onClick={() => setQuery('')}>
                {pageCopy('common.clearSearch', locale)}
              </Button>
            </Paper>
          )}
        </div>
      ) : (
        <Paper className="invitation">
          <span className="cloth" aria-hidden="true" />
          <BookArt />
          <div className="invitation-copy">
            <h2>{pageCopy('library.emptyHeading', locale)}</h2>
            <p>{pageCopy('library.emptySub', locale)}</p>
            <AddDocument />
          </div>
        </Paper>
      )}
      {unavailable ? (
        <p className="storage-warning" role="alert">
          {pageCopy('library.storageUnavailableAlert', locale)}
        </p>
      ) : (
        <SessionNote />
      )}
    </>
  );
}
