# Reader Tour Host Integration Map (CHE-14 → CHE-18)

`ReaderTour` is a controlled, standalone component with zero storage writes, zero timers, and zero network calls. Persist `TourCheckpoint` via CHE-13 (`useTourCheckpoint()`).

| Step | Event emitted by host | PR #12 Host File | Recommended Anchor |
|---|---|---|---|
| `import` | `imported` | `components/add-document.tsx` | `[data-tour-anchor="add-document"]` |
| `select` | `selected` | `components/reader-toolbar.tsx` / `components/paragraph-picker.tsx` | `[data-tour-anchor="reader-study"]` |
| `preview` | `previewed` | `components/lesson/lesson-panel.tsx` | `[data-tour-anchor="lesson-preview"]` |
| `source` | `sourceShown` | `components/show-source.tsx` / `components/study.tsx` | `[data-tour-anchor="show-source"]` |
| `quiz` | `answered` | `components/quiz/quiz-panel.tsx` | `[data-tour-anchor="study-quiz"]` |
| *(local finish)* | `bookmarked` | `components/reader-toolbar.tsx` (`Ribbon`) | `[data-tour-anchor="reader-bookmark"]` |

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
