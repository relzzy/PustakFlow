import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const MODULE_DIR = path.resolve(process.cwd(), 'lib/cohort-safety');
const FIXTURE_DIR = path.resolve(process.cwd(), 'tests/fixtures/cohort-safety');

function listTsFiles(dir: string): string[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) return listTsFiles(fullPath);
      return entry.name.endsWith('.ts') || entry.name.endsWith('.tsx') ? [fullPath] : [];
    })
    .sort();
}

test('lib/cohort-safety stays pure, transport-independent, and makes zero legal certification claims', () => {
  const files = listTsFiles(MODULE_DIR);
  assert.ok(files.length >= 4, 'expected modular files under lib/cohort-safety');

  const forbiddenPatterns: readonly { label: string; pattern: RegExp }[] = [
    { label: 'supabase import/reference', pattern: /supabase/i },
    { label: 'localStorage access', pattern: /\blocalStorage\b/ },
    { label: 'sessionStorage access', pattern: /\bsessionStorage\b/ },
    { label: 'indexedDB access', pattern: /\bindexedDB\b/i },
    { label: 'react import', pattern: /from\s+['"]react['"]/ },
    { label: 'next import', pattern: /from\s+['"]next(?:\/[^'"]*)?['"]/ },
    { label: 'server-only import', pattern: /from\s+['"]server-only['"]/ },
    { label: 'lib/server import', pattern: /from\s+['"][^'"]*server\// },
    { label: 'node builtin import', pattern: /from\s+['"]node:/ },
    { label: 'network fetch call', pattern: /\bfetch\s*\(/ },
    { label: 'XMLHttpRequest usage', pattern: /\bXMLHttpRequest\b/ },
    { label: 'WebSocket usage', pattern: /\bWebSocket\b/ },
    { label: 'DPDP certification claim', pattern: /\bdpdp[\s-]+certified\b/i },
    { label: 'COPPA certification claim', pattern: /\bcoppa[\s-]+certified\b/i },
    { label: 'legally compliant claim', pattern: /\blegally\s+compliant\b/i },
    { label: 'school chat launch authorization claim', pattern: /\bauthorized\s+to\s+(?:open|launch)\s+school\s+chat\b/i },
  ];

  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const rel = path.relative(process.cwd(), file);
    for (const check of forbiddenPatterns) {
      assert.equal(
        check.pattern.test(source),
        false,
        `${rel} must not contain ${check.label}`,
      );
    }
  }
});

test('synthetic cohort-safety fixtures contain zero real email domains or phone-like PII', () => {
  const files = listTsFiles(FIXTURE_DIR);
  assert.ok(files.length >= 1, 'expected synthetic fixture file');

  const realPiiPatterns: readonly { label: string; pattern: RegExp }[] = [
    { label: 'real consumer email domain', pattern: /@(?:gmail|yahoo|outlook|hotmail|proton|icloud)\./i },
    { label: 'non-invalid email domain', pattern: /[a-z0-9._%+-]+@(?!example\.invalid\b)[a-z0-9.-]+\.[a-z]{2,}/i },
    { label: 'real Indian mobile range (98/97/96/99/8/7/6)', pattern: /(?:\+?91[\s-]?)?[6-9][1-9]\d{8}\b/ },
  ];

  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const rel = path.relative(process.cwd(), file);
    for (const check of realPiiPatterns) {
      assert.equal(
        check.pattern.test(source),
        false,
        `${rel} must not contain ${check.label}`,
      );
    }
  }
});
