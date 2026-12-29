import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

function runLegalRenderChecks(): string {
  const script = String.raw`
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const CSS_STUB_URL = 'virtual:pustakflow-legal-css';
const LINK_STUB_URL = 'virtual:pustakflow-next-link';
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('.css')) {
      return { url: CSS_STUB_URL, format: 'module', shortCircuit: true };
    }
    if (specifier === 'next/link') {
      return { url: LINK_STUB_URL, format: 'module', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === CSS_STUB_URL) {
      return { format: 'module', source: 'export default {};', shortCircuit: true };
    }
    if (url === LINK_STUB_URL) {
      return {
        format: 'module',
        source:
          "import React from 'react'; export default function Link({ href, children, ...props }) { return React.createElement('a', { ...props, href: String(href) }, children); }",
        shortCircuit: true,
      };
    }
    return nextLoad(url, context);
  },
});

const unwrapDefault = (mod) =>
  typeof mod.default === 'function' ? mod.default : mod.default.default;

const PrivacyPage = unwrapDefault(await import('./app/privacy/page.tsx'));
const TermsPage = unwrapDefault(await import('./app/terms/page.tsx'));
const CookiesPage = unwrapDefault(await import('./app/cookies/page.tsx'));
const { LegalLinks } = await import('./components/legal-links.tsx');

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
  assert.equal(stack.length, 0, label + ': unclosed interactive tags');
}

function assertHonestAndClean(html, label) {
  const fakeCert = /\b(DPDP|GDPR|HIPAA|SOC\s*2|ISO\s*27001|CCPA)\s+(certified|compliant|accredited|audited)\b/i;
  assert.equal(fakeCert.test(html), false, label + ': must not claim formal legal certification');

  assertNoNestedInteractive(html, label);
}

function assertContact(html, label) {
  const emails = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
  assert.deepEqual([...new Set(emails)], ['relzzy63@gmail.com'], label + ': public contact');
  assert.ok(html.includes('href="mailto:relzzy63@gmail.com">relzzy63@gmail.com</a>'));
}

const privacyHtml = renderToStaticMarkup(React.createElement(PrivacyPage));
assertHonestAndClean(privacyHtml, 'privacy');
assertContact(privacyHtml, 'privacy');
assert.match(privacyHtml, /Privacy Policy/);
assert.match(privacyHtml, /December 29, 2026/);
assert.match(privacyHtml, /owner-scoped cloud storage/i);
assert.match(privacyHtml, /local cache/i);
assert.match(privacyHtml, /Sarvam AI/);
assert.match(privacyHtml, /pseudonymous/i);
assert.match(privacyHtml, /DPDP Act/);
assert.match(privacyHtml, /2023/);
assert.match(privacyHtml, /export/i);
assert.match(privacyHtml, /delete|deletion/i);
assert.match(privacyHtml, /school pilot/i);
assert.match(privacyHtml, /href="\/"/);
assert.match(privacyHtml, /href="\/terms"/);
assert.match(privacyHtml, /href="\/cookies"/);
assert.match(privacyHtml, /Back to PustakFlow/);
assert.match(privacyHtml, /In short/);
assert.match(privacyHtml, /Information Technology Rules/);
assert.match(privacyHtml, /never pooled/i);

const termsHtml = renderToStaticMarkup(React.createElement(TermsPage));
assertHonestAndClean(termsHtml, 'terms');
assertContact(termsHtml, 'terms');
assert.match(termsHtml, /Terms of Service/);
assert.match(termsHtml, /December 29, 2026/);
assert.match(termsHtml, /Document Upload &amp; AI Processing License/);
assert.match(termsHtml, /retain full ownership/i);
assert.match(termsHtml, /read, index, extract text/i);
assert.match(termsHtml, /summarize, diagram/i);
assert.match(termsHtml, /explain, translate/i);
assert.match(termsHtml, /quiz/i);
assert.match(termsHtml, /without requiring repeated per-action permission prompts/i);
assert.match(termsHtml, /Live Rooms/);
assert.match(termsHtml, /as is/i);
assert.match(termsHtml, /hackathon/i);
assert.match(termsHtml, /Limitation of liability/i);
assert.match(termsHtml, /href="\/privacy"/);
assert.match(termsHtml, /href="\/cookies"/);
assert.match(termsHtml, /In short/);

const cookiesHtml = renderToStaticMarkup(React.createElement(CookiesPage));
assertHonestAndClean(cookiesHtml, 'cookies');
assertContact(cookiesHtml, 'cookies');
assert.match(cookiesHtml, /Cookie &amp; Local Storage Policy/);
assert.match(cookiesHtml, /December 29, 2026/);
assert.match(cookiesHtml, /sb-\*-auth-token/);
assert.match(cookiesHtml, /IndexedDB/);
assert.match(cookiesHtml, /localStorage/);
assert.match(cookiesHtml, /pustakflow\.active-scope/);
assert.match(cookiesHtml, /pustakflow\.recall\.v1/);
assert.match(cookiesHtml, /zero advertising cookies/i);
assert.match(cookiesHtml, /zero cross-site tracking cookies/i);
assert.match(cookiesHtml, /How to clear cookies/i);
assert.match(cookiesHtml, /href="\/privacy"/);
assert.match(cookiesHtml, /In short/);
assert.match(cookiesHtml, /href="\/terms"/);

const linksHtml = renderToStaticMarkup(React.createElement(LegalLinks, { current: 'terms' }));
assertHonestAndClean(linksHtml, 'legal-links');
assert.match(linksHtml, /Privacy Policy/);
assert.match(linksHtml, /Terms of Service/);
assert.match(linksHtml, /Cookie Policy/);
assert.match(linksHtml, /href="\/privacy"/);
assert.match(linksHtml, /aria-current="page"[^>]*href="\/terms"|href="\/terms"[^>]*aria-current="page"/);
assert.match(linksHtml, /href="\/cookies"/);

console.log('LEGAL_SSR_OK');
`;
  return execFileSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], {
    cwd: ROOT,
    encoding: 'utf8',
  });
}

test('legal pages (/privacy, /terms, /cookies) and LegalLinks render cleanly with required disclosures', () => {
  const out = runLegalRenderChecks();
  assert.equal(out.trim(), 'LEGAL_SSR_OK');
});

test('app/legal.css follows editorial, theme, motion, and print craft rules', () => {
  const css = fs.readFileSync(path.join(ROOT, 'app/legal.css'), 'utf8');
  assert.equal(/transition\s*:\s*all\b/i.test(css), false, 'Must not use transition: all');
  assert.equal(css.includes('prefers-reduced-motion: reduce'), true, 'Must honor reduced motion');
  assert.equal(
    css.includes('@media (hover: hover) and (pointer: fine)'),
    true,
    'Must guard hover styles for touch devices',
  );
  assert.equal(css.includes('@media print'), true, 'Must include print styles');
  assert.match(css, /66ch/, 'Must constrain prose measure to 60–68ch');
  assert.equal(css.includes('var(--canvas)'), true, 'Must reuse app theme tokens');
  assert.equal(css.includes('var(--literary)'), true, 'Must reuse literary serif token');
  assert.equal(css.includes('var(--tools)'), true, 'Must reuse tools sans token');
  assert.equal(/linear-gradient|radial-gradient/i.test(css), false, 'Must avoid decorative gradients');
});
