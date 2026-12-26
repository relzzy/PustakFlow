import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  INTERFACE_COPY,
  INTERFACE_COPY_AUDIT,
  INTERFACE_LOCALES,
  SCREEN_NAV_IDS,
  getCopy,
  getLocaleCompletenessReport,
  getNavItemId,
  getScreenCopy,
  interpolateCopy,
  lookupCopy,
  normalizeLocale,
  resolvePluralCategory,
  truncateLabel,
} from '../lib/interface-copy';
import {
  PAPER_NIGHT_CONTRAST_NOTES,
  THEME_TOKENS,
  contrastRatio,
} from '../components/accessibility/contrast';
import { restoreFocusSafely } from '../components/accessibility/focus-return';

const ROOT = path.resolve(import.meta.dirname, '..');

test('locale completeness: en, kn, and hi have identical non-empty keys', () => {
  const report = getLocaleCompletenessReport();
  assert.ok(report.totalKeys >= 120, `Expected comprehensive dictionary, got ${report.totalKeys}`);

  for (const locale of INTERFACE_LOCALES) {
    const entry = report.byLocale[locale];
    assert.deepEqual(entry.missingKeys, [], `Missing keys in ${locale}`);
    assert.deepEqual(entry.extraKeys, [], `Extra keys in ${locale}`);
    assert.deepEqual(entry.emptyKeys, [], `Empty keys in ${locale}`);
    assert.equal(entry.complete, true, `Locale ${locale} is incomplete`);
  }
});

test('script integrity: no accidental Devanagari in Kannada or Kannada in Hindi', () => {
  const devanagari = /[\u0900-\u097F]/;
  const kannada = /[\u0C80-\u0CFF]/;

  const extractStrings = (value: unknown): string[] => {
    if (typeof value === 'string') return [value];
    if (value && typeof value === 'object') {
      return Object.values(value).filter((v): v is string => typeof v === 'string');
    }
    return [];
  };

  for (const [key, value] of Object.entries(INTERFACE_COPY.kn)) {
    for (const s of extractStrings(value)) {
      assert.equal(devanagari.test(s), false, `Found Devanagari in kn.${key}: ${s}`);
    }
  }
  for (const [key, value] of Object.entries(INTERFACE_COPY.hi)) {
    for (const s of extractStrings(value)) {
      assert.equal(kannada.test(s), false, `Found Kannada in hi.${key}: ${s}`);
    }
  }
});

test('normalizeLocale and lookupCopy provide safe fallbacks without throwing', () => {
  assert.equal(normalizeLocale('kn-IN'), 'kn');
  assert.equal(normalizeLocale('hi_IN'), 'hi');
  assert.equal(normalizeLocale('en-GB'), 'en');
  assert.equal(normalizeLocale('fr-FR'), 'en');
  assert.equal(normalizeLocale(''), 'en');
  assert.equal(normalizeLocale(null), 'en');
  assert.equal(normalizeLocale(undefined), 'en');

  const knHit = lookupCopy('nav.library', 'kn-IN');
  assert.equal(knHit.locale, 'kn');
  assert.equal(knHit.fellBack, false);
  assert.equal(knHit.text, 'ಗ್ರಂಥಾಲಯ');

  const unknownLocale = lookupCopy('nav.today', 'ta-IN');
  assert.equal(unknownLocale.locale, 'en');
  assert.equal(unknownLocale.fellBack, true);
  assert.equal(unknownLocale.text, 'Today');

  const unknownKey = lookupCopy('does.not.exist', 'kn');
  assert.equal(unknownKey.fellBack, true);
  assert.equal(unknownKey.text, 'does.not.exist');
  assert.equal(getCopy('does.not.exist', 'hi'), 'does.not.exist');
});

test('pluralization and interpolation work across en, kn, and hi', () => {
  assert.equal(resolvePluralCategory('en', 0), 'zero');
  assert.equal(resolvePluralCategory('en', 1), 'one');
  assert.equal(resolvePluralCategory('en', 5), 'other');
  assert.equal(resolvePluralCategory('kn', 0), 'zero');
  assert.equal(resolvePluralCategory('hi', 1), 'one');

  assert.equal(getCopy('library.bookCount', 'en', { count: 0 }), 'No readings yet');
  assert.equal(getCopy('library.bookCount', 'en', { count: 1 }), '1 reading');
  assert.equal(getCopy('library.bookCount', 'en', { count: 4 }), '4 readings');

  assert.equal(getCopy('today.dueCardCount', 'kn', { count: 0 }), 'ಈಗ ಯಾವುದೇ ಕಾರ್ಡ್ ಬಾಕಿಯಿಲ್ಲ');
  assert.equal(getCopy('today.dueCardCount', 'kn', { count: 3 }), '3 ಪುನರಾವರ್ತನೆ ಕಾರ್ಡ್‌ಗಳು ಬಾಕಿ ಇವೆ');

  assert.equal(getCopy('rooms.unreadCount', 'hi', { count: 1 }), '1 अपठित संदेश');
  assert.equal(getCopy('rooms.slowMode', 'en', { seconds: 15 }), 'Slow mode active · wait 15s');
  assert.equal(interpolateCopy('Added {date}', { date: '26 Dec' }), 'Added 26 Dec');
  assert.equal(interpolateCopy('Context: {label}'), 'Context: {label}');
});

