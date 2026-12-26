import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { Fragment, isValidElement, type ReactElement, type ReactNode } from 'react';
import {
  DAY_MS,
  createReviewCard,
  recallStats,
  type ReviewCard,
  type ReviewQuestionInput,
} from '@/lib/recall';
import type {
  ReviewResultIntent,
  ReviewSessionProps,
} from '@/components/review-session';
import { longHindiTitle, longKannadaTitle } from './fixtures/today/fixtures';

const BASE = Date.UTC(2026, 11, 26, 9, 0, 0);
const DUE_NOW = BASE + DAY_MS;

const cssStub = new Proxy(
  {},
  { get: (_, prop) => (prop === '__esModule' ? true : String(prop)) },
);
const cssModuleStub = { __esModule: true, default: cssStub };
const iconStub = new Proxy({}, { get: () => () => null });

type ModuleLoader = {
  _load: (request: string, parent: NodeModule | null, isMain: boolean) => unknown;
};

const moduleLoader = Module as unknown as ModuleLoader;
const originalLoad = moduleLoader._load;

let ReviewSession: (props: ReviewSessionProps) => ReactElement;
let formatUtcDate: (timestamp: number) => string;

// Lightweight hook runner for direct functional rendering without jsdom.
let hookStates: unknown[] = [];
let hookCursor = 0;

function withStateReset<T>(fn: () => T): T {
  hookStates = [];
  hookCursor = 0;
  return fn();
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

  const mod = await import('@/components/review-session');
  ReviewSession = mod.ReviewSession as (props: ReviewSessionProps) => ReactElement;
  formatUtcDate = mod.formatUtcDate;
});

after(() => {
  moduleLoader._load = originalLoad;
});

function makeCard(overrides: Partial<ReviewQuestionInput> = {}, createdAt = BASE): ReviewCard {
  return createReviewCard(
    {
      questionId: 'q1',
      prompt: 'Heat flows spontaneously from ___ to ___ bodies.',
      answer: 'hotter to colder',
      evidence: {
        blockId: 'p12-b0',
        quote: 'Heat flows spontaneously from a hotter body to a colder body.',
        start: 0,
        end: 64,
      },
      documentId: 'doc-pdf-1',
      page: 12,
      revision: 'rev-1',
      ...overrides,
    },
    createdAt,
  );
}

function escapeAttr(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
}

function expandTree(node: ReactNode): ReactNode {
  if (node === null || node === undefined || typeof node === 'boolean') return null;
  if (typeof node === 'string' || typeof node === 'number') return node;
  if (Array.isArray(node)) return node.map(expandTree);
  if (!isValidElement(node)) return null;

  const el = node as ReactElement<Record<string, unknown>>;
  if (el.type === Fragment) return expandTree(el.props.children as ReactNode);
  if (typeof el.type === 'function') {
    const fn = el.type as (props: Record<string, unknown>) => ReactNode;
    return expandTree(fn(el.props));
  }
  if (typeof el.type !== 'string') return null;
  return { ...el, props: { ...el.props, children: expandTree(el.props.children as ReactNode) } };
}

function renderHtml(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(renderHtml).join('');
  if (!isValidElement(node)) return '';

  const el = node as ReactElement<Record<string, unknown>>;
  if (typeof el.type !== 'string') return '';
  const attrs = Object.entries(el.props)
    .filter(([key, value]) => {
      if (key === 'children' || key === 'style' || key === 'className' || key === 'onClick' || key === 'onChange') {
        return false;
      }
      return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
    })
    .map(([key, value]) => `${key}="${escapeAttr(String(value))}"`)
    .join(' ');
  const open = attrs ? `<${el.type} ${attrs}>` : `<${el.type}>`;
  return `${open}${renderHtml(el.props.children as ReactNode)}</${el.type}>`;
}

function collectButtons(tree: ReactNode): ReactElement<Record<string, unknown>>[] {
  const buttons: ReactElement<Record<string, unknown>>[] = [];
  function visit(node: ReactNode) {
    if (Array.isArray(node)) {
      for (const child of node) visit(child);
      return;
    }
    if (!isValidElement(node)) return;
    const el = node as ReactElement<Record<string, unknown>>;
    if (el.type === 'button') buttons.push(el);
    visit(el.props.children as ReactNode);
  }
  visit(tree);
  return buttons;
}

