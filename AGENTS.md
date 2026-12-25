<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## PustakFlow

Read `README.md`, `DESIGN.md`, `PROGRESS.md` and the current Linear issue before editing. Preserve the Phase 0 visual identity and never seed application content. Store documents in browser IndexedDB. Only explicitly confirmed selections or pages may leave the browser. Keep Sarvam credentials server-only. Never log document contents or provider responses. Isolate test data and mocks from application code.

Only the integration owner updates shared docs (`README.md`, `PROGRESS.md`, `AGENTS.md`) at milestones. Keep routine progress in Linear. Record real coverage and known failures honestly; never claim missing features work.

### Two-person collaboration

- Use Linear for ownership, acceptance criteria, dependencies, blockers and handoffs. GitHub carries code, reviews and merged history. Read the issue, its latest comments, dependent issues and relevant open PRs before editing.
- Authenticate as the current developer. Work only on one assigned, unblocked ticket at a time. Never take another person's ticket. If more than one local IDE is active for the same account, require a distinct ticket per agent and separate worktrees or clones.
- Reuse a ticket's existing branch or PR if present. For a new task, verify a clean checkout, fetch origin and create a short-lived branch from origin/main named `<issue-id>-<short-description>`. No direct work on main after the baseline. Never force-push or discard unrelated changes.
- Move the issue to the team's active status and record the branch, base SHA, intended paths and proposed interface before coding. Recheck for overlap. A comment is an advisory reservation. If ownership conflicts, coordinate before changing shared files.
- Follow the shared types in main. If the contract must change, propose the minimal change on the relevant Linear issues, mark dependencies and wait for the contract owner to merge it. Continue independent work. Never silently invent a competing format.
- One owner per shared edit to package manifests, lockfile, root styles, reader shell, `AGENTS.md` and `PROGRESS.md`. Request needed dependencies early. Keep routine progress in Linear. Never commit secrets, private user files or fabricated runtime content.
- Check Linear again before touching shared files, at blockers and before opening or merging a PR. Record new decisions once, without repetitive status spam. Do not assume MCP wakes an idle IDE.
- Run relevant tests and the repository's standard checks. Push only the current feature branch when authorised. Open a PR with the real issue ID in its title and “Closes <issue-id>” in its body. Include changed paths, verification, limitations and UI evidence where relevant. No private data in public PRs.
- Link the PR in Linear, record the next action and move to review if that state exists. If a tool lacks permission, report the exact remaining action. Never claim a push, post, test or review happened without confirmation.
- Have the teammate review. Only merge when authorised and checks pass. Refresh against the latest main before integration. Verify the merge and resulting status before treating the issue as done. No automatic merge or deployment.