test('truncateLabel preserves Indic grapheme clusters and surrogate pairs', () => {
  const kannada = 'ಕರ್ನಾಟಕ ಪ್ರಕ್ರಿಯೆಗಳು';
  const truncatedKn = truncateLabel(kannada, 5);
  assert.ok(truncatedKn.endsWith('…'));
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const knExpected = Array.from(segmenter.segment(kannada), (s) => s.segment).slice(0, 4).join('');
  assert.equal(truncatedKn, `${knExpected}…`);
  assert.equal(Array.from(segmenter.segment(truncatedKn), (s) => s.segment).length, 5);

  const hindi = 'प्रक्रियाएँ विज्ञान';
  const truncatedHi = truncateLabel(hindi, 4);
  const hiExpected = Array.from(segmenter.segment(hindi), (s) => s.segment).slice(0, 3).join('');
  assert.equal(truncatedHi, `${hiExpected}…`);
  assert.equal(Array.from(segmenter.segment(truncatedHi), (s) => s.segment).length, 4);

  assert.equal(truncateLabel('Short', 20), 'Short');
  assert.equal(truncateLabel('Hello', 0), '');
  assert.equal(truncateLabel('Hello', 1), '…');
});

test('locale-independent IDs and audit cover all 7 screens plus navigation', () => {
  const requiredScreens = [
    'navigation',
    'library',
    'today',
    'profile',
    'studyPlan',
    'reader',
    'smriti',
    'rooms',
  ] as const;

  const ids = requiredScreens.map((screen) => getNavItemId(screen));
  assert.equal(new Set(ids).size, requiredScreens.length);
  for (const screen of requiredScreens) {
    assert.equal(getNavItemId(screen), SCREEN_NAV_IDS[screen]);
    assert.match(getNavItemId(screen), /^pf-[a-z-]+$/);
    const screenDict = getScreenCopy(screen, 'kn');
    assert.ok(Object.keys(screenDict).length >= 5, `Expected keys for ${screen}`);
    const audit = INTERFACE_COPY_AUDIT.find((item) => item.screen === screen);
    assert.ok(audit, `Missing audit entry for ${screen}`);
    assert.ok(audit.hostPaths.length > 0);
    assert.ok(audit.owner.length > 0);
    for (const key of audit.recommendedKeys) {
      assert.equal(lookupCopy(key, 'en').fellBack, false, `Unknown audit key ${key}`);
    }
  }
});

test('Paper and Night tokens match app/globals.css and meet documented WCAG targets', () => {
  const globals = readFileSync(path.join(ROOT, 'app/globals.css'), 'utf8');
  assert.ok(globals.includes(THEME_TOKENS.paper.canvas));
  assert.ok(globals.includes(THEME_TOKENS.paper.ink));
  assert.ok(globals.includes(THEME_TOKENS.night.canvas));
  assert.ok(globals.includes(THEME_TOKENS.night.ink));

  for (const theme of ['paper', 'night'] as const) {
    for (const note of PAPER_NIGHT_CONTRAST_NOTES[theme]) {
      assert.equal(
        note.meetsTarget,
        true,
        `${note.id} failed contrast: ${note.ratio}:1 < ${note.minimumRequired}:1`,
      );
    }
  }

  assert.ok(contrastRatio('#292720', '#fffdf7') >= 12.6);
  assert.ok(contrastRatio('#f0eadb', '#272620') >= 12.6);
});

test('restoreFocusSafely handles detached, disabled, and throwing targets', () => {
  const focused: string[] = [];
  const detached = { isConnected: false, focus: () => focused.push('detached') };
  const disabled = { isConnected: true, disabled: true, focus: () => focused.push('disabled') };
  const throwing = {
    isConnected: true,
    focus: () => {
      throw new Error('cannot focus');
    },
  };
  const valid = { isConnected: true, focus: () => focused.push('valid') };

  assert.equal(restoreFocusSafely(detached, valid), true);
  assert.deepEqual(focused, ['valid']);

  assert.equal(restoreFocusSafely(disabled, valid), true);
  assert.deepEqual(focused, ['valid', 'valid']);

  assert.equal(restoreFocusSafely(throwing, valid), true);
  assert.deepEqual(focused, ['valid', 'valid', 'valid']);

  assert.equal(restoreFocusSafely(detached, disabled), false);
});

test('accessibility primitives render semantic markup across locales and themes', () => {
  const script = `
    import { createRequire } from 'node:module';
    import assert from 'node:assert/strict';
    import React from 'react';
    import { renderToStaticMarkup } from 'react-dom/server';

    const require = createRequire(import.meta.url);
    require.extensions['.css'] = (mod) => {
      const proxy = new Proxy({}, { get: (_, k) => String(k) });
      mod.exports = { __esModule: true, default: proxy };
    };

    const { SafeAreaInset, SrOnly, LiveRegion, MotionPreferenceNote, ContrastSummary } = await import('./components/accessibility/index.ts');

    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(SafeAreaInset, { edges: ['top', 'bottom'] }, React.createElement(SrOnly, null, 'Hidden label')),
        React.createElement(LiveRegion, { politeness: 'polite' }, 'Saved locally'),
        React.createElement(MotionPreferenceNote, { locale: 'kn' }),
        React.createElement(ContrastSummary, { theme: 'night', locale: 'hi' }),
      ),
    );

    assert.ok(html.includes('safeAreaTop'));
    assert.ok(html.includes('safeAreaBottom'));
    assert.ok(html.includes('srOnly'));
    assert.ok(html.includes('role="status"'));
    assert.ok(html.includes('aria-live="polite"'));
    assert.ok(html.includes('lang="kn"'));
    assert.ok(html.includes('data-contrast-theme="night"'));
    assert.ok(html.includes('lang="hi"'));
    assert.ok(!html.includes('undefined'));
    console.log('OK');
  `;

  const out = execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.equal(out.trim(), 'OK');
});
