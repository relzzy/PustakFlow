# Reader Check Suite (CHE-24)

Repeatable regression checks and QA matrix for the PustakFlow reader across phones, keyboard, themes, and difficult documents (repeated phrases, multi-column PDFs, OCR divergence, long notes, Kannada/Hindi combining marks, and hostile passages).

## Run automated regression tests

```bash
npm test
# or only CHE-24 regression suites:
node --conditions=react-server --import tsx --test tests/reader-regression*.test.ts
```

All fixtures live under `tests/fixtures/reader-regression/` and contain **original synthetic text only**.

## Run the reader check script

Static CSS/source checks (works offline, zero extra packages):

```bash
node scripts/reader-check/check.mjs
```

With a running production server (plus optional Playwright emulation if `playwright` is already installed):

```bash
npm run build
npm run start -- --port 3104
# in another terminal:
node scripts/reader-check/check.mjs --url http://127.0.0.1:3104
# machine-readable output:
node scripts/reader-check/check.mjs --url http://127.0.0.1:3104 --json
```

If Playwright/Chromium is not installed, `check.mjs` reports the emulated matrix as `NOT_RUN` rather than installing packages or fabricating results.

## Record physical device & tester runs

Update [matrix.md](./matrix.md) only after executing actual checks on the listed device class. Keep **Emulated**, **Physical Android**, **Physical iOS**, **Physical Tablet**, and **Consenting tester study** rows strictly separated, and keep tester identifiers redacted (`T1`–`T5`).
