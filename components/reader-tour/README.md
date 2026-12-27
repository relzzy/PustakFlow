# Reader Tour Host Integration Map (CHE-14 → CHE-18 → CHE-39)

`ReaderTour` is a controlled, standalone component with zero storage writes, zero timers, and zero network calls. Persist `TourCheckpoint` via CHE-13 (`useTourCheckpoint()`).

| Step | Event emitted by host | PR #12 Host File | Recommended Anchor |
|---|---|---|---|
| `import` | `imported` | `components/add-document.tsx` | `[data-tour-anchor="add-document"]` |
| `select` | `selected` | `components/reader-toolbar.tsx` / `components/paragraph-picker.tsx` | `[data-tour-anchor="reader-study"]` |
| `preview` | `previewed` | `components/lesson/lesson-panel.tsx` | `[data-tour-anchor="lesson-preview"]` |
| `source` | `sourceShown` | `components/show-source.tsx` / `components/study.tsx` | `[data-tour-anchor="show-source"]` |
| `quiz` | `answered` | `components/quiz/quiz-panel.tsx` | `[data-tour-anchor="study-quiz"]` |
| *(local finish)* | `bookmarked` | `components/reader-toolbar.tsx` (`Ribbon`) | `[data-tour-anchor="reader-bookmark"]` |

## CHE-39 Replay Extensions

When the tour is `skipped` or `complete`, `ReaderTour` now also displays localized (`en` / `kn` / `hi`) optional follow-up cards via `getTourReplayExtensions(language)`:

- **Due review (`due-review`)** — returning to a real saved recall card offline in Today before revealing the answer, jumping back to the source line, and seeing the next due date (no automatic paid AI calls).
- **Optional room preview (`optional-room-preview`)** — previewing eligible rooms and rules with a private alias before deciding whether to join (never makes cloud use or Rooms mandatory).

Pass `showReplayExtensions={false}` if a host wants the compact skipped/complete card without the follow-up reminders.

## Usage

```tsx
import { ReaderTour, advanceTour, type TourCheckpoint } from '@/components/reader-tour';

<ReaderTour
  checkpoint={checkpoint}
  language={language}
  inline
  onEvent={(event) => saveTourCheckpoint(advanceTour(checkpoint, event))}
/>
```

Pass `targetAvailable={false}` when the anchor element is collapsed or not yet rendered (e.g., mobile menu closed) to display fallback instructions cleanly.

## Smriti first visit

The root layout mounts SmritiTour after the account and local library are ready. A missing checkpoint starts the tour. Each desk checkpoint uses a desk- prefix, so an existing reader checkpoint or a saved Skip is left alone. Profile and Today can restart the guide. Guest checkpoints use guest preferences. Authenticated checkpoints use the account's existing tour_progress row. Navigation does not wait for the network.

The guide follows real data-guide elements. Tap the highlighted Smriti launcher to begin, then visit Today, Study plan, Profile, Explore Rooms and Library. The final action opens Add document. The user chooses their own content. After import the Select spotlight leads into the reader's existing consent-based hints. The guide never creates documents, joins rooms, posts chat messages or sends text to AI.

Rooms stays behind the existing server switch. The Profile entry leads to an informational page while the pilot is closed. A pilot approval and the existing rollout checks are required before adding a main navigation tab. The tutorial does not change access or eligibility.

Use Tab or Shift+Tab between the target and Skip, Enter to follow the target, and Escape to skip. Check a fresh browser, a reload during the tour, a skipped session, a completed reader and replay from Profile. Also check reduced motion, narrow screens and the saved English, Hindi and Kannada language settings.