function findNestedInteractive(tree: ReactNode): string[] {
  const issues: string[] = [];
  function visit(node: ReactNode, insideInteractive: string | null) {
    if (Array.isArray(node)) {
      for (const child of node) visit(child, insideInteractive);
      return;
    }
    if (!isValidElement(node)) return;
    const el = node as ReactElement<Record<string, unknown>>;
    const tag = typeof el.type === 'string' ? el.type : null;
    const isInteractive = tag === 'button' || tag === 'a' || tag === 'input' || tag === 'textarea';
    if (isInteractive && insideInteractive) {
      issues.push(`${tag} nested inside ${insideInteractive}`);
    }
    visit(el.props.children as ReactNode, isInteractive ? tag : insideInteractive);
  }
  visit(tree, null);
  return issues;
}

function buttonText(el: ReactElement<Record<string, unknown>>): string {
  return renderHtml(el.props.children as ReactNode);
}

test('ReviewSession shows question before reveal and hides answer and quote until revealed', () => {
  const card = makeCard();
  const tree = withStateReset(() =>
    expandTree(
      ReviewSession({
        cards: [card],
        stats: recallStats([card], DUE_NOW),
        documentTitles: { 'doc-pdf-1': 'Thermodynamics Primer' },
        now: DUE_NOW,
        onRecordResult: () => {},
        onOpenSource: () => {},
      }),
    ),
  );

  const html = renderHtml(tree);
  assert.match(html, /Heat flows spontaneously from ___ to ___ bodies\./);
  assert.match(html, /Reveal answer/);
  assert.match(html, /Thermodynamics Primer/);
  assert.match(html, /Page 12/);
  assert.match(html, /rev-1/);
  assert.match(html, /Self-reported/);
  assert.match(html, /Open source/);
  assert.equal(html.includes('hotter to colder'), false);
  assert.equal(html.includes(card.evidence.quote), false);
  // Zero delayed evidence: must NOT show 0% or fabricated percentage
  assert.match(html, /No delayed recall attempts yet/);
  assert.equal(html.includes('0%'), false);
  assert.deepEqual(findNestedInteractive(tree), []);
});

test('ReviewSession reveals answer, quote, draft, and emits exact self-reported intent', () => {
  const card = makeCard();
  const emitted: ReviewResultIntent[] = [];
  const opened: ReviewCard[] = [];

  const tree = withStateReset(() =>
    expandTree(
      ReviewSession({
        cards: [card],
        documentTitles: { 'doc-pdf-1': 'Thermodynamics Primer' },
        now: DUE_NOW,
        defaultRevealed: true,
        defaultDraft: 'warm to cool',
        createAttemptId: (_c, at) => `att-fixed-${at}`,
        onRecordResult: (intent) => emitted.push(intent),
        onOpenSource: (target) => opened.push(target),
      }),
    ),
  );

  const html = renderHtml(tree);
  assert.match(html, /warm to cool/);
  assert.match(html, /hotter to colder/);
  assert.ok(html.includes(card.evidence.quote));
  assert.match(html, /Self-reported recall/);
  assert.match(html, /I got it/);
  assert.match(html, /Missed it/);
  assert.deepEqual(findNestedInteractive(tree), []);

  const buttons = collectButtons(tree);
  const openSourceBtn = buttons.find((b) => buttonText(b).includes('Open source'));
  const gotItBtn = buttons.find((b) => buttonText(b).includes('I got it'));
  assert.ok(openSourceBtn && gotItBtn);

  (openSourceBtn.props.onClick as () => void)();
  (gotItBtn.props.onClick as () => void)();

  assert.equal(opened.length, 1);
  assert.equal(opened[0].id, card.id);
  assert.deepEqual(emitted, [
    {
      cardId: card.id,
      attemptId: `att-fixed-${DUE_NOW}`,
      result: 'correct',
      mode: 'self-reported',
      attemptKind: 'delayed',
      answeredAt: DUE_NOW,
      isRetry: false,
      userAnswer: 'warm to cool',
    },
  ]);
});

test('ReviewSession clearly distinguishes graded mode and displays real nextDueAt from lastFeedback', () => {
  const card = makeCard();
  const nextDueAt = DUE_NOW + 3 * DAY_MS;
  const emitted: ReviewResultIntent[] = [];

  const tree = withStateReset(() =>
    expandTree(
      ReviewSession({
        cards: [card],
        now: DUE_NOW,
        defaultMode: 'graded',
        defaultRevealed: true,
        lastFeedback: {
          cardId: card.id,
          attemptId: 'att-1',
          result: 'correct',
          mode: 'graded',
          attemptKind: 'delayed',
          nextDueAt,
        },
        onRecordResult: (intent) => emitted.push(intent),
      }),
    ),
  );

  const html = renderHtml(tree);
  assert.match(html, /Graded answer/);
  assert.match(html, /Mark correct/);
  assert.match(html, /Mark incorrect/);
  assert.match(html, /Recorded correct \(graded · delayed recall\)/);
  assert.ok(html.includes(formatUtcDate(nextDueAt)));

  const missBtn = collectButtons(tree).find((b) => buttonText(b).includes('Mark incorrect'));
  assert.ok(missBtn);
  (missBtn.props.onClick as () => void)();
  assert.equal(emitted[0].mode, 'graded');
  assert.equal(emitted[0].result, 'incorrect');
  assert.equal(emitted[0].isRetry, false);
});

