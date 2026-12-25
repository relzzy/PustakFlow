# Design system

A warm desk surrounds a brighter reading sheet. Use one evergreen action per context. Reserve clay for ribbons, small ornaments and destructive actions. Keep secondary actions quiet. Leave the library empty until the reader supplies text.

## Tokens

Use the custom properties in `app/globals.css`. Night overrides the same roles on the root element.

| Role | Paper | Night |
|---|---|---|
| `--canvas` | #f5f1e8 | #1e1d19 |
| `--sheet` | #fffdf7 | #272620 |
| `--recess` | #ebe6da | #333129 |
| `--ink` | #292720 | #f0eadb |
| `--muted` | #686256 | #c0b9a9 |
| `--line` | #ded7c8 | #464338 |
| `--outline` | #8a8273 | #958f7f |
| `--primary` | #255645 | #a9ccb7 |
| `--on-primary` | #fffdf7 | #172b20 |
| `--clay` | #a64d32 | #e69b7e |
| `--selection` | #f4dca3 | #64502b |

Use line for decorative dividers, outline for inputs and primary for focus rings. Across the canvas and sheet in both themes, body ink has at least 12.6 to 1 contrast, secondary ink 5.3 to 1 and input outlines 3.3 to 1.

## Type and layout

- Source Serif 4 carries titles, the wordmark and default reading text. DM Sans carries tools and navigation. Local Noto Sans Kannada and Devanagari support Indic marks.
- Headings range from 32 to 42px. Reading defaults to 20px, 1.75 leading and 66ch. Phones start at 18px with 20–24px gutters. Sizes scale in rem. Use the reader variables in `app/reader.css` for changes.
- Align the 72px masthead and desk within 70rem. Use a 4/8px rhythm, 10px control radii, 16px paper corners and roughly 44px targets. Below 44rem, switch to bottom navigation, sheets and a continuous reading surface.
- Reuse buttons, fields, dialogs and the session note in `components/ui.tsx`. Page headings and paper live in `components/paper.tsx`. Use the shared appearance controls in both shells.

## Motion

The book leaf lifts by 3° in 300ms on hover or keyboard focus. The ribbon settles over 290ms. Navigation and appearance use 180ms and the study panel uses 240ms. Use the shared ease-out curve. Respect reduced motion and preserve all feedback without movement.

## Phase 1 extensions

Keep Library’s illustration and layered paper intact. Use the segmented control for file/paste and Original/Reading. A temporary drop indicator appears only during file drag. Keep extracts and source notes subordinate to reading.

Original preserves the PDF’s own colours in both themes. Use the existing reading sheet and type settings for reflow, and the canvas colour for the viewer surround. On small screens keep page navigation beside the view switch and move mode-specific tools to the next line. Use a clay left rule for source excerpts and the selection colour for matched spans. Keep study content in the existing drawer or mobile sheet.
