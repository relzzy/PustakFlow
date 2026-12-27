# Smriti companion

## Current behavior

The book button on the desk and in the reader opens a keyboard-accessible dialog. In focus mode the reader hides it. Guests get a sign-in link. Their books stay in the guest library. The signed-in view uses the private display name, saved language and optional learning path. Readers with several paths can choose one for this conversation.

The panel does not persist chats. Closing the panel, switching account, navigating to a different page or changing the library membership discards the conversation. The provider never receives the display name, real document ID, file title, full plan or unrelated documents from this panel.

- **Plan questions.** Ask “What should I study next?”, “What’s my plan for tomorrow?”, “When is my exam?” or “What should I revise?” These intents read the existing local planner, completion history, topic accuracy and due cards. Optional library reviews stay separate. Smriti cannot edit the plan or mark tasks complete.
- **Document questions.** Start in a book to search that book, or choose all documents. Search ranks up to four matches from notes, TXT and already extracted PDF pages. Use key terms in the language of the source. Corrected text takes precedence over OCR and local extraction. An incomplete PDF should be opened in the reader first.
- **Cited answers.** Review one passage and choose whether to share the path before sending. The model selects sentence IDs. The server resolves them to source spans and the client checks each returned quote again. A citation opens the page or highlights the text in supported browsers. An exact match establishes where the quote came from. Readers still need to check that the interpretation follows from it.
- **Follow-ups.** The same approved passage, question, answer language and up to two prior exchanges are sent via the existing server endpoint. A selected path is included only if approved. Starting a new search resets this approval. No saved memories, room messages or other account data are used as evidence.

## Configuration and rollout

Use the existing Supabase and Sarvam configuration. The shared chat default is `deepseekv4.1-flash-1214`. An explicit `SARVAM_MODEL` overrides it. Set the server variable `SMRITI_FOLLOWUP_ENABLED=true` to enable cited answers after testing. Leave the flag disabled to provide signed-in search and planning alone. Existing origin checks, usage limits and the global paid-action switch still apply.

GET /api/smriti reports availability without exposing credentials. POST uses a verified Supabase session and checks that the active account still matches the requesting panel. All clients of this endpoint need to send the current user ID in the x-smriti-account header as well as the existing origin and request headers. The header alone never grants access.

## Next implementation phases

1. **Pilot verification.** Check real Google sign-in and sign-out on two tabs, including a mid-request account change. Test physical Android and iOS keyboards, screen readers, offline recovery, corrected PDFs and real account removal. Compare the displayed plan with Today at midnight and on restored exam schedules.
2. **Better retrieval.** Add a versioned, per-account local index with incremental updates and deletions. Evaluate keyword, phrase and multilingual semantic retrieval on synthetic questions with known correct page ranges. Test repeated quotes, distractors, low evidence and changed OCR. Measure how often the correct passage appears in the first four results and the wait on large books before choosing an indexing strategy.
3. **Cross-document reasoning.** Surface the existing two-passage comparison contract with separate previews, approvals and links for both sources. Verify both revisions immediately before sending. Refuse comparisons when support is missing.
4. **Coaching with permission.** Offer review-card creation and schedule adjustments as previews. Apply changes through the shared planner only after approval. Support undo and preserve semantic completion IDs. Add optional remembered study preferences only after pause, export and deletion work across devices.