test('ReviewSession marks early or explicit retry attempts as immediate retries separate from delayed recall', () => {
  const card = makeCard();
  const earlyNow = card.dueAt - 60_000;
  const emitted: ReviewResultIntent[] = [];

  const tree = withStateReset(() =>
    expandTree(
      ReviewSession({
        cards: [card],
        now: earlyNow,
        defaultRevealed: true,
        onRecordResult: (intent) => emitted.push(intent),
      }),
    ),
  );

  const html = renderHtml(tree);
  assert.match(html, /Immediate retry/);
  assert.match(html, /tracked separately from your first delayed answer/);

  const gotItBtn = collectButtons(tree).find((b) => buttonText(b).includes('I got it'));
  assert.ok(gotItBtn);
  (gotItBtn.props.onClick as () => void)();

  assert.equal(emitted[0].attemptKind, 'immediate');
  assert.equal(emitted[0].isRetry, true);
  assert.equal(emitted[0].answeredAt, earlyNow);
});

test('ReviewSession keeps immediate retries separate in stats strip', () => {
  const card = makeCard();
  const tree = withStateReset(() =>
    expandTree(
      ReviewSession({
        cards: [card],
        stats: {
          totalCards: 2,
          dueCards: 1,
          newCards: 1,
          reviewedCards: 1,
          lapsedCards: 0,
          delayedAttempts: 2,
          delayedCorrect: 1,
          firstDelayedCorrect: 1,
          immediateRetries: 3,
          immediateCorrect: 2,
        },
        now: DUE_NOW,
        onRecordResult: () => {},
      }),
    ),
  );

  const html = renderHtml(tree);
  assert.match(html, /1 \/ 2/);
  assert.match(html, /1 \/ 1/);
  assert.match(html, /3<\/strong> immediate retries \(separate\)/);
});

test('ReviewSession renders empty due queue honestly', () => {
  const tree = withStateReset(() =>
    expandTree(
      ReviewSession({
        cards: [],
        stats: recallStats([], DUE_NOW),
        now: DUE_NOW,
        onRecordResult: () => {},
      }),
    ),
  );
  const html = renderHtml(tree);
  assert.match(html, /No review cards are due right now/);
  assert.match(html, /No delayed recall attempts yet/);
  assert.equal(html.includes('0%'), false);
  assert.deepEqual(findNestedInteractive(tree), []);
});

test('ReviewSession handles removed-document, revision-mismatch, and invalid cards without crashing', () => {
  const card = makeCard();
  const dismissed: string[] = [];

  // Removed document
  const removedTree = withStateReset(() =>
    expandTree(
      ReviewSession({
        cards: [card],
        documentTitles: {}, // doc-pdf-1 missing
        now: DUE_NOW,
        defaultRevealed: true,
        onRecordResult: () => {},
        onOpenSource: () => {},
        onDismissStale: (id) => dismissed.push(id),
      }),
    ),
  );
  const removedHtml = renderHtml(removedTree);
  assert.match(removedHtml, /role="alert"/);
  assert.match(removedHtml, /no longer in your library/);
  assert.equal(removedHtml.includes('Open source'), false);
  const removeBtn = collectButtons(removedTree).find((b) => buttonText(b).includes('Remove stale card'));
  assert.ok(removeBtn);
  (removeBtn.props.onClick as () => void)();
  assert.deepEqual(dismissed, [card.id]);

  // Revision mismatch
  const revTree = withStateReset(() =>
    expandTree(
      ReviewSession({
        cards: [card],
        documentTitles: { 'doc-pdf-1': 'Thermodynamics Primer' },
        activeRevisions: { 'doc-pdf-1:12': 'rev-2' },
        now: DUE_NOW,
        onRecordResult: () => {},
        onOpenSource: () => {},
        onDismissStale: (id) => dismissed.push(id),
      }),
    ),
  );
  const revHtml = renderHtml(revTree);
  assert.match(revHtml, /source text changed to rev-2/);
  assert.match(revHtml, /Open source/);
  assert.match(revHtml, /Remove stale card/);

  // Malformed/invalid card
  const broken = { id: 'broken-1', prompt: '', answer: '', documentId: '', page: -1, dueAt: NaN } as unknown as ReviewCard;
  const brokenTree = withStateReset(() =>
    expandTree(
      ReviewSession({
        cards: [broken],
        now: DUE_NOW,
        onRecordResult: () => {},
        onDismissStale: (id) => dismissed.push(id),
      }),
    ),
  );
  const brokenHtml = renderHtml(brokenTree);
  assert.match(brokenHtml, /missing required question or source details/);
  assert.match(brokenHtml, /Remove stale card/);
});

