# CHE-24 Redacted QA & Device Matrix

> **Honesty policy:** Unrun environments, physical devices, and consenting tester sessions are marked **`Not run`**. Never backfill results without an actual recorded session. All fixtures are original synthetic passages with zero personal or copyrighted documents.

- **Branch:** `che-24-mobile-proof`
- **Base commit:** `f13e1e45d4bb08a12adb186ee7c4c1150355f65e` (includes merged PR #12 / `CHE-12`)
- **Automated suite:** `tests/reader-regression-selection.test.ts` + `tests/reader-regression-css.test.ts`
- **Check runner:** `node scripts/reader-check/check.mjs`

---

## 1. Automated & Static Verification (No Browser Required)

| Check | Scope | Paper | Night | Result | Notes |
| --- | --- | --- | --- | --- | --- |
| Repeated PDF phrases (whitespace reflow) | `mapTextRange`, `passageFor`, `verifyQuote` | N/A | N/A | Pass | Round-trips occurrence 2 accurately |
| Repeated phrase in single block | `locate`, `verifyQuote` | N/A | N/A | Known issue (characterized) | `verifyQuote` does not require `hit.unique`; returns 1st match |
| NBSP / tabs / CRLF normalization | `normalize`, `mapTextRange` | N/A | N/A | Pass | Collapses `\s` cleanly |
| Soft hyphen (`U+00AD`) / ZWSP (`U+200B`) | `mapTextRange` | N/A | N/A | Pass (safe reject) | Never guesses wrong offsets; unmodified unique substring still maps |
| OCR / correction divergence | `mapTextRange` | N/A | N/A | Pass (zero wrong-source) | Rejects edited quotes, garbled scans, duplicates after OCR edits |
| Multi-column PDF layout | `extract` | N/A | N/A | Pass | Sets `uncertain: true` (phones default to `Original`) |
| Scanned empty PDF page | `extract`, `passageFor` | N/A | N/A | Pass | Returns empty blocks and clear user error |
| Equation / list / `।` / `॥` boundaries | `extract`, `pdf-reader.tsx` | N/A | N/A | Known issue (characterized) | `।` (U+0964) preserved; `॥` (U+0965) missed |
| Notes CRLF / headings / >3,200 chars / >24 blocks | `paragraphChoices`, `selectedParts`, `passageFor` | N/A | N/A | Pass | Surrogate pairs back off safely at 900 / 3,200 |
| Kannada & Hindi combining marks / ZWJ / ZWNJ | `version`, `passageFor`, `verifyQuote`, `validateLessonRequest` | N/A | N/A | Pass | Exact offsets preserved for in-range quotes |
| Long spaceless Kannada / Hindi (900 / 3,200) | `paragraphChoices`, `passageFor` | N/A | N/A | Known issue (characterized) | Slices inside grapheme clusters (`Intl.Segmenter` needed); Notes chunks also get distinct `s<start>-b0` IDs and stay split in `selectedParts` |
| Hostile / untrusted passages | `verifyLessonPayload` | N/A | N/A | Pass | Rejects fabricated quotes & spoofed `blockId`s |
| Core theme WCAG contrast tokens | `app/globals.css` | Pass | Pass | Pass | All tested foreground/background pairs meet AA/AAA |
| Diagram node box height vs 3-line clamp | `app/reader.css`, `layout.ts` | N/A | N/A | Known issue (characterized) | Fixed `64px` vs `~78px` needed (3 lines + padding + border) |
| Narrow touch targets (`<= 25rem` / `<= 23rem`) | `app/pdf.css`, `app/reader.css` | N/A | N/A | Known issue (characterized) | Drops to `36px`/`38px`/`40px`/`42px`/`34px` (< 44px floor) |
| Focus mode dock & scroll bottom padding | `reader-toolbar.tsx`, `app/pdf.css` | N/A | N/A | Known issue (characterized) | Dock hidden without selection; `.pdf-scroll` lacks bottom pad in focus |
| `ReaderToolbar` `key` remount on mode/page/zoom | `components/pdf-reader.tsx` | N/A | N/A | Known issue (characterized) | Resets study panel / Back-to-study state when `key` changes |
| HTTP smoke check (`next start --port 3104`) | `/`, `/read` | N/A | N/A | Pass | Both returned HTTP 200 (`13077B` HTML); server stopped cleanly |

---

## 2. Emulated Browser Matrix (Playwright / Headless — SEPARATE from Physical Devices)

| Viewport | Width | Theme | Keyboard | Focus mode | Source return | Zoom | Network loss | Scan consent | Status |
| --- | ---: | --- | --- | --- | --- | --- | --- | --- | --- |
| Phone narrow | 320 | Paper | Not run | Not run | Not run | Not run | Not run | Not run | Not run (no Chromium/Playwright) |
| Phone narrow | 320 | Night | Not run | Not run | Not run | Not run | Not run | Not run | Not run (no Chromium/Playwright) |
| Phone standard | 390 | Paper | Not run | Not run | Not run | Not run | Not run | Not run | Not run (no Chromium/Playwright) |
| Phone standard | 390 | Night | Not run | Not run | Not run | Not run | Not run | Not run | Not run (no Chromium/Playwright) |
| Phone large | 430 | Paper | Not run | Not run | Not run | Not run | Not run | Not run | Not run (no Chromium/Playwright) |
| Phone large | 430 | Night | Not run | Not run | Not run | Not run | Not run | Not run | Not run (no Chromium/Playwright) |
| Tablet | 768 | Paper | Not run | Not run | Not run | Not run | Not run | Not run | Not run (no Chromium/Playwright) |
| Tablet | 768 | Night | Not run | Not run | Not run | Not run | Not run | Not run | Not run (no Chromium/Playwright) |
| Desktop | 1280 | Paper | Not run | Not run | Not run | Not run | Not run | Not run | Not run (no Chromium/Playwright) |
| Desktop | 1280 | Night | Not run | Not run | Not run | Not run | Not run | Not run | Not run (no Chromium/Playwright) |

---

## 3. Physical Device Matrix (Real Hardware Only — SEPARATE from Emulation)

| Device class | OS / Browser | Widths tested | Themes | Screen reader | Focus mode | Source return | Zoom (200%) | Network loss | Scan consent | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Desktop keyboard | Linux/macOS/Windows | 1280 | Paper & Night | NVDA / VoiceOver: Not run | Not run | Not run | Not run | Not run | Not run | Not run |
| Physical Android | Android Chrome | 360–412 | Paper & Night | TalkBack: Not run | Not run | Not run | Not run | Not run | Not run | Not run |
| Physical iOS | iPhone Safari | 390–430 | Paper & Night | VoiceOver: Not run | Not run | Not run | Not run | Not run | Not run | Not run |
| Physical Tablet | iPadOS Safari / Android Chrome | 768–1024 | Paper & Night | VoiceOver / TalkBack: Not run | Not run | Not run | Not run | Not run | Not run | Not run |

### Checklists per physical run
- **Desktop keyboard:** Tab order through `.reader-bar`, `.pdf-tools`, `.reading-dock`, Study drawer, Escape exits focus mode & drawer, focus restores to trigger button, `ArrowLeft`/`ArrowRight` page jump only when no dialog/menu/input/selection is active.
- **Screen readers:** Announced scope (`Selected text` / `Page N` / `Current section`), `aria-pressed` states on Original/Reading and diagram node chips, `role="alert"` on truncation/OCR errors, `role="status"` on selection changes.
- **Focus mode:** Enter/exit focus mode via button & Escape; verify whether user can open Study without leaving focus mode; verify bottom scroll padding when dock appears with a selection.
- **Source return:** Click `Show source` from Diagram node, Explain, and Quiz; confirm highlight lands on the exact occurrence or safely refuses; confirm `Back to study` returns to same node/tab/scroll position (note `ReaderToolbar` `key` remount finding on page/mode change).
- **Zoom:** Browser 200% zoom and PDF zoom (`0.5×`–`3×`); verify no horizontal clipping of toolbar/dock or unreadable `.pf-node` labels (Kannada/Hindi included).
- **Network loss:** Toggle offline/airplane mode during `Extract` or `Study` request; verify clear error message, no fabricated lesson, no lost local reading position or saved correction.
- **Scan consent:** Open `Extract text` dialog; verify retention notice (45 days, removing local copy does not delete at Sarvam), language selector (`indic`, `en-IN`, `kn-IN`, `hi-IN`), and zero upload before clicking `Send page(s)`.

---

## 4. Unassisted 30-Second Preview Protocol (Redacted)

- **Target:** ≥ **4 / 5** consenting testers complete the task unassisted within 30 seconds, with **0 wrong-source sends**.
- **Prompt given to tester (do NOT coach):** "Open this synthetic document, select one passage you want to understand, and open a preview of exactly what would be sent before requesting anything."
- **Stop condition:** Tester confirms the highlighted/previewed text matches their intended passage (or cancels if unsure).

| Redacted ID | Device class | Theme | Script | Completed ≤ 30s? | Wrong-source send? | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| T1 | Not run | Not run | Not run | Not run | Not run | — |
| T2 | Not run | Not run | Not run | Not run | Not run | — |
| T3 | Not run | Not run | Not run | Not run | Not run | — |
| T4 | Not run | Not run | Not run | Not run | Not run | — |
| T5 | Not run | Not run | Not run | Not run | Not run | — |

**Summary:** `0 / 5 completed (Not run)` · `Wrong-source sends: Not run`
