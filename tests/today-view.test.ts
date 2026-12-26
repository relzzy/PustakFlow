import assert from 'node:assert/strict';
import Module from 'node:module';
import { after, before, test } from 'node:test';
import { Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';
import type { TodayProps } from '@/components/today';
import {
  longHindiTitle,
  longKannadaTitle,
  notesEntry,
  orderedBlocks,
  pdfWithProgress,
  validMastery,
} from './fixtures/today/fixtures';

const cssStub = new Proxy(
  {},
  { get: (_, prop) => (prop === '__esModule' ? true : String(prop)) },
);
const cssModuleStub = { __esModule: true, default: cssStub };
const iconStub = new Proxy(
  {},
  {
    get: () => () => null,
  },
);

type ModuleLoader = {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
};

const moduleLoader = Module as unknown as ModuleLoader;
const originalLoad = moduleLoader._load;

let TodayView: (props: TodayProps) => ReactElement;

before(async () => {
  moduleLoader._load = function stubbedLoad(request, parent, isMain) {
    if (request.endsWith('.module.css')) return cssModuleStub;
    if (request === 'lucide-react') return iconStub;
    return originalLoad.call(this, request, parent, isMain);
  };
  const mod = await import('@/components/today');
  TodayView = mod.TodayView as (props: TodayProps) => ReactElement;
});

after(() => {
  moduleLoader._load = originalLoad;
});

function escapeAttr(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

function renderNode(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(renderNode).join('');
  if (!isValidElement(node)) return '';

  const el = node as ReactElement<Record<string, unknown>>;
  if (el.type === Fragment) return renderNode(el.props.children as ReactNode);
  if (typeof el.type === 'function') {
    const fn = el.type as (props: Record<string, unknown>) => ReactNode;
    return renderNode(fn(el.props));
  }
  if (typeof el.type !== 'string') {
    // External icon components (e.g. lucide-react forwardRef) are decorative here.
    return '';
  }

  const attrs = Object.entries(el.props)
    .filter(([key, value]) => {
      if (key === 'children' || key === 'style' || key === 'className' || key === 'onClick') {
        return false;
      }
      return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
    })
    .map(([key, value]) => `${key}="${escapeAttr(String(value))}"`)
    .join(' ');
  const open = attrs ? `<${el.type} ${attrs}>` : `<${el.type}>`;
  return `${open}${renderNode(el.props.children as ReactNode)}</${el.type}>`;
}

function collectButtons(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  const buttons: ReactElement<Record<string, unknown>>[] = [];
  function visit(current: ReactNode) {
    if (Array.isArray(current)) {
      for (const child of current) visit(child);
      return;
    }
    if (!isValidElement(current)) return;
    const el = current as ReactElement<Record<string, unknown>>;
    if (el.type === 'button') buttons.push(el);
    else if (el.type === Fragment) visit(el.props.children as ReactNode);
    else if (typeof el.type === 'function') {
      const fn = el.type as (props: Record<string, unknown>) => ReactNode;
      visit(fn(el.props));
    } else {
      visit(el.props.children as ReactNode);
    }
  }
  visit(node);
  return buttons;
}

function baseProps(overrides: Partial<TodayProps> = {}): TodayProps {
  return {
    ready: true,
    guest: false,
    unavailable: false,
    entries: [],
    mastery: [],
    blocks: [],
    onImport: () => {},
    onResume: () => {},
    onPlan: () => {},
    onTutorial: () => {},
    ...overrides,
  };
}

test('TodayView renders loading state when ready is false without flashing empty CTAs', () => {
  const html = renderNode(TodayView(baseProps({ ready: false })));
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /Opening your reading desk/);
  assert.equal(html.includes('Import reading'), false);
});

test('TodayView renders empty library with guest note, storage warning, single import CTA, and optional tour', () => {
  const html = renderNode(TodayView(baseProps({ guest: true, unavailable: true })));
  assert.match(html, /Guest session/);
  assert.match(html, /Browser storage is unavailable/);
  assert.match(html, /role="alert"/);
  assert.match(html, /Import reading/);
  assert.match(html, /Open study plan/);
  assert.match(html, /Take a quick tour/);
  assert.equal(html.includes('role="progressbar"'), false);
});

test('TodayView renders signed-in populated PDF with progress bar, weak concepts excluding stale, and ordered blocks', () => {
  const html = renderNode(
    TodayView(
      baseProps({
        guest: false,
        entries: [pdfWithProgress, notesEntry],
        mastery: validMastery,
        blocks: orderedBlocks,
        lastOpenedId: pdfWithProgress.id,
      }),
    ),
  );

  assert.match(html, /Signed in/);
  assert.match(html, /Last opened/);
  assert.match(html, /Continue reading/);
  assert.match(html, /role="progressbar"/);
  assert.match(html, /aria-valuenow="30"/);
  assert.match(html, /Page 12 of 40/);

  // Real quiz counts shown; stale deleted concept excluded
  assert.match(html, /4 missed out of 5 quiz answers/);
  assert.match(html, /2 missed out of 2 quiz answers/);
  assert.equal(html.includes('Stale deleted concept'), false);
  assert.equal(html.includes('Zero attempt topic'), false);

  // Supplied block order preserved verbatim
  const firstIdx = html.indexOf('Custom first: Revise Entropy');
  const breakIdx = html.indexOf('Short break');
  const thirdIdx = html.indexOf(longKannadaTitle);
  const fourthIdx = html.indexOf('Archived recap');
  assert.ok(firstIdx >= 0 && firstIdx < breakIdx && breakIdx < thirdIdx && thirdIdx < fourthIdx);

  // No invented metrics
  assert.equal(/streak/i.test(html), false);
  assert.equal(/due card/i.test(html), false);
  assert.equal(/ai suggestion/i.test(html), false);
});

test('TodayView hides unsupported progress percentage for Notes and wraps long Hindi titles with dir="auto"', () => {
  const html = renderNode(
    TodayView(
      baseProps({
        entries: [notesEntry],
        mastery: [],
        blocks: [],
        lastOpenedId: 'non-existent',
      }),
    ),
  );

  assert.match(html, /Recently added/);
  assert.equal(html.toLowerCase().includes('last read'), false);
  assert.equal(html.includes('role="progressbar"'), false);
  assert.equal(html.includes('through pages'), false);
  assert.ok(html.includes(longHindiTitle));
  assert.match(html, /dir="auto"/);
});

test('TodayView wires onImport, onResume, onPlan, and onTutorial callbacks accurately', () => {
  let importCalls = 0;
  const resumed: string[] = [];
  let planCalls = 0;
  let tutorialCalls = 0;

  const emptyButtons = collectButtons(
    TodayView(
      baseProps({
        onImport: () => {
          importCalls++;
        },
        onPlan: () => {
          planCalls++;
        },
        onTutorial: () => {
          tutorialCalls++;
        },
      }),
    ),
  );
  for (const button of emptyButtons) {
    const onClick = button.props.onClick;
    if (typeof onClick === 'function') onClick();
  }
  assert.equal(importCalls, 1);
  assert.equal(planCalls, 1);
  assert.equal(tutorialCalls, 1);

  const populatedButtons = collectButtons(
    TodayView(
      baseProps({
        entries: [pdfWithProgress, notesEntry],
        mastery: validMastery,
        blocks: orderedBlocks,
        lastOpenedId: pdfWithProgress.id,
        onResume: (id) => resumed.push(id),
        onImport: () => {
          importCalls++;
        },
        onPlan: () => {
          planCalls++;
        },
        onTutorial: () => {
          tutorialCalls++;
        },
      }),
    ),
  );
  for (const button of populatedButtons) {
    const onClick = button.props.onClick;
    if (typeof onClick === 'function') onClick();
  }

  // Resume called for hero + valid study block (NOT removed doc block) + 2 weak concepts
  assert.equal(resumed.filter((id) => id === pdfWithProgress.id).length, 3);
  assert.equal(resumed.filter((id) => id === notesEntry.id).length, 1);
  assert.equal(resumed.includes('doc-removed-999'), false);
  assert.equal(importCalls, 2);
  assert.equal(planCalls, 2);
  assert.equal(tutorialCalls, 2);
});
