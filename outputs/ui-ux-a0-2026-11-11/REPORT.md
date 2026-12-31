# A0 architecture gate — 11 November 2026

**Continuation, 16 November:** the result below is historical. A replacement using native history entry keys now covers the formerly unowned-entry case in the application; local SQL verification also became available. See the [A1 report](../ui-ux-a1-2026-11-16/REPORT.md) for the implementation, browser capability boundary and current evidence. The rejected marker prototype remains preserved as a diagnostic.

**Gate not passed. A1 is not integrated.** Baseline remains `0902e5f0b80f757165d474e84d2677522fef7952` on `main`. No application source, database, hosted data or deployment changed. The four original planning/audit deliverables were preserved. No AGENTS.md or CLAUDE.md was found in the repository or AGENTS.md in the checked workspace ancestor directories.

## Navigation experiment

`history-prototype.mjs` is a deliberately isolated candidate for the namespaced history-marker design in architecture plan section 4. It is **not an application guard**. The browser diagnostics run against a synthetic HTML document, not the React product. They test the primitive on which the proposed adapter depends.

| Diagnostic | Observed result |
|---|---|
| Owned Back → Stay | URL, retained draft, textarea focus, 500px scroll and history length restored |
| Owned Forward → Stay → Discard | Intended destination reached, two decisions, no history growth |
| Same-document entry created before adapter initialization | Rejected: destination state is null, delta unknown; URL becomes `#directory` while retained view is `#coaching`; no decision could be safely restored |

Three diagnostics passed their assertions. The third **asserts a rejected architecture case**, so this is not three product acceptance passes. The prototype intentionally refuses to invent a delta or overwrite history. It does not establish that every possible adapter is infeasible.

This scenario matters because current `HubPage.chooseSection` uses `history.pushState(null, ...)`, while record/tab navigation uses `location.hash` or native anchors. A controller installed after those entries cannot recover their positions from `popstate`, state or URL alone. Repeated URLs also prevent URL-based distance inference. A blind push/replace on Stay would damage Back/Forward semantics.

The installed `react-router` is 7.18.5 (manifest range for react-router-dom is ^7.15.0). Its local `dist/development/chunk-2ZBLYC7V.js` explicitly warns that blocking a POP without a router-owned delta fails silently in production; its restoration branch requires `delta != null`. Merely adding `useBlocker` to the current mixed navigation would not resolve the rejected case.

**Routing decision:** reject integration of the proposed marker-only adapter as currently specified. Use the existing React Router data-router dependency for a replacement spike, initialized at the application navigation boundary, with every Hub same-document transition routed through it. Preserve legacy hashes through explicit parsing. Do not claim this alone fixes pre-router entries: that spike must separately prove a supported treatment of unowned history (including manually edited hashes) or revise the acceptance contract explicitly. No router migration or new browser-API dependency was introduced in this gate.

Repeated rapid Back, paired events during restoration, unknown Forward entries, external-page exits, reload warnings and role/session transitions remain unproven. They must be tested on the integrated candidate, not inferred from these three diagnostics. The architecture plan explicitly says to stop the slice and record a routing decision if robust local restoration is not demonstrated; therefore A1 is not partially shipped.

## Canonical identity mapping

- Source: `hub_identities.username`, added by `20260821002000_hub_username_password_roles.sql`. It is nullable for legacy records, shape constrained, and case-insensitively unique when present. Display name is not an identity key.
- `backend/src/auth/hubAccountService.js` writes username into that table during account creation and checks it alongside active status during login. The internal Auth email is not the display username.
- `supabaseHubRepository.getTrainerLearner` resolves the trainer and checks `canViewLearner` before querying `hub_identities`, but currently selects only `id, display_name` and omits username from its response.
- A3 can add `username` to that existing projection and response, after the same visibility check. Preserve null for legacy accounts; use explicit missing-username copy rather than fabricate a username from the display name or internal email. Optional status comes from the same table.
- No production/API projection changed here. Real database fixtures with duplicate display names, nullable usernames and denied visibility remain required for A3.

## Coaching acknowledgement and retry contract

`hubWorkspaceRoutes` returns the service result as JSON. `hubWorkspaceService.saveNote` validates, trims the note body, maps empty optional IDs to null and calls `hub_save_coaching_note`. Successful acknowledgement is `{note, revision}`; it does not depend on a subsequent notes GET.

The SQL implementation in `20261102000000_hub_content_snapshots_and_coaching.sql` serializes claims by actor/key, returns the recorded note/revision for an identical retry, and rejects changed request data with `HUB_IDEMPOTENCY_CONFLICT`. Existing-note writes lock the note and compare the expected revision. The retention wrapper in `20261103210000_coaching_retention_disposal.sql` prevents a disposed command from being replayed into a fresh note. SQL behavior was inspected, **not rerun** in this session.

Three new service tests establish stable RPC argument forwarding, independent acknowledgement, and explicit 409 mapping for revision/idempotency conflicts using a fake RPC boundary. They do not prove SQL concurrency or exactly-once persistence. Existing `backend/test/integration/hubWorkspace.sql` contains same-key replay, foreign learner retry, stale revision, unauthorized author and verification-evidence cases.

Current frontend defects relevant to A1:

- `HubCoachingWorkspace.save` awaits the write and the history read in one try block. A failed GET after a confirmed write is presented as a save failure; local text and command state remain.
- `update` clears the retry key on any edit. After an ambiguous write, this permits a new command without reconciling the old one.
- The selected-learner read effect does not consume detail refresh revision. The detail's broad input capture also marks unrelated fields as coaching changes.

A1 must freeze payload and key while outcome is unknown, allow only an explicit retry of that command, clear the draft on acknowledged write independently of history refresh, and preserve local text on a revision conflict. Read retry must never POST. The session draft owner must be above route panels and cleared on identity loss. These requirements remain implementation work.

## Verification and limits

- 3 browser architecture diagnostics passed, including the expected rejection above, in Chromium.
- 3 new coaching service contract tests passed.
- 19 existing workspace/API/auth tests passed, including role and direct-object denial checks.
- Docker inspection failed because the Docker Desktop Linux engine pipe is unavailable. The isolated local database was not available; no local SQL or hosted database verification was performed, and no remote fallback was used.
- Full foundation, visual-language/accessibility, build and hosted checks were not run for this test/documentation-only change. No human usability, bilingual curriculum approval, screen-reader acceptance, capacity or egress claim is made.

Reproduce from repository root:

```powershell
$env:TREZ_BROWSER_TEST_PORT='4187'
node frontend/node_modules/@playwright/test/cli.js test --config outputs/ui-ux-a0-2026-11-11/playwright.config.mjs
node --test backend/test/characterization/hubCoachingContract.test.js backend/test/characterization/hubWorkspace.test.js backend/test/characterization/hubApi.test.js backend/test/characterization/hubAuth.test.js
```

The architecture diagnostic is excluded from ordinary `*.smoke.spec.js` acceptance runs. Its fixtures contain only synthetic text. Original audit screenshots and JSON were not overwritten.

Applied both requested skills: UI UX Pro Max's targeted Back Button guidance matched history preservation (the other returned items were not used); fresh [Vercel Web Interface Guidelines](https://raw.githubusercontent.com/vercel-labs/web-interface-guidelines/main/command.md) informed the navigation/form review. The architecture conclusion comes from local source and the experiment, not a generic UX recommendation.
