# Smriti companion

## Current behavior

The Smriti button on the desk and in the reader opens a keyboard-accessible dialog. In focus mode the reader hides it. Guests can search the guest library and ask questions in English, Kannada or Hindi. Each request contains one approved excerpt, the current question and answer settings. Guest requests omit cookies, preferences and previous turns. Plans, progress, saved language and track are available to the companion only when signed in. The signed-in view uses the private display name, saved language and optional learning path. Readers with several paths can choose one for this conversation.

The panel does not persist chats. Closing the panel, switching account, navigating to a different page or changing the library membership discards the conversation. The provider never receives the display name, real document ID, file title, full plan or unrelated documents from this panel.

- **Plan questions.** Ask “What should I study next?”, “What’s my plan for tomorrow?”, “When is my exam?” or “What should I revise?” These intents read the existing local planner, completion history, topic accuracy and due cards. Optional library reviews stay separate. Smriti cannot edit the plan or mark tasks complete.
- **Document questions.** Start in a book to search that book, or choose all documents. Search ranks up to four matches from notes, TXT and already extracted PDF pages. Use key terms in the language of the source. Corrected text takes precedence over OCR and local extraction. An incomplete PDF should be opened in the reader first.
- **Cited answers.** Review one passage and choose whether to share the path before sending. The model selects sentence IDs. The server resolves them to source spans and the client checks each returned quote again. A citation opens the page or highlights the text in supported browsers. An exact match establishes where the quote came from. Readers still need to check that the interpretation follows from it.
- **Signed-in follow-ups.** The same approved passage, question, answer language and up to two prior exchanges are sent via the existing server endpoint. A selected path is included only if approved. Starting a new search resets this approval. No saved memories, room messages or other account data are used as evidence.

## Configuration and rollout

Use the existing Supabase and Sarvam configuration. The shared chat default is `deepseekv4.1-flash-1214`. An explicit `SARVAM_MODEL` overrides it. Set the server variable `SMRITI_FOLLOWUP_ENABLED=true` to enable cited answers after testing. Leave the flag disabled to keep local search and signed-in planning available without model calls. Existing origin checks, usage limits and the global paid-action switch still apply.

GET /api/smriti reports availability without exposing credentials. A POST with x-smriti-account must match the verified Supabase user. An invalid claim fails closed. A POST without the header uses guest mode. It only accepts a single confirmed excerpt of up to 1,100 characters with placeholder metadata and standard level. Invalid requests never reach the provider. Each accepted guest attempt uses one unit, with no automatic model retry.

Guest questions have a separate five-per-hour budget keyed by a server-side HMAC of the Vercel network address. Other hosts share a single guest bucket. The existing usage backend defaults to per-instance memory, so cold starts reset this counter. The Supabase usage backend can share counters across instances. The pustak-flow Vercel project also limits guest POSTs to /api/smriti without x-smriti-account to five per IP per ten-minute window at the firewall. Local search remains available at the limit.

## Next implementation phases

1. **Pilot verification.** Check real Google sign-in and sign-out on two tabs, including a mid-request account change. Test physical Android and iOS keyboards, screen readers, offline recovery, corrected PDFs and real account removal. Compare the displayed plan with Today at midnight and on restored exam schedules.
2. **Better retrieval.** Add a versioned, per-account local index with incremental updates and deletions. Evaluate keyword, phrase and multilingual semantic retrieval on synthetic questions with known correct page ranges. Test repeated quotes, distractors, low evidence and changed OCR. Measure how often the correct passage appears in the first four results and the wait on large books before choosing an indexing strategy.
3. **Cross-document reasoning.** Surface the existing two-passage comparison contract with separate previews, approvals and links for both sources. Verify both revisions immediately before sending. Refuse comparisons when support is missing.
4. **Coaching with permission.** Offer review-card creation and schedule adjustments as previews. Apply changes through the shared planner only after approval. Support undo and preserve semantic completion IDs. Add optional remembered study preferences only after pause, export and deletion work across devices.
