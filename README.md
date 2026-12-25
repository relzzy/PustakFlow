# PustakFlow

PustakFlow is a local-first reading and study app for PDF, UTF-8 TXT and pasted text. Documents stay in the browser in IndexedDB. Optional Sarvam AI integrations add scanned-page text extraction and verified explanations of selected passages.

## Requirements

- Node.js 22.13 or newer
- npm

## Install and run

```sh
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Keep using the same browser profile and origin. Different ports, `localhost` and `127.0.0.1` have separate libraries.

`npm ci` runs `postinstall`, which copies the matching PDF.js worker, fonts, character maps, colour profiles, WASM and licences into `public/pdfjs`. If install scripts are disabled, run `npm run postinstall` once.

## Features

- **Library** — Import PDF or UTF-8 TXT by picker or drop, or paste notes. Duplicate checks use file bytes. Rename, search, confirmed removal and temporary reading work. IndexedDB v1 separates metadata, content, pages and answers. Removal deletes related records atomically.
- **Reader** — PDF **Original** renders one physical page at a time with a locally bundled PDF.js worker, range reads, a selectable text layer, zoom, page jump and real internal outline links. **Reading** reflows page text with the existing appearance controls. Background extraction runs sequentially, pauses and resumes from stored pages. Raw source, reflow, corrections and OCR remain separate. Bookmarks, notes and reading positions persist; **Show source** jumps to the original page or excerpt.
- **Scans** — Image-only or difficult pages can be sent to Sarvam Document AI Parse after an explicit confirmation sheet. The app previews one to three page images, discloses retention, sends neutral filenames with idempotency keys, binds polling to a session cookie and opaque ticket, and reads direct JSON results without downloading or expanding ZIP files. Partial failures leave previous text intact.
- **Study panel** — Previews bounded text before sending. **Explain selection**, **Explain this page** and **Explain this section** call Sarvam chat only on explicit request. Answers must quote a supplied block; quotes are verified against the source with reversible whitespace normalisation. One correction attempt is allowed. Successful answers are cached by document, source revision, selection, model and prompt version, and corrections invalidate affected answers. Simultaneous identical requests are deduplicated.
- **Privacy** — No account or cloud sync. Clearing site data deletes the library. Only explicitly confirmed pages or selections leave the browser. Sarvam credentials are server-only. Production builds disable paid routes.

## Optional Sarvam configuration

Local reading requires no credentials.

1. Copy `.env.example` to `.env.local` if it does not exist.
2. Set `SARVAM_API_KEY` in `.env.local` only.
3. Leave `SARVAM_MODEL` at its default `deepseekv4.1-flash-1214`, or set another supported Sarvam V2 chat model such as `sarvam-105b`.
4. Restart the development server.

`.env.local` is ignored by Git. Never put keys in `NEXT_PUBLIC_*` variables, client code, logs or screenshots. `.env.example` contains empty credential fields and safe defaults.

`PUSTAKFLOW_REQUEST_LIMIT` defaults to `4194304` bytes (4 MiB) for local OCR requests. Lower it when the local host imposes a smaller request limit. Sarvam Parse accepts larger requests.

### Sarvam integration notes

- **Document AI Parse** — `POST /doc-ai/v1/job/parse` with `output_format=json`, followed by status polling and `GET /doc-ai/v1/job/<job_id>/results`. The app sends only rasterized JPEG page images with neutral filenames. [Sarvam Document AI retains uploads and results for 45 days by default](https://docs.sarvam.ai/doc-ai/resources/data-retention). Local removal cannot delete those copies. Cancellation stops local work; already submitted requests may still finish and incur charges.
- **Chat completions** — `POST /v2/chat/completions` with structured JSON output. Limits are 3,200 UTF-16 code units across 24 blocks, 650 output tokens per attempt and one correction attempt. A verified quote identifies the source location, not factual correctness; check explanations for accuracy.
- **Local safeguards** — Paid routes are restricted to same-origin loopback development. In-process ceilings are two concurrent requests, 50 requests per minute and 20 OCR page submissions or chat attempts per hour. Restarts reset counters and pending job ownership. Production builds disable paid routes. Public use needs durable abuse and spend controls.

## Technologies

- Next.js 16 (App Router), React 19 and TypeScript
- Tailwind CSS 4
- `pdfjs-dist` 5 with a locally bundled worker
- `idb` / browser IndexedDB
- `zod` for request and response validation
- Sarvam Document AI Parse and Chat Completions V2
- `node:test`, `tsx` and `fake-indexeddb` for isolated tests

## Development commands

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start -- -H 127.0.0.1 -p 3017
```

Provider mocks run only in isolated tests. The production preview disables paid Sarvam routes by design.

## Project documentation

- [Design system](DESIGN.md)
- [Verification and progress notes](PROGRESS.md)
- [Agent and collaboration rules](AGENTS.md)

## Limits

Layout interpretation is heuristic; review complex columns, equations and tables against **Original**. Corrected or ambiguous quotes can fall back to a page and excerpt. Encrypted PDFs require an unlocked copy. Browser quotas, a 100 MiB PDF cap and a 2 MiB text cap apply. Job ownership and rate counters are local to the server process. See [PROGRESS.md](PROGRESS.md) for verified coverage and known limitations.
