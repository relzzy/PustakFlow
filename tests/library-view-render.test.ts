import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

/**
 * Runs SSR `renderToStaticMarkup` checks in a clean Node child process without
 * `--conditions=react-server` so React client hooks resolve normally, using an
 * inline CSS-module stub hook (zero extra packages).
 */
function runRenderChecks(): string {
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

const { LibraryView } = await import('./components/library-view/index.ts');

function assertNoNestedInteractive(html, label) {
  const tagRegex = /<(\/?)(button|a)\b[^>]*>/gi;
  const stack = [];
  let match;
  while ((match = tagRegex.exec(html)) !== null) {
    const isClose = match[1] === '/';
    const tag = match[2].toLowerCase();
    const isSelfClosing = match[0].endsWith('/>');
    if (isClose) {
      assert.equal(stack.pop(), tag, label + ': mismatched </' + tag + '>');
    } else if (!isSelfClosing) {
      assert.equal(
        stack.length,
        0,
        label + ': nested <' + tag + '> inside <' + stack[stack.length - 1] + '>',
      );
      stack.push(tag);
    }
  }
  assert.equal(stack.length, 0, label + ': unclosed interactive tags ' + stack.join(','));
}

const noop = () => {};
const baseProps = {
  ready: true,
  scope: 'device',
  unavailable: false,
  storageFull: false,
  entries: [],
  lessons: [],
  onOpen: noop,
  onImport: noop,
  onOpenLesson: noop,
  onRemove: noop,
};

const entries = [
  {
    id: 'doc-1',
    hash: 'h1',
    title: 'Thermodynamics & Heat Transfer',
    kind: 'PDF',
    created: Date.UTC(2026, 11, 10),
    count: 80,
    position: { page: 20, offset: 0.25 },
    excerpt: 'Heat flows spontaneously from warmer to cooler bodies.',
  },
  {
    id: 'doc-2',
    hash: 'h2',
    title: 'ಭೌತಶಾಸ್ತ್ರ ಮತ್ತು ರಸಾಯನಶಾಸ್ತ್ರದ ಅತ್ಯಂತ ದೀರ್ಘವಾದ ಅಧ್ಯಾಯ ಶೀರ್ಷಿಕೆ ಪರೀಕ್ಷೆಗಾಗಿ ಇಲ್ಲಿ ನೀಡಲಾಗಿದೆ',
    kind: 'PDF',
    created: Date.UTC(2026, 11, 20),
    count: 35,
    excerpt: 'ಕನ್ನಡ ಭಾಷೆಯ ಪಠ್ಯದ ಉದಾಹರಣೆ.',
  },
  {
    id: 'doc-3',
    hash: 'h3',
    title: 'Quick Notes',
    kind: 'Notes',
    created: Date.UTC(2026, 11, 22),
    count: 10,
    position: { page: 5, offset: 40 },
    excerpt: 'Keep formulas crisp.',
    temporary: true,
  },
];

const lessons = [
  {
    id: 'l-1',
    docId: 'doc-1',
    title: 'Carnot Cycle Overview',
    page: 20,
    mode: 'visual',
    language: 'en',
    updatedAt: Date.UTC(2026, 11, 23),
    nodeCount: 5,
  },
  {
    id: 'l-stale',
    docId: 'gone',
    title: 'Stale deleted book lesson',
    mode: 'exam',
    language: 'hi',
  },
];

// 1. Loading state
const loadingHtml = renderToStaticMarkup(React.createElement(LibraryView, { ...baseProps, ready: false }));
assert.match(loadingHtml, /aria-busy="true"/);
assert.match(loadingHtml, /Opening your library/);
assert.doesNotMatch(loadingHtml, /Stored only on this device/);
assert.doesNotMatch(loadingHtml, /Sarvam/);
assertNoNestedInteractive(loadingHtml, 'loading');

// 2. Truly empty library (device & temporary + alerts)
const emptyDeviceHtml = renderToStaticMarkup(React.createElement(LibraryView, baseProps));
assert.match(emptyDeviceHtml, /What would you like to read\?/);
assert.match(emptyDeviceHtml, /Add document/);
assert.doesNotMatch(emptyDeviceHtml, /Stored only on this device/);
assert.doesNotMatch(emptyDeviceHtml, /Sarvam/);
assertNoNestedInteractive(emptyDeviceHtml, 'empty-device');

const emptyTempHtml = renderToStaticMarkup(
  React.createElement(LibraryView, { ...baseProps, scope: 'temporary', unavailable: true, storageFull: true }),
);
assert.match(emptyTempHtml, /Temporary mode/);
assert.match(emptyTempHtml, /Storage unavailable/);
assert.match(emptyTempHtml, /Storage is full/);
assert.match(emptyTempHtml, /role="alert"/);
assertNoNestedInteractive(emptyTempHtml, 'empty-temp-alerts');

// 3. Populated state with valid lastOpenedId, Notes, missing file, pending removal & error
const populatedHtml = renderToStaticMarkup(
  React.createElement(LibraryView, {
    ...baseProps,
    entries,
    lessons,
    lastOpenedId: 'doc-1',
    missingFileIds: ['doc-2'],
    removingId: 'doc-3',
    removeError: { docId: 'doc-1', message: 'Quota lock interrupted deletion.' },
  }),
);
assert.match(populatedHtml, /Resume reading/);
assert.match(populatedHtml, /Last opened/);
assert.match(populatedHtml, /25%/);
assert.match(populatedHtml, /Missing file/);
assert.match(populatedHtml, /Recover file/);
assert.match(populatedHtml, /Removing…/);
assert.match(populatedHtml, /Quota lock interrupted deletion\./);
assert.match(populatedHtml, /Retry/);
assert.match(populatedHtml, /Dismiss/);
assert.match(populatedHtml, /Carnot Cycle Overview/);
assert.doesNotMatch(populatedHtml, /Stale deleted book lesson/);
assert.doesNotMatch(populatedHtml, /50%/); // Notes must NEVER display fake 50%
assert.doesNotMatch(populatedHtml, /Last read/i);
assert.match(populatedHtml, /type="search"/);
assertNoNestedInteractive(populatedHtml, 'populated');

// 4. Invalid lastOpenedId omits Resume card and never labels created as last opened/read
const invalidLastHtml = renderToStaticMarkup(
  React.createElement(LibraryView, { ...baseProps, entries, lessons, lastOpenedId: 'does-not-exist' }),
);
assert.doesNotMatch(invalidLastHtml, /Resume reading/);
assert.doesNotMatch(invalidLastHtml, /Last opened/);
assert.doesNotMatch(invalidLastHtml, /Last read/i);
assert.match(invalidLastHtml, /Added /);
assertNoNestedInteractive(invalidLastHtml, 'invalid-last');

// 5. Filtered-empty state with clear button & unmatched removeError top banner
const filteredEmptyHtml = renderToStaticMarkup(
  React.createElement(LibraryView, {
    ...baseProps,
    entries,
    lessons,
    initialQuery: 'ज़्यादातर-नहीं-मिलता',
    removeError: { docId: 'doc-1', message: 'Permission denied' },
  }),
);
assert.match(filteredEmptyHtml, /No matching documents or lessons/);
assert.match(filteredEmptyHtml, /Clear search/);
assert.match(filteredEmptyHtml, /Could not remove document\./);
assert.match(filteredEmptyHtml, /Permission denied/);
assertNoNestedInteractive(filteredEmptyHtml, 'filtered-empty');

// 6. Large list (150 entries) windowing
const manyEntries = Array.from({ length: 150 }, (_, i) => ({
  id: 'm-' + i,
  hash: 'mh-' + i,
  title: 'Volume ' + i,
  kind: 'PDF',
  created: Date.UTC(2026, 0, 1) + i * 1000,
  count: 50,
}));
const largeHtml = renderToStaticMarkup(
  React.createElement(LibraryView, { ...baseProps, entries: manyEntries }),
);
assert.match(largeHtml, /Show more documents \(126 remaining\)/);
assert.match(largeHtml, /Show all \(150\)/);
assertNoNestedInteractive(largeHtml, 'large-list');

console.log('ALL_RENDER_CHECKS_PASSED');
`;

  return execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

test('LibraryView SSR render checks cover all states, Indic titles, privacy alerts, removal states, and no nested interactive tags', () => {
  const output = runRenderChecks();
  assert.match(output, /ALL_RENDER_CHECKS_PASSED/);
});