test('ReviewSession keys internal state by scopeKey to prevent account-switch state leakage', () => {
  const card = makeCard();
  const elA = ReviewSession({
    cards: [card],
    scopeKey: 'account-a',
    now: DUE_NOW,
    onRecordResult: () => {},
  });
  const elB = ReviewSession({
    cards: [card],
    scopeKey: 'account-b',
    now: DUE_NOW,
    onRecordResult: () => {},
  });
  assert.notEqual(elA.key, elB.key);
});

test('ReviewSession wraps long Kannada and Hindi prompts with dir="auto"', () => {
  const card = makeCard({
    prompt: `${longKannadaTitle} — ${longHindiTitle}`,
    answer: longHindiTitle,
  });
  const tree = withStateReset(() =>
    expandTree(
      ReviewSession({
        cards: [card],
        now: DUE_NOW,
        defaultRevealed: true,
        onRecordResult: () => {},
      }),
    ),
  );
  const html = renderHtml(tree);
  assert.ok(html.includes(longKannadaTitle));
  assert.ok(html.includes(longHindiTitle));
  assert.match(html, /dir="auto"/);
});

test('ReviewSession source and CSS enforce offline-only behavior, touch targets, theme tokens, and reduced motion', () => {
  const root = path.resolve(process.cwd(), 'components/review-session');
  const tsx = fs.readFileSync(path.join(root, 'review-session.tsx'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'review-session.module.css'), 'utf8');

  assert.equal(/\bfetch\s*\(/.test(tsx), false);
  assert.equal(/supabase/i.test(tsx), false);
  assert.equal(/localStorage|sessionStorage|indexedDB/i.test(tsx), false);
  assert.equal(/\/api\//.test(tsx), false);

  assert.match(css, /min-height:\s*44px/);
  assert.match(css, /min-height:\s*48px/);
  assert.match(css, /var\(--sheet\)/);
  assert.match(css, /var\(--ink\)/);
  assert.match(css, /var\(--primary\)/);
  assert.match(css, /var\(--clay\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /overflow-wrap:\s*anywhere/);
});

test('ReviewSession renders cleanly via real React renderToStaticMarkup SSR', () => {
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

const { ReviewSession } = await import('./components/review-session/index.ts');
const { DAY_MS, createReviewCard, recallStats } = await import('./lib/recall/index.ts');
const BASE = Date.UTC(2026, 11, 26, 9, 0, 0);
const NOW = BASE + DAY_MS;
const card = createReviewCard({
  questionId: 'q-ssr',
  prompt: 'What is thermal equilibrium?',
  answer: 'No net heat flow between bodies at equal temperature.',
  evidence: { blockId: 'b1', quote: 'thermal equilibrium is reached.', start: 0, end: 31 },
  documentId: 'doc-1',
  page: 1,
  revision: 'r1',
}, BASE);

const html = renderToStaticMarkup(React.createElement(ReviewSession, {
  cards: [card],
  stats: recallStats([card], NOW),
  documentTitles: { 'doc-1': 'Thermodynamics' },
  now: NOW,
  onRecordResult: () => {},
  onOpenSource: () => {},
}));

assert.match(html, /What is thermal equilibrium\?/);
assert.match(html, /Reveal answer/);
assert.match(html, /No delayed recall attempts yet/);
assert.equal(html.includes('No net heat flow between bodies'), false);
assert.equal(html.includes('0%'), false);

// Check no nested interactive elements
const tagRegex = /<(\/?)(button|a)\b[^>]*>/gi;
const stack = [];
let match;
while ((match = tagRegex.exec(html)) !== null) {
  const isClose = match[1] === '/';
  const tag = match[2].toLowerCase();
  if (isClose) {
    assert.equal(stack.pop(), tag);
  } else if (!match[0].endsWith('/>')) {
    assert.equal(stack.length, 0, 'nested interactive element: ' + tag);
    stack.push(tag);
  }
}
assert.equal(stack.length, 0);
console.log('SSR_OK');
`;
  const output = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd,
    encoding: 'utf8',
  });
  assert.match(output, /SSR_OK/);
});
