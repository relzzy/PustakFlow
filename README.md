# PustakFlow

**Read. Understand. Remember.**

An AI-powered, local-first adaptive reading platform built for the **Sarvam Year-End Hackathon 2026** (Track: *Read More Books & Remember*). Open a dense textbook, PDF, or study notes and turn any passage into an interactive visual lesson with clickable flowcharts, source-grounded quizzes, adaptive explanations targeting real mistakes, Kannada/Hindi read-aloud narration, voice teach-back evaluation, offline spaced recall, and an exam-aware study plan.

**Live URL:** [https://pustak-flow.vercel.app](https://pustak-flow.vercel.app)

## Core Loop

1. **Read locally & privately** — PDF, UTF-8 TXT, and pasted notes stay inside browser IndexedDB (`Original` PDF view + reflowable Kindle-like `Reading` mode in warm Paper and Night themes), partitioned per guest or verified Supabase account (`CHE-13`).
2. **Understand visually** — Select text or choose numbered paragraphs (`CHE-12`) to preview exact text before sending. Generate a structured lesson with a clickable `@xyflow/react` diagram, key terms, comparison tables, equations, and verbatim **Show source** highlights.
3. **Quiz, adapt & remember offline** — Take source-grounded MCQs; miss a question and click **Adapt this section** for a simpler explanation, analogy, and takeaway. Save verified questions locally (**Review tomorrow**) and revisit them offline on `/today` and `/study-plan` via the shared `projectReviewPlan()` due projection (`CHE-19`, `CHE-21`, `CHE-25`).
4. **Learn in Indian languages & voice** — Switch explanations to **Kannada** or **Hindi**, listen aloud with **Sarvam Bulbul TTS**, or explain concepts out loud with **Sarvam Saaras STT** teach-back feedback.
5. **Plan around real weaknesses** — `/study-plan` builds a deterministic schedule from imported books, exam date, daily hours, real quiz mastery, and due recall cards (plus a **My exam is tomorrow** sprint mode).
6. **Guided onboarding & optional accounts** — Interactive first-use reader tutorial (`en` / `kn` / `hi`) with skip/resume/replay and local bookmark finish (`CHE-14`). Guest reading always works when Supabase is unconfigured; Google OAuth adds separate per-account spaces and optional profile/learning-path preferences (`CHE-13`, `CHE-15`, `CHE-18`).

## Architecture

```mermaid
flowchart LR
  subgraph Client["Next.js 16 + React 19 (Local-First)"]
    Desk["Today · Library · Study plan · Profile<br/>Paper/Night · Indic Fonts"]
    Reader["Reader & Study Panel<br/>PDF.js · Lesson · Quiz · Tour · Voice"]
    IDB[("Account-Scoped IndexedDB v2<br/>books · pages · answers<br/>lessons · attempts · mastery")]
    Recall[("Scoped Local Recall Store<br/>ReviewCards · 1 → 3 → 7d")]
  end

  subgraph Server["Server-Only API Routes (app/api/**)"]
    Guards["Origin, Rate & Budget Guards<br/>Kill Switch · HMAC OCR Tickets"]
    Routes["/explain · /lesson · /quiz · /adapt<br/>/translate · /tts · /stt · /parse<br/>/smriti · /rooms · /availability"]
  end

  subgraph External["Cloud Services"]
    Sarvam["Sarvam AI<br/>Doc AI · Chat V2 · Translate<br/>Bulbul TTS · Saaras STT"]
    Supabase["Supabase (Optional)<br/>Google OAuth · Owner-Only RLS<br/>Atomic Usage RPCs"]
  end

  Desk <--> IDB & Recall
  Reader <--> IDB & Recall
  Desk <--> Supabase
  Reader --> Guards --> Routes --> Sarvam
  Routes --> Supabase
```

## Sarvam AI Integrations

| Sarvam Product | Model / Endpoint | Role in PustakFlow |
|---|---|---|
| **Document AI** | `doc-ai/v1/job/parse` | Opt-in OCR for scanned English/Kannada/Hindi pages with bounding boxes & reading order |
| **Chat Completions V2** | `deepseekv4.1-flash-1214` (default) | Strict-JSON explanations, visual lessons, quizzes, adaptive rewrites & teach-back grading |
| **Translate** | `sarvam-translate:v1` | Formal English ↔ Kannada / Hindi explanation translation |
| **Bulbul TTS** | `bulbul:v3` | Read-aloud narration (`audio/wav`) for explanations, lesson summaries & adaptive notes |
| **Saaras STT** | `saaras:v4` | Multilingual speech transcription for voice **Teach it back** evaluation |

Every AI claim, diagram node, quiz question, adaptive rewrite, and teach-back citation is verified verbatim against supplied source blocks (`verifyQuote`) with reversible whitespace-offset mapping.

## Requirements & Local Setup

- Node.js 22.13 or newer
- npm

```sh
npm ci
cp .env.example .env.local
# Add SARVAM_API_KEY in .env.local for AI routes.
# Optionally add NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY for accounts.
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Local guest reading works with zero API keys or database setup.

## Environment Variables (`.env.example`)

| Variable | Purpose | Default |
|---|---|---|
| `SARVAM_API_KEY` | Server-only Sarvam subscription key | *(required for AI)* |
| `SARVAM_MODEL` | Chat V2 model ID | `deepseekv4.1-flash-1214` |
| `PUSTAKFLOW_REQUEST_LIMIT` | Max upload payload in bytes | `4194304` (4 MiB) |
| `PUSTAKFLOW_ALLOW_HOSTED` | Set to `1` to enable paid routes in production | *(unset = local-only)* |
| `PUSTAKFLOW_ALLOWED_ORIGIN` | Comma-separated exact `https://...` origins when hosted | *(required when hosted)* |
| `PUSTAKFLOW_DISABLE_PAID` | **Emergency rollback switch** — set to `1` to pause all paid Sarvam routes | *(unset = enabled if allowed)* |
| `PUSTAKFLOW_HOURLY_UNITS` | Hourly request budget per bucket | `20` |
| `PUSTAKFLOW_MAX_CONCURRENT` | Concurrent Sarvam calls per bucket | `2` |
| `PUSTAKFLOW_PER_MIN_LIMIT` | Per-minute rate ceiling per bucket | `50` |
| `PUSTAKFLOW_USAGE_BACKEND` | `memory` or `supabase` (atomic multi-worker RPCs) | `memory` |
| `PUSTAKFLOW_USAGE_LOG` | Set to `1` to emit metadata-only JSON logs (no content/keys) | *(unset = silent)* |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL for optional accounts | *(optional)* |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase public publishable key (`sb_publishable_...`) | *(optional)* |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for durable usage RPCs when `PUSTAKFLOW_USAGE_BACKEND=supabase` | *(server-only, optional)* |

## Feature Gates & Privacy Principles

- **Local-first storage:** Documents, extracted pages, cached lessons, quiz attempts, concept mastery, and spaced review cards stay exclusively inside browser storage scoped per guest/account. Deleting a document purges linked review cards atomically.
- **Explicit consent:** Only user-confirmed passages or 1–3 rasterized page images leave the browser. Sarvam API keys and `SUPABASE_SERVICE_ROLE_KEY` stay strictly server-side; document content and raw provider responses are never logged.
- **No fabricated runtime data:** Empty states remain honest until you import a document or take a quiz.
- **Unreleased surfaces gated off by default:** Free-form Smriti chat (`/api/smriti`), invite-only adult Live Rooms (`/api/rooms`), and school cohort workflows stay disabled behind explicit server flags until pilot sign-off.
- **Warm reading aesthetics:** Paper (`#f5f1e8` / `#fffdf7`) and Night (`#1e1d19` / `#272620`) themes with Source Serif 4, DM Sans, and local Noto Sans Kannada/Devanagari fonts. See [DESIGN.md](DESIGN.md).

> **Note:** [Sarvam Document AI retains uploaded documents and results for 45 days by default](https://docs.sarvam.ai/doc-ai/resources/data-retention). Local deletion cannot erase already submitted provider copies.

## Commands

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

## Documentation

- [Design system](DESIGN.md)
- [Verification, release audit & demo script](PROGRESS.md)
- [Agent & collaboration rules](AGENTS.md)
- [Supabase setup & OAuth redirects](supabase/README.md)
- [Hosted usage guards & rollback](lib/server/usage/README.md)
- [Reader tour integration map](components/reader-tour/README.md)

## Known Limits

- Live Rooms, free-form follow-up chat, and school cohorts remain gated off pending pilot safety sign-off.
- Default `PUSTAKFLOW_USAGE_BACKEND=memory` resets per serverless cold start until `PUSTAKFLOW_USAGE_BACKEND=supabase` is configured with `SUPABASE_SERVICE_ROLE_KEY`.
- Complex multi-column PDFs or dense equations should be double-checked against **Original** mode.
- Physical iOS/Android selection-handle QA and live two-tab OAuth browser E2E remain manual release checks.
- Encrypted PDFs require an unlocked copy. Caps: 100 MiB PDF, 2 MiB TXT, 3,200 chars per AI section request, 2,000 chars translate, 1,200 chars TTS, 30s / 2 MiB audio for STT.
