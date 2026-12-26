import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';
import { DAY_MS, createReviewCard, recallStats } from '@/lib/recall';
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

let hookStates: unknown[] = [];
let hookCursor = 0;

function resetHooks() {
  hookStates = [];
  hookCursor = 0;
}

before(async () => {
  const reactMod = await import('react');
  const stubReact = new Proxy(reactMod, {
    get(target, prop, receiver) {
      if (prop === 'useState') {
        return <S,>(initial: S | (() => S)) => {
          const idx = hookCursor++;
          if (!(idx in hookStates)) {
            hookStates[idx] = typeof initial === 'function' ? (initial as () => S)() : initial;
          }
          const setter = (next: S | ((prev: S) => S)) => {
            hookStates[idx] =
              typeof next === 'function' ? (next as (prev: S) => S)(hookStates[idx] as S) : next;
          };
          return [hookStates[idx] as S, setter];
        };
      }
      return Reflect.get(target, prop, receiver);
    },
  });

  moduleLoader._load = function stubbedLoad(request, parent, isMain) {
    if (request.endsWith('.module.css')) return cssModuleStub;
    if (request === 'lucide-react') return iconStub;
    if (request === 'react') return stubReact;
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

test('TodayView renders inline ReviewSession, honest recall stats, stale card removal, and capacity overflow when optional props are supplied', () => {
  const BASE = Date.UTC(2026, 11, 26, 9, 0, 0);
  const NOW = BASE + DAY_MS;

  const validCard = createReviewCard(
    {
      questionId: 'q1',
      prompt: 'State the direction of spontaneous heat transfer.',
      answer: 'From hotter body to colder body.',
      evidence: {
        blockId: 'p12-b0',
        quote: 'Heat flows spontaneously from a hotter body to a colder body.',
        start: 0,
        end: 64,
      },
      documentId: pdfWithProgress.id,
      page: 12,
      revision: 'rev-1',
    },
    BASE,
  );
  const staleCard = createReviewCard(
    {
      questionId: 'q-stale',
      prompt: 'Deleted doc question',
      answer: 'Deleted doc answer',
      evidence: { blockId: 'b0', quote: 'Old quote', start: 0, end: 9 },
      documentId: 'doc-removed-999',
      page: 1,
      revision: 'rev-1',
    },
    BASE,
  );

  const dismissed: string[] = [];
  resetHooks();
  const html = renderNode(
    TodayView(
      baseProps({
        entries: [pdfWithProgress, notesEntry],
        mastery: validMastery,
        blocks: orderedBlocks,
        lastOpenedId: pdfWithProgress.id,
        reviewCards: [validCard, staleCard],
        recallStats: recallStats([validCard], NOW),
        dailyCapacity: 1,
        now: NOW,
        examTomorrowDocIds: [pdfWithProgress.id],
        scopeKey: 'user-1',
        onRecordReview: () => {},
        onOpenReviewSource: () => {},
        onDismissStaleCard: (id) => dismissed.push(id),
      }),
    ),
  );

  assert.match(html, /Recall review/);
  assert.match(html, /No delayed recall attempts yet/);
  assert.equal(html.includes('0% delayed'), false);
  assert.match(html, /1 stale review card was excluded/);
  assert.match(html, /Exam tomorrow/);
  assert.match(html, /4 additional unique items queued beyond today/);
  assert.match(html, /State the direction of spontaneous heat transfer\./);
  assert.equal(html.includes('Deleted doc question'), false);

  resetHooks();
  const buttons = collectButtons(
    TodayView(
      baseProps({
        entries: [pdfWithProgress, notesEntry],
        mastery: validMastery,
        blocks: orderedBlocks,
        reviewCards: [validCard, staleCard],
        dailyCapacity: 1,
        now: NOW,
        onDismissStaleCard: (id) => dismissed.push(id),
      }),
    ),
  );
  const staleBtn = buttons.find((b) => String(b.props['aria-label'] ?? '').includes('Remove stale card'));
  assert.ok(staleBtn);
  (staleBtn.props.onClick as () => void)();
  assert.deepEqual(dismissed, [staleCard.id]);
});

test('TodayView and lib/today stay free of network, AI, Supabase, and storage calls', () => {
  const files = [
    path.resolve(process.cwd(), 'components/today/today-view.tsx'),
    path.resolve(process.cwd(), 'lib/today/index.ts'),
  ];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(/\bfetch\s*\(/.test(content), false, file);
    assert.equal(/supabase/i.test(content), false, file);
    assert.equal(/localStorage|sessionStorage|indexedDB/i.test(content), false, file);
    assert.equal(/\/api\//.test(content), false, file);
  }
});

test('TodayView renders cleanly via real React renderToStaticMarkup SSR with and without review props', () => {
  const cwd = path.resolve(process.cwd());
  const script = String.raw`
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const STUB_URL = 'virtual:pustakflow-css-module';
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.module.css')) {
      return { url: STUB_URL, format: 'module', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === STUB_URL) {
      return {
        format: 'module',
        source: 'export default new Proxy({}, { get: (_, prop) => String(prop) });',
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const { TodayView } = await import('./components/today/index.ts');
const { DAY_MS, createReviewCard, recallStats } = await import('./lib/recall/index.ts');
const BASE = Date.UTC(2026, 11, 26, 9, 0, 0);
const NOW = BASE + DAY_MS;
const entry = {
  id: 'doc-1',
  hash: 'h1',
  title: 'Thermodynamics Primer',
  kind: 'PDF',
  created: BASE,
  count: 40,
  position: { page: 12, offset: 0.4 },
};
const card = createReviewCard({
  questionId: 'q1',
  prompt: 'Heat flows from ___ to ___.',
  answer: 'hot to cold',
  evidence: { blockId: 'b1', quote: 'Heat flows from hot to cold.', start: 0, end: 28 },
  documentId: 'doc-1',
  page: 12,
  revision: 'rev-1',
}, BASE);

const legacyHtml = renderToStaticMarkup(React.createElement(TodayView, {
  ready: true,
  guest: false,
  unavailable: false,
  entries: [entry],
  mastery: [],
  blocks: [],
  lastOpenedId: 'doc-1',
  onImport: () => {},
  onResume: () => {},
  onPlan: () => {},
  onTutorial: () => {},
}));
assert.equal(/Recall review/i.test(legacyHtml), false);
assert.equal(/due card/i.test(legacyHtml), false);

const extendedHtml = renderToStaticMarkup(React.createElement(TodayView, {
  ready: true,
  guest: false,
  unavailable: false,
  entries: [entry],
  mastery: [],
  blocks: [],
  lastOpenedId: 'doc-1',
  reviewCards: [card],
  recallStats: recallStats([card], NOW),
  now: NOW,
  onImport: () => {},
  onResume: () => {},
  onPlan: () => {},
  onTutorial: () => {},
}));
assert.match(extendedHtml, /Recall review/);
assert.match(extendedHtml, /No delayed recall attempts yet/);
assert.match(extendedHtml, /Heat flows from ___ to ___\./);
assert.equal(extendedHtml.includes('hot to cold'), false);
console.log('TODAY_SSR_OK');
`;
  const output = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd,
    encoding: 'utf8',
  });
  assert.match(output, /TODAY_SSR_OK/);
});
