#!/usr/bin/env node
/**
 * Repeatable reader QA check script (CHE-24).
 *
 * - Runs static CSS/source checks with zero external dependencies.
 * - Optionally probes a running server (--url http://127.0.0.1:3104).
 * - Optionally runs Playwright viewport & theme emulation if `playwright`
 *   is already installed in the environment (never installs packages).
 *
 * Usage:
 *   node scripts/reader-check/check.mjs
 *   node scripts/reader-check/check.mjs --url http://127.0.0.1:3104
 *   node scripts/reader-check/check.mjs --url http://127.0.0.1:3104 --json
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const jsonMode = args.includes('--json');
const urlFlag = args.indexOf('--url');
const baseUrl = urlFlag >= 0 ? args[urlFlag + 1] : undefined;

const VIEWPORTS = [
  { name: 'phone-narrow', width: 320, height: 568 },
  { name: 'phone-standard', width: 390, height: 844 },
  { name: 'phone-large', width: 430, height: 932 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1280, height: 800 },
];
const THEMES = ['paper', 'night'];

const repoRoot = resolve(import.meta.dirname, '..', '..');
const read = (rel) => readFileSync(resolve(repoRoot, rel), 'utf8');

function runStaticChecks() {
  const readerCss = read('app/reader.css');
  const pdfCss = read('app/pdf.css');
  const globalsCss = read('app/globals.css');
  const layoutTs = read('components/lesson/layout.ts');
  const toolbarTsx = read('components/reader-toolbar.tsx');

  const findings = [];

  const shellH = Number(readerCss.match(/\.pf-node-shell\s*\{[^}]*height:\s*(\d+)px;/)?.[1] ?? 0);
  const layoutH = Number(layoutTs.match(/export const NODE_HEIGHT = (\d+);/)?.[1] ?? 0);
  const fontRem = Number(readerCss.match(/\.pf-node\s*\{[^}]*font:\s*\d+\s+([\d.]+)rem\/([\d.]+)/)?.[1] ?? 0);
  const lineH = Number(readerCss.match(/\.pf-node\s*\{[^}]*font:\s*\d+\s+([\d.]+)rem\/([\d.]+)/)?.[2] ?? 0);
  const padY = Number(readerCss.match(/\.pf-node\s*\{[^}]*padding:\s*(\d+)px/)?.[1] ?? 0);
  const needed3Line = Math.ceil(3 * fontRem * 16 * lineH + padY * 2 + 4);
  findings.push({
    id: 'css-node-height',
    status: needed3Line > shellH ? 'KNOWN_ISSUE' : 'PASS',
    detail: `.pf-node-shell=${shellH}px, NODE_HEIGHT=${layoutH}px, 3-line selected budget≈${needed3Line}px`,
  });

  const narrowPdfBtn = pdfCss.match(/@media \(max-width: 25rem\)[\s\S]*?\.pdf-tools \.icon-button\s*\{\s*min-width:\s*(\d+)px;/);
  const narrowReaderBtn = readerCss.match(/@media \(max-width: 23rem\)[\s\S]*?\.reader-tools \.icon-button\s*\{\s*min-width:\s*(\d+)px;/);
  const segMinH = pdfCss.match(/\.pdf-tools \.segments button\s*\{\s*font-weight:\s*600;\s*min-height:\s*(\d+)px;/);
  const minFound = Math.min(
    Number(narrowPdfBtn?.[1] ?? 44),
    Number(narrowReaderBtn?.[1] ?? 44),
    Number(segMinH?.[1] ?? 44),
  );
  findings.push({
    id: 'css-touch-targets',
    status: minFound < 44 ? 'KNOWN_ISSUE' : 'PASS',
    detail: `pdf<=25rem icon min-width=${narrowPdfBtn?.[1] ?? 'n/a'}px, reader<=23rem icon min-width=${narrowReaderBtn?.[1] ?? 'n/a'}px, segments min-height=${segMinH?.[1] ?? 'n/a'}px`,
  });

  const focusDockGuarded = /\{!studying && \(!focus \|\| selection \|\| showingSource\) && \(/.test(toolbarTsx);
  const focusScrollPadMissing = /\.pdf-reader:not\(\.focused\) \.pdf-scroll/.test(pdfCss);
  findings.push({
    id: 'focus-dock-visibility',
    status: focusDockGuarded || focusScrollPadMissing ? 'KNOWN_ISSUE' : 'PASS',
    detail: `dock hidden without selection in focus=${focusDockGuarded}; scroll bottom padding skipped in focus=${focusScrollPadMissing}`,
  });

  const hasPaperAndNight = globalsCss.includes(':root {') && globalsCss.includes(":root[data-theme='night']");
  findings.push({
    id: 'theme-tokens',
    status: hasPaperAndNight ? 'PASS' : 'FAIL',
    detail: hasPaperAndNight ? 'Paper and Night CSS custom properties present' : 'Missing theme token block',
  });

  return findings;
}

async function runHttpSmoke(url) {
  const routes = ['/', '/read'];
  const results = [];
  for (const route of routes) {
    const target = new URL(route, url).toString();
    try {
      const res = await fetch(target, { signal: AbortSignal.timeout(5000) });
      const body = await res.text();
      results.push({
        route,
        url: target,
        status: res.status === 200 ? 'PASS' : 'FAIL',
        httpStatus: res.status,
        hasHtml: body.includes('<!DOCTYPE html>') || body.includes('<html'),
        bytes: body.length,
      });
    } catch (err) {
      results.push({
        route,
        url: target,
        status: 'NOT_RUN',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return results;
}

async function runPlaywrightEmulation(url) {
  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    return {
      status: 'NOT_RUN',
      reason: 'Playwright is not installed in this environment (emulation matrix not run).',
      matrix: VIEWPORTS.flatMap((vp) =>
        THEMES.map((theme) => ({
          viewport: `${vp.width}x${vp.height} (${vp.name})`,
          theme,
          status: 'Not run',
        })),
      ),
    };
  }

  const browser = await playwright.chromium.launch({ headless: true });
  const matrix = [];
  try {
    for (const vp of VIEWPORTS) {
      for (const theme of THEMES) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          colorScheme: theme === 'night' ? 'dark' : 'light',
        });
        const page = await context.newPage();
        await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });
        await page.evaluate((t) => {
          document.documentElement.dataset.theme = t;
        }, theme);
        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
          overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
          title: document.title,
        }));
        matrix.push({
          viewport: `${vp.width}x${vp.height} (${vp.name})`,
          theme,
          status: metrics.overflowX ? 'FAIL' : 'PASS',
          overflowX: metrics.overflowX,
          scrollWidth: metrics.scrollWidth,
          innerWidth: metrics.innerWidth,
        });
        await context.close();
      }
    }
    return { status: 'RUN', matrix };
  } finally {
    await browser.close();
  }
}

async function main() {
  const report = {
    checkedAt: new Date().toISOString(),
    staticChecks: runStaticChecks(),
    httpSmoke: baseUrl ? await runHttpSmoke(baseUrl) : [{ status: 'NOT_RUN', reason: 'No --url supplied' }],
    emulation: baseUrl
      ? await runPlaywrightEmulation(baseUrl)
      : { status: 'NOT_RUN', reason: 'No --url supplied', matrix: [] },
    physicalDevices: {
      androidChrome: 'Not run',
      iosSafari: 'Not run',
      tablet: 'Not run',
    },
    testerStudy30s: {
      status: 'Not run',
      target: '4/5 unassisted consenting testers, 0 wrong-source sends',
    },
  };

  if (jsonMode) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log('=== PustakFlow CHE-24 Reader Check ===');
  console.log('\n[Static CSS / Source Checks]');
  for (const c of report.staticChecks) {
    console.log(`- ${c.id}: ${c.status} (${c.detail})`);
  }

  console.log('\n[HTTP Smoke Check]');
  for (const s of report.httpSmoke) {
    console.log(`- ${s.route ?? 'server'}: ${s.status} ${s.httpStatus ? `HTTP ${s.httpStatus} (${s.bytes}B)` : s.reason ?? s.detail ?? ''}`);
  }

  console.log('\n[Emulated Viewport/Theme Matrix]');
  if (report.emulation.status !== 'RUN') {
    console.log(`- NOT_RUN: ${report.emulation.reason}`);
  } else {
    for (const row of report.emulation.matrix) {
      console.log(`- ${row.viewport} [${row.theme}]: ${row.status} (scroll=${row.scrollWidth}/${row.innerWidth})`);
    }
  }

  console.log('\n[Physical Devices & Study]');
  console.log('- Android Chrome (physical): Not run');
  console.log('- iOS Safari (physical): Not run');
  console.log('- Tablet (physical): Not run');
  console.log('- 30-second unassisted preview study: Not run (target: 4/5, 0 wrong-source sends)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
