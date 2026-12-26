# Progress notes

## Adult Product Release Audit (CHE-43 · 26 December 2026 · base `a5a9e27`)

- **Approver / Monitoring owner:** Relzzy (no automatic activation or production change; metadata-only logs, zero document content or keys).
- **Dependency hygiene:** `npm audit --omit=dev` → **0 vulnerabilities** (`info/low/moderate/high/critical: 0`).
- **Supabase (`pustakflow-dev`, `ap-south-1`):** All 4 migrations applied and verified via rolled-back RLS checks: `accounts_schema` (`RLS_ALL_PASSED`), `usage_limits` (`USAGE_RPC_ALL_PASSED`), `rooms_schema` (`ROOMS_RLS_ALL_PASSED`), and `progress_sync_schema` (`PROGRESS_SYNC_RLS_ALL_PASSED`).
- **Independent disable / feature switches (all risky surfaces OFF by default):**
  - Paid Sarvam routes: `PUSTAKFLOW_DISABLE_PAID=1` (immediate kill switch)
  - Bounded Smriti follow-ups: `SMRITI_FOLLOWUP_ENABLED=true` (off → `503`)
  - Opt-in allowlisted progress sync: `PUSTAKFLOW_SYNC_ENABLED=1` (off → `503`)
  - Invite-only adult Live Rooms: `PUSTAKFLOW_ROOMS_ENABLED=1` (off → quiet placeholder & `503`; hidden from `components/masthead.tsx` while **`ROOMS_PILOT_DECISION === 'HOLD'`**)
  - Cloud personalization for minors: enforced `false` by Postgres CHECK constraint pending review
  - Managed school cohorts (`CHE-44`): permanently gated OFF pending safety/guardian approval
- **CHE-39 accessibility & copy integration:** `LiveRegion`, `MotionPreferenceNote`, and `getCopy()` wired into `PrivacyHost`; `auditReleaseReadiness()` verifies 100% `en`/`kn`/`hi` parity and Paper & Night contrast targets. Per-screen host follow-ups remain tracked in `INTERFACE_COPY_AUDIT` (including `CHE-24` reader polish items).
- **Rollback:** Set `PUSTAKFLOW_DISABLE_PAID=1`, unset any feature env flag independently, redeploy prior `main` SHA, and (if needed) drop `CHE-32` tables per the rollback header in `supabase/migrations/20261226000004_progress_sync_schema.sql`.
- **Unrun manual checks (must pass before any adult pilot `GO` or production expansion):**
  - Physical phone selection-handle QA (iOS Safari / Android Chrome) across `en`/`kn`/`hi`
  - Live Google OAuth two-tab session isolation walkthrough (`A → sign out → B → guest`)
  - Live two-client Supabase Realtime Rooms + ban-while-connected moderation drill
  - Live provider-outage / 429 quota-exhaustion rehearsal against staging Sarvam key

---

## Phase 2 & Release Audit (26 December 2026 · `main` at `737cd87`)

