'use client';
import * as Popover from '@radix-ui/react-popover';
import { useState, useEffect } from 'react';
import { ListTree, X } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { IconButton } from './ui';

type Node = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>[number];
type Section = { id: string; title: string; depth: number; dest: NonNullable<Node['dest']> };

export function Outline({
  doc,
  navigate,
}: {
  doc: PDFDocumentProxy;
  navigate: (page: number) => void;
}) {
  const [sections, setSections] = useState<Section[]>([]);
  const [open, show] = useState(false),
    [error, fail] = useState(false);
  useEffect(() => {
    let live = true;
    doc
      .getOutline()
      .then((tree) => {
        if (!live || !tree) return;
        const links: Section[] = [];
        function visit(items: Node[], parent: string, depth: number) {
          items.forEach((node, index) => {
            const id = parent + '-' + index;
            if (node.dest && node.title.trim())
              links.push({ id, title: node.title, depth, dest: node.dest });
            if (depth < 32 && node.items?.length) visit(node.items, id, depth + 1);
          });
        }
        visit(tree, 'outline', 0);
        setSections(links);
      })
      .catch(() => {
        /* Broken or absent outlines have no navigable sections. */
      });
    return () => {
      live = false;
    };
  }, [doc]);
  async function jump(section: Section) {
    try {
      const target =
        typeof section.dest === 'string' ? await doc.getDestination(section.dest) : section.dest;
      if (!target) throw Error();
      const i = typeof target[0] === 'number' ? target[0] : await doc.getPageIndex(target[0]);
      if (!Number.isInteger(i) || i < 0 || i >= doc.numPages) throw Error();
      navigate(i + 1);
      show(false);
    } catch {
      fail(true);
    }
  }
  if (!sections.length) return null;
  return (
    <Popover.Root
      open={open}
      onOpenChange={(value) => {
        fail(false);
        show(value);
      }}
    >
      <Popover.Trigger asChild>
        <IconButton label="Contents">
          <ListTree />
        </IconButton>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="popup outline-list"
          aria-label="Contents"
          sideOffset={8}
          collisionPadding={12}
        >
          <div className="flex items-center justify-between">
            <h2>Contents</h2>
            <Popover.Close asChild>
              <IconButton label="Close">
                <X />
              </IconButton>
            </Popover.Close>
          </div>
          {error && <p role="alert">This section has an invalid destination.</p>}
          {sections.map((section) => (
            <button
              key={section.id}
              style={{ paddingInlineStart: 12 + Math.min(4, section.depth) * 16 }}
              onClick={() => jump(section)}
              dir="auto"
            >
              {section.title}
            </button>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
