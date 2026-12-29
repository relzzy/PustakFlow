import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '..');
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf8');

const readerCss = read('app/reader.css');
const pdfCss = read('app/pdf.css');
const globalsCss = read('app/globals.css');
const toolbarTsx = read('components/reader-toolbar.tsx');
const pdfReaderTsx = read('components/pdf-reader.tsx');
const touchTs = read('components/use-touch-selection.ts');
const layoutTs = read('components/lesson/layout.ts');

function parseHex(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  assert.equal(clean.length, 6, `Expected 6-digit hex color, got ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

function extractTokens(css: string, selectorStart: string): Record<string, string> {
  const idx = css.indexOf(selectorStart);
  assert.ok(idx >= 0, `Missing block ${selectorStart}`);
  const open = css.indexOf('{', idx);
  const close = css.indexOf('}', open);
  const body = css.slice(open + 1, close);
  const tokens: Record<string, string> = {};
  for (const m of body.matchAll(/(--[a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens[m[1]] = m[2];
  }
  return tokens;
}

test('Paper and Night themes maintain WCAG AA contrast on core reading tokens', () => {
  const paper = extractTokens(globalsCss, ':root {');
  const night = extractTokens(globalsCss, ":root[data-theme='night']");

  for (const [theme, tokens] of [
    ['paper', paper],
    ['night', night],
  ] as const) {
    assert.ok(
      contrastRatio(tokens['--ink'], tokens['--sheet']) >= 7,
      `${theme}: --ink on --sheet should exceed AAA (7:1)`,
    );
    assert.ok(
      contrastRatio(tokens['--muted'], tokens['--sheet']) >= 4.5,
      `${theme}: --muted on --sheet must meet AA (4.5:1)`,
    );
    assert.ok(
      contrastRatio(tokens['--primary'], tokens['--sheet']) >= 4.5,
      `${theme}: --primary on --sheet must meet AA (4.5:1)`,
    );
    assert.ok(
      contrastRatio(tokens['--on-primary'], tokens['--primary']) >= 4.5,
      `${theme}: --on-primary on --primary must meet AA (4.5:1)`,
    );
    assert.ok(
      contrastRatio(tokens['--clay'], tokens['--sheet']) >= 4.5,
      `${theme}: --clay on --sheet must meet AA (4.5:1)`,
    );
  }
});

test('PR #12 CSS audit: .pf-node-shell fixed 64px height clips 3-line labels with padding and border', () => {
  const shellMatch = readerCss.match(/\.pf-node-shell\s*\{[^}]*height:\s*(\d+)px;/);
  assert.ok(shellMatch, '.pf-node-shell height rule missing');
  const shellHeight = Number(shellMatch[1]);

  const nodeMatch = readerCss.match(
    /\.pf-node\s*\{[^}]*padding:\s*(\d+)px\s+(\d+)px;[^}]*font:\s*\d+\s+([\d.]+)rem\/([\d.]+)/,
  );
  assert.ok(nodeMatch, '.pf-node typography/padding rule missing');
  const padY = Number(nodeMatch[1]);
  const fontSizePx = Number(nodeMatch[3]) * 16;
  const lineHeight = Number(nodeMatch[4]);

  const clampMatch = readerCss.match(/\.diagram-block \.pf-node span\s*\{[^}]*-webkit-line-clamp:\s*(\d+);/);
  assert.ok(clampMatch, '3-line clamp rule missing');
  const lines = Number(clampMatch[1]);

  const layoutHeightMatch = layoutTs.match(/export const NODE_HEIGHT = (\d+);/);
  assert.ok(layoutHeightMatch, 'NODE_HEIGHT constant missing');
  assert.equal(Number(layoutHeightMatch[1]), shellHeight);

  // Selected node border is 2px top + 2px bottom = 4px.
  const requiredFor3Lines = Math.ceil(lines * fontSizePx * lineHeight + padY * 2 + 4);
  assert.equal(shellHeight, 64);
  assert.ok(
    requiredFor3Lines > shellHeight,
    `Expected PR #12 height deficit characterization: needs ~${requiredFor3Lines}px vs ${shellHeight}px`,
  );
});

