# PustakFlow

**Read. Understand. Remember.**

An AI-powered, local-first adaptive reading platform built for the **Sarvam Year-End Hackathon 2026** (Track: *Read More Books & Remember*). Upload a dense textbook, PDF, or study notes and turn any section into an interactive visual lesson with clickable flowcharts, source-grounded quizzes, adaptive explanations tailored to your mistakes, Kannada/Hindi read-aloud narration, voice teach-back evaluation, and an exam-aware study plan.

## Core Loop

1. **Read locally & privately** — PDF, UTF-8 TXT, and pasted notes stay inside browser IndexedDB (`Original` PDF view + reflowable Kindle-like `Reading` mode in warm Paper and Night themes).
2. **Understand visually** — Transform any section into a structured lesson with a clickable `@xyflow/react` diagram, key terms, comparison tables, equations, and verbatim **Show source** highlights linking back to the exact passage.
3. **Quiz & adapt** — Take source-grounded MCQs; miss a question and click **Adapt this section** to receive a simpler explanation, everyday analogy, and 1-sentence takeaway targeting your exact misconception.
4. **Learn in Indian languages & voice** — Switch explanations to **Kannada** or **Hindi**, listen aloud with **Sarvam Bulbul TTS**, or explain concepts out loud with **Sarvam Saaras STT** teach-back feedback.
5. **Plan around real weaknesses** — `/study-plan` builds a deterministic schedule from your imported books, exam date, daily hours, and real IndexedDB quiz mastery (plus a **My exam is tomorrow** sprint mode).

## Architecture

```mermaid
flowchart LR
  subgraph Client["Next.js 16 + React 19 (Local-First)"]
    Lib["Library & Reader<br/>PDF.js · Paper/Night"]
    Study["Study Panel<br/>Explain · Lesson · Quiz · Voice"]
    Plan["Dynamic Study Plan<br/>/study-plan"]
    IDB[("IndexedDB v2<br/>books · pages · answers<br/>lessons · attempts · mastery")]
  end

  subgraph Server["Server-Only API Routes (app/api/**)"]
    Guards["Origin, Rate & Budget Guards<br/>Stateless HMAC OCR Tickets"]
    Routes["/parse · /explain · /lesson<br/>/quiz · /adapt · /translate<br/>/tts · /stt · /availability"]
  end

  subgraph Sarvam["Sarvam AI Platform"]
    DocAI["Document AI Parse"]
    Chat["Chat V2 (deepseekv4.1-flash-1214)"]
    Trans["Translate (sarvam-translate:v1)"]
    TTS["Bulbul TTS (bulbul:v3)"]
    STT["Saaras STT (saaras:v4)"]
  end

  Lib <--> IDB
  Study <--> IDB
  IDB --> Plan
  Study --> Guards
  Lib --> Guards
  Guards --> Routes
  Routes --> DocAI & Chat & Trans & TTS & STT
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
# Add your SARVAM_API_KEY in .env.local (never commit secrets)
npm run dev
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Local reading works without any API key; Sarvam routes require `SARVAM_API_KEY`.

## Environment Variables (`.env.example`)

| Variable | Purpose | Default |
|---|---|---|
| `SARVAM_API_KEY` | Server-only Sarvam subscription key | *(required for AI)* |
| `SARVAM_MODEL` | Chat V2 model ID | `deepseekv4.1-flash-1214` |
| `PUSTAKFLOW_REQUEST_LIMIT` | Max upload payload in bytes | `4194304` (4 MiB) |
| `PUSTAKFLOW_ALLOW_HOSTED` | Set to `1` to enable paid routes in production | *(unset = local-only)* |
| `PUSTAKFLOW_ALLOWED_ORIGIN` | Comma-separated exact `https://...` origins when hosted | *(required when hosted)* |
| `PUSTAKFLOW_HOURLY_UNITS` | Hourly request budget per instance | `20` (recommend `200` hosted) |
| `PUSTAKFLOW_MAX_CONCURRENT` | Concurrent Sarvam calls per instance | `2` (recommend `6` hosted) |
| `PUSTAKFLOW_PER_MIN_LIMIT` | Per-minute rate ceiling per instance | `50` |

## Deploying Live (Vercel / Single-Node Host)

1. Connect `relzzy/PustakFlow` (`main`) to Vercel (or Render/Railway/Fly).
2. Add the environment variables above in your host dashboard (with `PUSTAKFLOW_ALLOW_HOSTED=1` and `PUSTAKFLOW_ALLOWED_ORIGIN=https://<your-live-domain>`).
3. Deploy and smoke-test one document through **Visual lesson → Quiz → Adapt → Kannada Translate → Study plan**.

OCR job tickets use stateless HMAC-SHA256 signing derived from `SARVAM_API_KEY`, so `/api/parse` polling works across serverless instances with zero external database or Redis required.

## Privacy & Design Principles

- **Local-first storage:** Documents, pages, cached lessons, quiz attempts, and concept mastery live exclusively in browser IndexedDB. Clearing site data deletes everything.
- **Explicit consent:** Only user-requested passages or confirmed 1–3 rasterized page images leave the browser. Sarvam API keys stay strictly server-side; document text and raw provider responses are never logged.
- **No fabricated runtime data:** Empty states stay honest until you import a document or take a quiz.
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
- [Verification & demo guide](PROGRESS.md)
- [Agent & collaboration rules](AGENTS.md)

## Known Limits

- Community `/rooms` stays an honest placeholder (deferred post-hackathon to prioritize the core adaptive reading loop).
- In-memory rate/concurrency counters reset on cold starts / per serverless instance.
- Complex multi-column PDFs or dense equations should be double-checked against **Original** mode.
- Encrypted PDFs require an unlocked copy. Caps: 100 MiB PDF, 2 MiB TXT, 3,200 chars per AI section request, 2,000 chars translate, 1,200 chars TTS, 30s / 2 MiB audio for STT.
