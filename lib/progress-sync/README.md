# Progress sync contract (CHE-31)

Pure, versioned allowlist for opt-in progress reconciliation. No network, storage or migrations are performed here.

## Allowlist

Only these event fields may leave a device:

- `schemaVersion` (currently `1`)
- `eventId`, `deviceId`, `accountId` (opaque identifiers)
- `documentRef` (opaque document reference; never a filename or file hash)
- `kind` (`progress`, `tombstone` or `relink`)
- `position` (`page`, `offset`, `mode`, `zoom`)
- `dueAt` (epoch milliseconds or `null` to clear)
- `updatedAt` (epoch milliseconds)
- `deleted` (tombstone flag)
- `relinkOf` (old opaque document reference for explicit re-linking)
- `approvedFields` (`position` and/or `dueAt`; empty for tombstones and relinks)

Forbidden fields include titles, content, text, excerpts, filenames, file hashes, audio, transcripts, answers, prompts, notes, concept labels, paths, URLs, emails and names. Unknown fields are rejected.

## Merge rules

- Events are validated, scoped to the supplied `accountId`, and deduplicated by `eventId`.
- Duplicate `eventId` values with identical payloads are ignored; differing payloads are recorded as conflicts and resolved deterministically by later `updatedAt`, then canonical JSON order.
- Events are applied in `updatedAt` ascending, then `eventId`, then `deviceId` order.
- Tombstones are terminal for a `documentRef`; later progress events for that reference are ignored and cannot resurrect it.
- Same-timestamp progress conflicts are recorded and resolved deterministically by the sorted event order.
- `forwarded` contains only local events for the active account that are not already present in the remote batch. When `syncEnabled` is `false`, `forwarded` is always empty.

## Re-linking rules

`planRelink(events, { availableRefs, explicitLinks })` reports missing opaque references and applies only explicit user-approved links. It never infers a link from filenames, hashes or titles. Links are rejected when they are self-links, when the source is not missing, or when the target is unavailable/missing.

## Migration rules

1. `schemaVersion: 1` is the initial allowlisted schema. Unknown versions are rejected.
2. Add fields only by bumping `schemaVersion` and extending `PROGRESS_ALLOWLIST`; never add forbidden content fields.
3. Server adapters must scope every event by `accountId` and reject cross-account batches.
4. Device adapters must keep stable `eventId` values across retries and retain tombstones permanently.
5. Relinking is explicit only; never infer links from filenames, hashes or titles.

Example vectors live in `tests/fixtures/progress-sync/vectors.json`.
