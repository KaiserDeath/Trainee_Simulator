# Coaching draft protection and read recovery — 16 November 2026

**A1 is implemented and verified locally. No commit, push or deployment was performed.** Work started from `e973be2` on `main`; its eight-character password correction is preserved. The original untracked plans, audit and A0 diagnostics remain intact. UX-01 and UX-02 now have application regressions; UX-03–UX-10 and the broader visual rollout remain later increments.

## Navigation decision and capability boundary

The 11 November marker-only prototype could not identify the delta of entries created before it. A React Router blocker also requires an owned delta. The replacement uses native Navigation API entry keys: retain the committed key, restore it with `traverseTo`, show Stay/Discard without unmounting the editor, then traverse to the requested key once after discard. It never inserts a replacement history entry to simulate Stay. This supersedes the tentative router migration in the earlier report; it adds no dependency.

The [native traversal contract](https://developer.mozilla.org/en-US/docs/Web/API/Navigation/traverseTo) provides entry-key navigation. **Coaching editing now requires this browser capability.** If absent, the UI explains that the browser must be updated and retains read access instead of exposing an incomplete guard. Current Chromium was exercised; Firefox, Safari and embedded webviews were not tested here. MDN's baseline status is not a substitute for that device coverage.

Application tests demonstrate legacy entries with null history state, Back/Forward, multiple-step and repeated traversal, canceled URL/view/focus restoration, no history growth on Stay, exact discard destination, malformed-route protection and preserved same-learner tabs. Programmatic staff links, record buttons, workspace switching, logout and simulator links use the same leave decision. Modified/new-tab links keep their normal behavior. Reload and cross-document Back use native beforeunload; canceled navigation retains the draft. Browser termination cannot guarantee recovery. Actual page departure clears private drafts; a back-forward-cache restoration reloads the Hub to establish fresh identity state.

## Drafts, reads and writes

- One private draft lives in an actor/learner-scoped in-memory store above route panels. It is never written to localStorage, sessionStorage, URLs or analytics. Dirty state compares the coaching fields with their saved baseline; unrelated filters do not mark it dirty.
- Same-learner tabs retain text. Leaving the learner, changing editor or switching workspace offers Stay/Discard. Identity change and observed 401/403 access loss clear private state and remove the private screen. An old actor's late write acknowledgement cannot modify the new session.
- A save freezes its payload and idempotency key. Only one write is in flight. Lost responses, server failures and HTTP 408 retain that command and disable edits; Retry same save reuses it. Pending/unknown saves must be resolved before a different editor or navigation can discard the command.
- A confirmed `{note, revision}` response clears the draft immediately. A failed subsequent history read shows a separate stale/unavailable message and cannot turn the confirmed write into a failed save. A revision conflict retains local text and requires explicit review/replacement from the latest history.
- Coaching has its own Retry/Update button. Detail Update snapshot also refreshes coaching when mounted. Refresh retains draft values and previous successful history; failed initial reads are not displayed as an empty history. Generation checks ignore obsolete responses when selection changes or the panel unmounts. No polling was added; the existing standalone directory traversal is unchanged and remains UX-07/A4 work.

The leave dialog uses native modal focus containment, Escape as Stay, focus restoration, explicit locale, and the selected navy/blue/sky-blue treatments. The rest of the Hub palette remains the existing theme until A2. English/Spanish screenshots at 390px and 1280px were inspected after correcting dialog placement and title hierarchy. Automated axe scans of those dialog states reported no violations; no actual screen-reader session was performed.

## A0 contracts now checked

Docker Desktop was started and the existing isolated `supabase_db_simulador-dos-local` container became available. `node scripts/verify-local-workspace.mjs` passed all its rollback-only fixtures, including identical coaching replay, stale revision, foreign retry, role denial, verification evidence and retention/disposal rules. This is actual local SQL execution, not a fake repository result. It does not verify the hosted database.

The local schema confirms nullable `hub_identities.username`, nullable `display_name` and non-null `status`. Existing account creation/login source uses that username as the canonical account name. The selected-learner repository still omits it after its existing visibility check; adding that field and duplicate-name/legacy-null response cases is A3/UX-08, not claimed as fixed here.

Three new service tests verify exact stable RPC argument mapping, independent write acknowledgement and explicit 409 conflict codes. Three session tests cover actor cleanup/late acknowledgement, HTTP 408 and single-flight command reuse, and returning to the saved baseline. Existing browser save fixtures were corrected to return the real `{note, revision}` acknowledgement shape.

## Verification evidence

| Check | Result |
|---|---|
| `npm run verify:foundation` | Passed: 271 backend, 12 shared, 61 database-safety, 11 locale/model/content, 3 coaching-session and 103 browser tests; lint and production build passed |
| Affected browser suite after final dialog/selection changes | 36 passed: coaching, task workspace, training assignments and staff workspace |
| Final coaching suite after malformed-route hardening | 14 passed, including the two new late-read/external-Back cases and malformed route case |
| Instrumented read retry after adding evidence output | 1 passed; counts below |
| Final lint/build | Passed |
| Production-build cookie-auth login/reload | Passed on the final build; local synthetic authentication fixture |
| Local SQL workspace gate | Passed; fixtures rolled back |
| Original A0 diagnostics | 3 assertions passed, including the intentional rejection; kept outside ordinary acceptance runs |

The full 103-browser run preceded the final small dialog, selection, page-lifecycle and malformed-route refinements; the affected suites and final build/auth checks above cover those changes. Do not describe this as a final full 106-test run. Commands and detailed terminal output are also in ignored `.cache-ux-a1-*.log` files in the repository root.

Reproduce focused verification from the repository root:

```powershell
$env:TREZ_BROWSER_TEST_PORT='4187'
npm --prefix frontend run test:browser -- hub-coaching-drafts hub-task-workspace hub-workspace hub-training-assignments
npm run test:coaching
node --test backend/test/characterization/hubCoachingContract.test.js
node scripts/verify-local-workspace.mjs
npm run verify:foundation
npm --prefix frontend run test:production:auth
```

## Requests, assets and preserved evidence

[Retry measurement](retry-requests.json): one deliberate retry issues one notes GET and one evidence GET, zero writes, and returns 45 JSON body bytes in the empty synthetic fixture. The prior audit observed no extra notes read after Update. This is functional recovery, not a provider-egress saving; headers, transport and real populated histories are outside that byte measurement.

[Bundle comparison](bundle-comparison.json): the archived `e973be2` frontend and current frontend were built with the same installed dependencies. Hub JavaScript grew by 8,613 raw bytes / 3,178 bytes with Node gzip; scoped CSS grew by 869 / 177 bytes. Node gzip settings differ from Vite's displayed gzip estimate, so compare the JSON's measurements with one another. No new library was added.

New captures: [Spanish mobile](dialog-es-390.png), [Spanish desktop](dialog-es-1280.png), [English mobile](dialog-en-390.png), [English desktop](dialog-en-1280.png). All contain disposable synthetic text. Historical tracked screenshots overwritten by existing test commands were restored; unrelated newly generated screenshots were removed. The original 11 November audit screenshots/JSON were not overwritten.

## Remaining release and acceptance work

- This is a local, uncommitted slice. Hosted verification, CI on an exact release commit and deployment are pending.
- Browser capability/device coverage beyond Chromium and an actual screen-reader pass remain pending. Incompatible browsers currently have read-only coaching notes.
- A2–A5 remain planned: shared blue presentation/forms, truthful results and selected identity, distinct record sections, bounded standalone directory selection, and release verification.
- Human usability, bilingual wording/curriculum approval, approved-policy hosted assessment evidence and supervised pilot acceptance remain separate. Local tests do not certify those outcomes or hosted capacity/egress.

Both requested skills were applied: UI UX Pro Max's targeted history/focus guidance and freshly fetched [Vercel Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md). The native-key decision is supported by the application tests and source contract, not by generic UX guidance alone.
