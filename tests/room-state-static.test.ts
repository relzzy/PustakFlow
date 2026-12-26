import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const MODULE_DIR = path.resolve(process.cwd(), 'lib/room-state');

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

test('lib/room-state stays pure and transport-independent', () => {
  const files = listTsFiles(MODULE_DIR);
  assert.ok(files.length >= 4, 'expected modular files under lib/room-state');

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
