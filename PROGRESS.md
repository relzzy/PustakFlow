# Phase 1 progress

Phase 1 is complete and verified locally. Live Sarvam checks passed on 25 December 2026 with `SARVAM_MODEL=deepseekv4.1-flash-1214`. Phase 2 has not started.

## Implemented

1. **Library** — Retains the approved artwork, colour tokens and layouts. Imports PDF or UTF-8 TXT by picker or drop, or pasted notes. Duplicate checks use file bytes. IndexedDB v1 separates metadata, content, pages and answers. Rename, search, confirmed removal and temporary reading work. Removal deletes related records atomically. Late writes check the owning document and, for answers, the source revision.
2. **Reader** — Renders one PDF page at a time with a local PDF.js worker, range reads, a selectable text layer, zoom, page jump and real internal outline links. Nearby extraction runs sequentially, pauses and resumes from stored pages. Reading preserves raw source separately from reflow, corrections and OCR. Physical page, printed label, relative position and bookmark are distinct. Notes use text offsets. Pending location recovery covers a reload before IndexedDB commits.
3. **Scans** — Stay readable locally. The confirmation sheet discloses retention and previews one to three page images. Server routes submit Parse jobs with neutral filenames and idempotency keys. A session cookie and opaque ticket protect bounded polling. Direct JSON results avoid ZIP files and arbitrary download URLs. Tags, boxes and reading order are retained. Missing pages leave previous text intact.
4. **Study panel** — Previews bounded text before sending. Structured answers must quote a supplied block. Matching preserves original offsets through whitespace normalisation. One correction attempt is allowed. The panel links to the original page or notes. Caches include source, revision, selection, model and prompt version. Corrections invalidate affected answers. Production paid routes are disabled.

## Verification

### Local checks

- Passed lint, strict typecheck, seven isolated tests and the production build. Exercised both development and production previews in Chromium. Checked client bundles for provider credentials, private adapter code and test strings.
- Imported original temporary Kannada and English notes, TXT, digital PDF, a 650-page PDF and mixed digital/image pages. Confirmed the real page count, selected text, locally bundled production worker, page 12 across modes, bookmarks, font adjustment, keyboard navigation, zoom, outline navigation, correction persistence and source highlighting. Closing and reopening a tab retained the page and relative position.
- Inspected desktop, tablet and phone screenshots in Paper and Night. Reworked wraps, source selection and sheet spacing. Tested 320–1440px widths. Six immediate mark/reload/remove/reload cycles passed in both previews after adding pending-location recovery.
- Exercised cancelled imports, background pause/resume, invalid UTF-8, encrypted and corrupt files, renamed duplicates, search, storage denial, simulated quota exhaustion and deletion from another tab during extraction. Checked that all four stores were clear for the deleted document. Monitored local reading without document-bearing requests.

### Live Sarvam checks

These calls used the real Sarvam API with the server-side key in `.env.local`; no key or provider response was logged.

- **AI explanation** — `POST /api/explain` with a short original English passage returned `200`, a plain-language explanation, an exact supporting quote and block ID `p1-b0` from `deepseekv4.1-flash-1214`. The returned quote matched the supplied block verbatim.
- **Source citation validation** — The live response quote was verified as a substring of the supplied source block. Mocked tests additionally cover wrong quotes, unknown block IDs, one bounded correction attempt and rejection after the retry.
- **Document AI OCR** — Submitted one original 1000×420 JPEG test page through `POST /api/parse` with `language=en-IN` and a deliberately non-neutral upload filename. The server sent `page-1.jpg`; the job completed and `GET /results` returned three ordered blocks with layout tags, reading order and bounding boxes. The page mapped back to physical index 1.
- **Response parsing and error handling** — Live malformed JSON returned `400` and a foreign-origin request returned `403` without reaching Sarvam. Mocked tests cover missing credentials, provider errors, rate limits, oversized input, partial OCR, session ownership and late responses after deletion.
- **Caching and duplicate prevention** — Two simultaneous identical live explanation requests both returned `200` with identical verified answers; the server coalesces in-flight requests by model and passage hash. Client-side answers are cached in IndexedDB by document, page, source revision, selection, model and prompt version, and corrections invalidate affected entries.

### Isolated mocked tests

- Seven tests cover missing credentials, rejected origins, provider errors, wrong quotes, unknown blocks, bounded retry, simultaneous calls, partial OCR, ownership, responses after deletion, quote rejection, cache reuse, correction invalidation and OCR persistence. No test documents or responses ship in the application.

## Known limitations

- Live OCR was verified for one English page only. Kannada/Hindi OCR quality, multi-page partial failures and provider-side 401/402/429 responses were not exercised live to avoid unnecessary credits or invalid-key testing; they are covered by isolated mocks where applicable.
- Layout interpretation is heuristic. Review complex columns, equations and tables against **Original**. Corrected or ambiguous quotes can fall back to a page and excerpt.
- Encrypted PDFs require an unlocked copy. Browser quotas, a 100 MiB PDF cap and a 2 MiB text cap apply.
- Job ownership and rate counters are local to the server process. Restarts reset them. Production builds disable paid routes.
- Testing used Chromium emulation and generated original documents, without physical devices or a corpus of real-world textbooks.

See [README.md](README.md) for setup, privacy, retention and deployment restrictions.