- **Live deployment:** [https://pustak-flow.vercel.app](https://pustak-flow.vercel.app) (**READY** on Vercel production)
  - Smoke check (`HTTP 200`): `/`, `/today`, `/profile`, `/study-plan`, `/auth`, `/read`
  - `GET /api/availability` → `{"model":"deepseekv4.1-flash-1214","maxBytes":4194304,"hosted":true}` (`HTTP 200`)
- **Automated checks (verified cleanly on `737cd87`):**
  - `npm test`: **325/325 passed** (7 `todo`, 0 failed)
  - `npm run typecheck`: passed
  - `npm run lint`: passed (0 errors, 0 warnings)
  - `npm run build`: passed (24/24 static/dynamic pages, 11 API routes, `/auth*`, `proxy.ts`)
- **Supabase (`pustakflow-dev`, `ap-south-1`):**
  - Applied `accounts_schema` (`CHE-13`), `usage_limits` (`CHE-23`), and `rooms_schema` (`CHE-37`) migrations.
  - Live rolled-back transactional verification passed: `RLS_ALL_PASSED`, `USAGE_RPC_ALL_PASSED`, and `ROOMS_RLS_ALL_PASSED`.
  - Security advisor reported **0 warnings/errors** (2 expected `INFO` notices for intentionally policy-free `service_role`-only usage tables).
- **Shipped modules merged to `main`:**
  - Accounts, OAuth & per-account IndexedDB isolation (`CHE-13`, PR #21), learning-path picker & nationwide Indian curriculum catalog (`CHE-15` PR #15, `CHE-28` PR #30), interactive `en`/`kn`/`hi` reader tutorial (`CHE-14` PR #27), Today & Profile views (`CHE-16` PR #13, `CHE-17` PR #14), and live wiring (`CHE-18` PR #28).
  - Local recall scheduler & delayed recall stats (`CHE-19` PR #17), offline ReviewSession & shared `projectReviewPlan` (`CHE-21` PR #22), Library polish (`CHE-22` PR #16), Ask Smriti guided & conversation UI (`CHE-20` PR #26, `CHE-29` PR #31), grounded Smriti API (`CHE-26` PR #18), opt-in compare/weekly recap (`CHE-30` PR #33), privacy controls (`CHE-27` PR #25), progress sync allowlist (`CHE-31` PR #36), and end-to-end learning loop (`CHE-25`, PR #39).
  - Hosted Sarvam usage guards & rollback switch (`CHE-23` PR #23), reader regression suite (`CHE-24` PR #24), and gated Rooms/cohort foundations (`CHE-33` #20, `CHE-34` #37, `CHE-35` #19, `CHE-36` #32, `CHE-37` #29, `CHE-38` #34, `CHE-41` #35, `CHE-42` #38).
- **Manual closeout remaining for submission:**
  - Merge parallel integration PRs (`CHE-32`, `CHE-39`, `CHE-40`), then run final release/cohort sign-offs (`CHE-43`, `CHE-44`).
  - Complete Google OAuth live two-tab browser test (`A → sign out → B → guest`).
  - Physical phone selection-handle check (iOS Safari / Android Chrome).
  - Record final 2-minute demo video and submit via the official Sarvam hackathon form.

---

All core phases (**Phase 0 → Phase 5**) are **complete, integrated, and live-verified locally** on 25 December 2026. Remaining: connect live HTTPS hosting (e.g., Vercel) + record the 2-minute submission demo video.

## Phase 3, 4 & 5 Integration (25 December 2026)

- **Quiz & Adaptive Rewrite APIs (`CHE-6`, PR #7)** — Added `lib/quiz.ts`, `lib/server/quiz.ts`, `app/api/quiz/route.ts`, `app/api/adapt/route.ts`, and `tests/quiz-server.test.ts`. Live verified against `deepseekv4.1-flash-1214` (`POST /api/quiz` 2.5s, `POST /api/adapt` 1.5s).
- **Multilingual Voice & Kannada OCR APIs (`CHE-8`, PR #9)** — Added `lib/voice.ts`, `lib/server/speech.ts`, opt-in `responseLimit` in `lib/server/sarvam.ts`, `app/api/{translate,tts,stt}/route.ts`, and `tests/speech-server.test.ts`. All 4 live Kannada checks passed: `sarvam-translate:v1` (1.16s), `bulbul:v3` TTS (1.03s, WAV), `saaras:v4` STT (394ms round-trip), and `doc-ai` Kannada OCR (3.04s).
- **Quiz, Mastery, Adaptive Rewrite & Live Voice Integration (`CHE-7` + `CHE-9` + `CHE-11`)** —
  - Wired `postQuiz`, `postAdapt`, `postTranslate`, `postTts`, and `postTeachBack` in `lib/cloud.ts`.
  - Built `components/quiz/{mastery.ts,quiz-panel.tsx}` with real IndexedDB v2 mastery chips (`Weak` / `Revising` / `Strong`), wrong-answer **Adapt this section** card (tailored explanation, everyday analogy, 1-sentence takeaway, **Listen aloud**, and **Show source**), and atomic persistence (`recordAttempt`, `saveAdaptNote`) feeding `/study-plan`.
  - Upgraded `components/study.tsx` to **3 tabs** (`Explain` · `Visual lesson` · `Quiz`), added one-click `English` / `ಕನ್ನಡ` / `हिन्दी` translation caching on explanations, wired Bulbul **Listen aloud** on explanations, lesson summaries, and adaptive cards, and wired Saaras **Teach it back** voice evaluation with citation re-verification.
  - Centered narrow vertical flowcharts symmetrically inside the wide desktop drawer (`135.5px` balanced margins).
  - Updated `README.md` with full architecture diagram, all 5 Sarvam integrations, env vars, and deployment guide.
- **Checks** — `npm run lint` (0 errors, 0 warnings), `npm run typecheck`, `npm test` (**46/46 passing**), and `npm run build` (all 9 dynamic API routes compiled).
- **Live Browser E2E Verification (`http://127.0.0.1:3000`)** — Zero console errors, zero hydration errors:
  - `Explain` → **`ಕನ್ನಡ`** translation (`HTTP 200`, `POST /api/translate`) rendered cleanly with **Listen aloud** & **Teach it back**.
  - `Visual lesson` → symmetrically centered React Flow flowchart, warm Paper canvas, direct node clicks, auto-hydrated IndexedDB cache, **Show source** amber highlight.
  - `Quiz` → `POST /api/quiz` (`HTTP 200`) → answered Q1 wrong → clay **`0% (Weak)`** chip appeared → **`Adapt this section`** (`HTTP 200`, `POST /api/adapt`) rendered warm amber tailored explanation + coffee-cup analogy + takeaway + **Listen aloud** + **Show source**.
  - `/study-plan` → showed **`1 weak concept prioritized`** and placed **`Revise: Direction of spontaneous heat flow`** as **Block #1** on Today's schedule.

### 2-Minute Hackathon Demo Script

1. **0:00–0:20 (Hook):** Show warm Kindle-like Library (`Paper` theme), paste or open a textbook passage/PDF.
2. **0:20–0:45 (Visual Lesson):** Open Study panel → **Visual lesson** → click a flowchart node directly → click **Show source** to watch the exact line highlight in warm amber.
3. **0:45–1:15 (Adaptive Hero Moment):** Switch to **Quiz** → generate 3 Qs → **answer one wrong** → point at the red `Weak` mastery chip → click **Adapt this section** → show the tailored explanation + analogy + takeaway + **Show source**.
4. **1:15–1:40 (Indian Language & Voice):** Switch to **Explain** → click **`ಕನ್ನಡ`** (live `sarvam-translate:v1`) → tap **Listen aloud** (`bulbul:v3`) → point out **Teach it back** (`saaras:v4`).
5. **1:40–2:00 (Dynamic Plan & Close):** Open **`/study-plan`** → show the exact missed quiz concept prioritized as **Block #1** → toggle **My exam is tomorrow** → flash **Night** theme. Tagline: *PustakFlow — Read. Understand. Remember.*

---

# Phase 2 progress (25 December 2026)

- **Shared contract (`CHE-2`, PR #1)** — Added `lib/lesson.ts` (strict Zod + Sarvam `strict: true` JSON Schema, pure graph & citation validators, `lessonCacheKey`), `tests/lesson-schema.test.ts`, and UI-only `@xyflow/react` `^13.1.0`.
- **Sarvam lesson API (`CHE-3`, PR #5)** — Added `lib/server/lesson.ts`, `app/api/lesson/route.ts`, and `tests/lesson-server.test.ts`. Live verified against `deepseekv4.1-flash-1214` with `max_tokens: 2400` (`200 OK`, 4.3s, 3 sections, 4 terms, 1 table, 1 eq, 5-node / 4-edge flowchart on first attempt).
- **Benchmark** — Live 1-call comparison confirmed `deepseekv4.1-flash-1214` (13/13 verbatim quotes) outperforms `sarvam-105b` (3/9 verbatim quotes) for source-grounded lesson generation; `deepseekv4.1-flash-1214` remains default.
- **Interactive lesson UI (`CHE-4`, PR #2)** — Added `components/lesson/{layout,diagram,lesson-view,lesson-panel}.tsx`, segmented `Explain` / `Visual lesson` tabs in `components/study.tsx`, Paper/Night React Flow styles in `app/reader.css`, and pure layout tests (`tests/lesson-ui.test.ts`).
- **IndexedDB v2 & wiring (`CHE-5`, PR #6 + diagram polish)** — Upgraded `lib/repository.ts` to IndexedDB v2 (`lessons`, `attempts`, `mastery` stores with atomic `erase()` and correction/OCR invalidation), added `postLesson()` in `lib/cloud.ts`, wired live generation + auto cache hydration in `Study`, and fixed React Flow `light-dark()` background bleed in Paper mode + direct node clicks (`nodrag nopan` + `onNodeClick`) + viewport padding.
- **Parallel progress merged on `main`** — Production-safe hosted guards & stateless HMAC-SHA256 OCR tickets (`CHE-10`, PR #3), deterministic `/study-plan` with `"My exam is tomorrow"` mode & live `listMastery()` hook (`CHE-11`, PR #4), and reusable Bulbul TTS / Saaras STT Teach-back UI (`CHE-9`).
- **Checks on `main` (`21a92ea` + `che-5-diagram-polish`)** — Passed `npm run lint` (0 errors, 0 warnings), `npm run typecheck`, `npm test` (35/35), and `npm run build`. Live browser E2E verified Library → Paste → Reader → real Sarvam Visual Lesson → node detail & **Show source** amber highlight → `/study-plan` → Night theme with zero console or hydration errors.

---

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