test('PR #12 CSS audit: focus mode dock visibility and scroll padding gap', () => {
  // Focus mode unmounts the reading dock when there is no selection and not showingSource.
  assert.match(toolbarTsx, /\{!studying && \(!focus \|\| selection \|\| showingSource\) && \(/);

  // PDF reader keeps reader-bar hidden in focus mode and reserves padding-bottom only when :not(.focused).
  assert.match(
    pdfCss,
    /\.pdf-reader\.focused \.pdf-tools,\s*\.pdf-reader\.focused \.pdf-status,\s*\.pdf-reader\.focused \.reader-bar\s*\{\s*display:\s*none;\s*\}/,
  );
  assert.match(
    pdfCss,
    /\.pdf-reader:not\(\.focused\) \.pdf-scroll\s*\{\s*padding-bottom:\s*calc\(88px \+ env\(safe-area-inset-bottom\)\);\s*\}/,
  );
  assert.match(
    readerCss,
    /\.focused \.reader-bar,\s*\.focused \.mark-track\s*\{\s*visibility:\s*hidden;\s*position:\s*relative;\s*\}/,
  );
});

test('PR #12 CSS audit: narrow touch target rules below 44px minimum', () => {
  // Document every selector that drops below the 44x44px touch target floor.
  assert.match(pdfCss, /@media \(max-width: 25rem\)[\s\S]*?\.pdf-tools \.icon-button\s*\{\s*min-width:\s*36px;/);
  assert.match(pdfCss, /@media \(max-width: 25rem\)[\s\S]*?\.page-jump input\s*\{\s*width:\s*34px;/);
  assert.match(pdfCss, /\.pdf-tools \.segments button\s*\{\s*font-weight:\s*600;\s*min-height:\s*38px;/);
  assert.match(pdfCss, /\.pdf-status button\s*\{\s*margin-block:\s*0;\s*min-height:\s*42px;/);
  assert.match(readerCss, /@media \(max-width: 23rem\)[\s\S]*?\.reader-tools \.icon-button\s*\{\s*min-width:\s*36px;/);
  assert.match(readerCss, /\.lesson-chip\s*\{\s*min-height:\s*36px;/);
});

test('PR #12 reader source audits: ReaderToolbar key remount, double danda, and touch slice window', () => {
  // Remounting ReaderToolbar when mode/page/revision/zoom changes resets study panel state.
  assert.match(pdfReaderTsx, /<ReaderToolbar\s+key=\{\[n, mode, text\?\.revision, zoom\]\.join\('-'\)\}/);
  // Sentence regex in PDFReader misses double danda (॥).
  assert.match(pdfReaderTsx, /\[\.!\?।\]/);
  assert.doesNotMatch(pdfReaderTsx, /\[\.!\?।॥\]/);
  // Touch selection slices +/-600 UTF-16 code units without grapheme boundary check.
  assert.match(touchTs, /node\.data\.slice\(left, offset \+ 600\)/);
  assert.match(touchTs, /new Intl\.Segmenter\(undefined, \{ granularity: 'sentence' \}\)/);
});

test.todo('Increase .pf-node-shell / NODE_HEIGHT (or allow auto height) so 3-line Indic labels never clip');
test.todo('Add bottom scroll padding when .reading-dock is visible inside .pdf-reader.focused');
test.todo('Restore >= 44px touch targets for pdf-tools icon-buttons, segments, page-jump, and reader-tools <= 25rem/23rem');
test.todo('Preserve ReaderToolbar study panel state when jumping to a citation on another page or switching mode');

test('QA-09: .passage-options reserves non-shrinking 4-digit number column with nowrap', () => {
  const firstSpan = readerCss.match(/\.passage-options button span:first-child\s*\{([^}]*)\}/);
  assert.ok(firstSpan, '.passage-options button span:first-child rule missing');
  assert.match(firstSpan[1], /flex:\s*0 0 auto/);
  assert.match(firstSpan[1], /white-space:\s*nowrap/);
  assert.match(firstSpan[1], /min-width:\s*4\.5ch/);
  assert.match(firstSpan[1], /tabular-nums/);

  const lastSpan = readerCss.match(/\.passage-options button span:last-child\s*\{([^}]*)\}/);
  assert.ok(lastSpan, '.passage-options button span:last-child rule missing');
  assert.match(lastSpan[1], /min-width:\s*0/);
  assert.match(lastSpan[1], /overflow-wrap:\s*anywhere/);
});

test('QA-10: LearningPathPicker suppresses "No matches" when shortcuts exist', () => {
  const pickerTsx = read('components/learning-paths/learning-path-picker.tsx');
  assert.match(pickerTsx, /filtered\.length === 0 \?\s*\(\s*shortcuts\.length > 0 \?/);
  assert.match(pickerTsx, /lp\.noAdditionalOptionsMatch/);
});
