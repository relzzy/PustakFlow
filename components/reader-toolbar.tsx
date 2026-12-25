'use client';
import Link from 'next/link';
import { useRef, useState, useEffect } from 'react';
import {
  ArrowLeft,
  Maximize,
  Minimize,
  PanelRight,
  Ellipsis,
  BookmarkCheck,
  BookmarkMinus,
  MapPin,
} from 'lucide-react';
import * as Menu from '@radix-ui/react-dropdown-menu';
import { IconButton, Modal } from './ui';
import { Study } from './study';
import { capture, type StudySource, type Passage } from '@/lib/explanation';
import { Appearance } from './appearance';

type RibbonProps = { marked: boolean; mark: () => void; remove: () => void; jump: () => void };
export function Ribbon({ marked, mark, remove, jump }: RibbonProps) {
  const [open, setOpen] = useState(false);
  return (
    <Menu.Root
      modal={false}
      open={open}
      onOpenChange={(show) => {
        if (show && !marked) mark();
        else setOpen(show);
      }}
    >
      <Menu.Trigger asChild>
        <IconButton
          className={marked ? 'ribbon marked' : 'ribbon'}
          label={marked ? 'Bookmark options' : 'Mark this place'}
        >
          <span className="cloth" />
        </IconButton>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="popup options" align="end" sideOffset={8} collisionPadding={12}>
          <Menu.Item onSelect={jump}>
            <BookmarkCheck />
            Jump to bookmark
          </Menu.Item>
          <Menu.Item onSelect={mark}>
            <MapPin />
            Move bookmark here
          </Menu.Item>
          <Menu.Item className="remove" onSelect={remove}>
            <BookmarkMinus />
            Remove bookmark
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function ReaderToolbar({
  title,
  focus,
  setFocus,
  ribbon,
  source,
  navigation,
}: {
  title: string;
  focus: boolean;
  setFocus: (value: boolean) => void;
  ribbon: React.ReactNode;
  source: StudySource;
  navigation?: React.ReactNode;
}) {
  const [passage, setPassage] = useState<Passage>();
  const snapshot = useRef<Passage | undefined>(undefined);
  const study = !!passage;
  function remember() {
    snapshot.current = capture(source);
  }
  function close() {
    snapshot.current = undefined;
    setPassage(undefined);
  }
  const desktopStudy = useRef<HTMLButtonElement>(null);
  const desktopFocus = useRef<HTMLButtonElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const exit = useRef<HTMLButtonElement>(null);
  const restore = useRef<HTMLButtonElement | null>(null);
  function openStudy() {
    restore.current = desktopStudy.current?.offsetWidth ? desktopStudy.current : more.current;
    setPassage(snapshot.current ?? capture(source));
    snapshot.current = undefined;
  }
  function enter() {
    restore.current = desktopFocus.current?.offsetWidth ? desktopFocus.current : more.current;
    setFocus(true);
  }
  useEffect(() => {
    if (!focus) return;
    exit.current?.focus({ preventScroll: true });
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setFocus(false);
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      restore.current?.focus({ preventScroll: true });
    };
  }, [focus, setFocus]);
  return (
    <>
      <header className="reader-bar">
        <div className="reader-start">
          <Link href="/" className="back" aria-label="Back to Library">
            <ArrowLeft />
            <span>Library</span>
          </Link>
          <span className="reader-title" dir="auto">
            {title}
          </span>
        </div>
        <div className="reader-tools">
          {navigation}
          <Appearance reader />
          <IconButton
            className="secondary-tool"
            label="Enter focus mode"
            ref={desktopFocus}
            onClick={enter}
          >
            <Maximize />
          </IconButton>
          <IconButton
            className="secondary-tool"
            label="Open study panel"
            ref={desktopStudy}
            onPointerDown={remember}
            onClick={openStudy}
          >
            <PanelRight />
          </IconButton>
          <Menu.Root modal={false}>
            <Menu.Trigger asChild>
              <IconButton
                className="more"
                label="More reading tools"
                ref={more}
                onPointerDown={remember}
                onKeyDown={remember}
              >
                <Ellipsis />
              </IconButton>
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content
                className="popup options"
                align="end"
                sideOffset={8}
                onCloseAutoFocus={(e) => {
                  if (study || focus) e.preventDefault();
                }}
              >
                <Menu.Item onSelect={enter}>
                  <Maximize />
                  Focus mode
                </Menu.Item>
                <Menu.Item onSelect={openStudy}>
                  <PanelRight />
                  Study panel
                </Menu.Item>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
          {ribbon}
        </div>
      </header>
      {focus && (
        <IconButton
          className="exit-focus"
          label="Exit focus mode"
          ref={exit}
          onClick={() => setFocus(false)}
        >
          <Minimize />
        </IconButton>
      )}
      <Modal title="Study panel" open={study} close={close} returnTo={restore} variant="drawer">
        {passage && (
          <Study
            passage={passage}
            jump={(ref) => {
              close();
              requestAnimationFrame(() => source.jump(ref));
            }}
          />
        )}
      </Modal>
    </>
  );
}
