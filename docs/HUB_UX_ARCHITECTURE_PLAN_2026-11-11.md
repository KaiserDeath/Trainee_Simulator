# Hub architecture plan aligned with UI/UX refinement

17 November execution update: A1–A4 are implemented. Release verification is recorded in the [refinement report](../outputs/ui-ux-refinement-2026-11-16/REPORT.md); human UX, screen-reader, curriculum and supervised-pilot acceptance remain separate pending gates. Earlier status paragraphs below are historical snapshots.


Date: 11 November 2026; updated 16 November. Status: A1–A4 implemented; A5 release verification in progress; human acceptance pending. Original design baseline: `0902e5f`; implementation baseline: `e973be2`.

16 November execution update: A1 is implemented locally on baseline `e973be2`, with native history keys replacing the rejected marker-only candidate. See [A1 evidence](../outputs/ui-ux-a1-2026-11-16/REPORT.md) and ADR 0013 for the browser capability requirement, command state and verification. Later increments remain planned; earlier A0 statements below describe the historical experiment.

Historical A0 execution update (11 November): [gate report](../outputs/ui-ux-a0-2026-11-11/REPORT.md). The marker-only history prototype did not pass the unknown-entry gate; A1 has not been integrated. See ADR 0013 for the replacement routing spike direction and the report for verified source contracts and remaining database checks.

Companion: [UI/UX refinement plan](UI_UX_REFINEMENT_PLAN_2026-11-11.md). Findings: [UI/UX audit](../outputs/ui-ux-audit-2026-11-11/AUDIT.md). Decision record: [ADR 0013](adr/0013-hub-ux-state-and-presentation-architecture.md).

## 1. Scope and direction

Use an incremental architecture inside the existing React frontend and Node backend. Keep current API authentication, authorization, database, evidence and assessment contracts. No framework replacement, new service, state-management dependency or database migration is required by this design. Any unexpected schema dependency needs a separate compatibility decision before implementation.

Separate four responsibilities currently intertwined in Hub screens: navigation, unsaved edits, retrieved server data and presentation. The visual system follows the user's navy/blue/sky-blue selection. Manual refresh remains the default.

```mermaid
flowchart TD
  Session[Authenticated Hub session] --> Runtime[Hub runtime: role and lifecycle]
  Runtime --> Navigation[Navigation controller and route parser]
  Runtime --> Drafts[Session-scoped coaching draft state]
  Navigation <--> Drafts
  Navigation --> Screens[Directory, learner record, learning, results]
  Screens --> UI[Shared accessible components and blue theme tokens]
  Screens --> Reads[Scoped resource hooks: status, timestamps, retry]
  Screens --> Writes[Explicit save commands: revision and idempotency]
  Reads --> Client[Existing API client: same-origin cookies and CSRF]
  Writes --> Client
  Client --> Routes[Existing backend routes and authorization]
  Routes --> Services[Hub services and scoped repositories]
  Services --> DB[Existing database and evidence storage]
```

## 2. Current-code evidence

| Existing implementation | Architectural consequence |
|---|---|
| `HubPage.jsx` owns workspace state, hash listeners, return scroll and role switching | Centralize navigation transitions here before extracting a controller; preserve legacy hashes |
| Detail is keyed by learner ID; `HubWorkspacePanel` retains visited children only while its parent remains mounted | Panel retention is not reliable draft ownership; drafts must outlive detail unmounts |
| `HubCoachingWorkspace.jsx` owns form, retries, notes and selected identity in one component | Separate write state from history/evidence reads so a refresh cannot reset edits |
| `client.js` follows every directory cursor when called without parameters | Make one-page calls explicit for interactive selectors; do not globally change older consumers without review |
| `hubDirectory.js` already validates limit 1–100 and defaults to 50; returns total, cursor, scope and retrieval time | Reuse this bounded contract rather than introduce a second directory API |
| Selected-learner repository returns display name and learning snapshot, but omits username | Extend the existing authorized response additively after verifying the canonical username source |
| Assessment report already provides filters, scope and truncation | Adapt the scoped view and validate older-history retrieval rather than infer a complete history |

These are inspected facts, not proof that proposed replacements are implemented.

## 3. State ownership and lifetime

| State | Owner | Lifetime and rules |
|---|---|---|
| Authenticated identity and allowed roles | Existing auth/context flow | Server authoritative; discard all private client state on identity change/session expiry |
| Route and selected tab | Hub navigation controller | Derived from existing hash conventions; validate allowed route shapes and roles |
| Chosen workspace role | Hub runtime | UI selection among allowed roles only; does not grant permissions |
| Directory applied query, status, loaded pages and scroll | Directory controller above detail | Retain for return in the same session; reset cursor for a new applied search |
| Draft search text | Directory search form | Does not change server scope until submitted |
| Coaching draft and save state | Hub draft provider above route panels | In memory; keyed by actor and learner, with note ID/revision in the edit model; never persisted to browser storage |
| Learner/report/coaching reads | Scoped resource hooks | Independent status, errors, timestamps and scope; no account-crossing cache |
| Expanded UI and transient menus | Component | Local; must not own private draft data |
| Language | Existing locale provider | Preserve current preference handling and reviewed content semantics |

Allow at most one dirty coaching editor initially. Leaving its learner requires Stay or Discard; moving among tabs for that learner preserves it. This avoids accumulating sensitive drafts invisibly. Switching between an existing note and a new note must also resolve a dirty editor. Saved history is server data, not part of the draft buffer.

## 4. Navigation and draft protection

Introduce a Hub-specific route adapter, not a full application router migration. Existing learner hashes (`#/home`, `#/results`, etc.) and staff hashes (`#hub-management`, `#hub-detail/...`) remain supported. Legacy links map to the same destination; add an optional attempt identifier for evidence links with validated parsing.

All programmatic transitions go through `requestNavigation(target, cause)`: sidebar links, record links, return, role switching and simulator exits. Keep real anchors for destinations so browser link semantics remain available. Normal same-tab activation participates in the guard; opening a new tab does not discard the current draft.

Navigation state machine: `idle → pending leave decision → stay OR discard and commit`. The committed route and requested route are separate. A pending transition must not unmount the editor. Same-learner tab transitions do not prompt.

Browser Back/Forward requires an implementation spike: hash/history events are not cancelable like a click. Proposed adapter tracks Hub-owned history entries using a namespaced marker merged into existing history state, restores the committed entry while the leave decision is pending, and applies the requested transition once after discard. Account for paired hash/popstate events, repeated Back presses and entries created before the adapter. Do not implement this as scattered click listeners or a blind pushState on every Back.

**Gate:** prove Stay restores the prior URL, view, scroll and focus without history growth; Discard reaches the intended entry exactly once. Test legacy direct entry, unknown prior history and external-page exits. If robust restoration cannot be achieved with the local adapter, stop that slice and record a routing decision using the project's existing router dependency; do not ship a partial guard as complete. The elevated in-memory draft owner is a second protection against accidental component unmounts, not a substitute for navigation correctness.

Reload/tab close retains a best-effort beforeunload warning only when dirty. In-memory drafts cannot survive browser termination. Logout/expiry clears private data; voluntary logout prompts about unsaved work before executing, but enforced session invalidation is never blocked by the dialog. Remove private UI immediately on revoked access.

## 5. Coaching write contract

Draft model: actor ID, learner ID, note ID or new-note marker, expected revision, editable body/status/evidence fields, saved baseline, dirty flag, save state and pending command identity. Do not derive dirty from all input events on the detail section.

Save states: `clean`, `dirty`, `saving`, `unknown outcome`, `conflict`, `saved`. One in-flight save per editor. Freeze the payload/idempotency key for that command. A network timeout is not proof of failure: retry/reconcile the same command before allowing a different command to replace it. Revision conflict preserves local text and requires reviewing the latest server revision; do not overwrite silently.

Differentiate successful write from failed follow-up history refresh. Once a write is acknowledged, show Saved and independently mark history stale if its refresh fails. Do not encourage a second write merely because listing notes failed. Confirm existing server idempotency and response fields before finalizing this transition.

Read Retry reloads notes/evidence; it never invokes Save. Refresh does not replace the draft baseline or clear entered text. Clearing a draft occurs only after confirmed save, explicit discard or session cleanup.

## 6. Resource and API contracts

Use small React hooks over the existing API client, not a new generalized cache. Proposed view model: `status: idle|loading|ready|refreshing|error`, `data`, `error`, `retrievedAt`, `scope`, `stale`, `refresh()`. Errors with previous data retain it and set stale. Successful empty data is ready, not error. Clear previous identity data immediately when the resource key changes.

Use AbortController where supported by the current client plus a request-generation check. Key requests by actor, permitted workspace, learner/resource identity, applied filters and locale when the response is localized. Ignore late results for old keys. Reads are activated when their section is needed; hidden panels do not poll. Writes stay explicit and separate from read retries.

| Contract | Planned change | Required validation |
|---|---|---|
| Selected learner GET | Add authorized username and, only if needed, account status from their canonical source; preserve existing fields/envelope | Check repository/schema mapping; duplicate names, missing legacy username, role denial, real DB fixture |
| Directory GET | Explicit one-page helper with search/status/limit/cursor; retain existing total/scope/time | Same filters on Load more, deduplicated IDs, out-of-order responses, later-page search |
| Directory summaries | Start with fields already available; omit unavailable summary rather than invent zero | Inspect actual RPC projection before deciding whether a bounded aggregate extension is necessary |
| Report GET | Reuse learner/date filters, scope and truncation; own report timestamp | Fixture with more than 500 attempts proves date filtering can reach older data before limit truncation; no silent client-only narrowing |
| Coaching read/write | Existing endpoints, explicit read refresh and separate command lifecycle | Temporary read failure, timeout after write, duplicate retry, revision conflict, session expiry |
| Validation error envelope | Optional additive field-error codes if server supports them; retain generic message fallback | Allowlisted fields, stable codes, bilingual client messages, no raw internal error leakage |

Do not modify the implicit all-pages helper globally during the first slice. Add a clearly named one-page wrapper and migrate standalone Coaching to the shared directory selection flow. Audit other callers separately. Request count must remain bounded by user actions, not total learner population.

No new aggregate is approved merely for visual completeness. If summaries require new SQL, document row limits, caller visibility and response bytes first; add a focused migration/integration gate before that change. The directory can ship with truthful identity/account state and Open learner while richer summaries remain explicitly deferred.

## 7. Presentation and information architecture

Proposed modules under the existing frontend structure (names are implementation guidance, not already-created files):

| Module | Responsibility |
|---|---|
| `hubNavigation` / `useHubNavigation` | Route parsing, legacy compatibility, transitions, history guard and focus/scroll restoration |
| `HubDraftProvider` / coaching draft reducer | Session-scoped edit state and command lifecycle |
| `useHubResource` with domain hooks | Scoped reads, refresh, stale/error states; no background polling |
| `HubLearnerDirectory` | Shared submitted search/paging for ordinary browsing and coaching selection |
| Learner detail sections | Overview, Learning, Evaluations, Evidence and Coaching with distinct tasks |
| Shared UI primitives | Page header, buttons, notices, empty/loading states, snapshot metadata, field errors and leave dialog |

Extract components when their responsibilities become clear; do not begin by mechanically splitting the entire HubPage. `HubWorkspacePanel` may retain ordinary UI state but must no longer be relied on for draft durability.

Visual tokens remain scoped beneath `.hub-light-theme`: navy text `#0F172A`, blue action `#1D4ED8`, dark-blue hover `#1E40AF`, pale-blue selection `#EFF6FF`, sky-blue information `#E0F2FE`, light-slate page and white surfaces. Semantic success/warning/error tokens remain separate. The UI/UX plan is the source of truth for exact pairs, spacing, typography and contrast verification. Components consume tokens; assessment statuses never derive meaning from a color value.

Learner navigation has four primary destinations; catalog/groups are secondary and Continue owns entry to active learning. Keep old URLs working. Trainer directory is a compact selection view; maintenance controls move into an accessible action panel/detail. Single-learner evaluation history removes person grouping; Evidence resolves an authorized exact attempt. Each dataset supplies its own timestamp and limits.

## 8. Security, accessibility and observability boundaries

- UI role selection and route validation are convenience checks only. Existing server authorization, scoped repositories, private/no-store responses, cookies and CSRF remain authoritative.
- A cached screen must not survive actor change or access revocation. No coaching text, credentials, answer keys or full learner objects in URLs, logs, analytics or durable browser storage.
- Accessible semantics belong in shared components: actual links/buttons, keyboard focus return, dialog focus containment, field associations, localized status announcements and reduced motion. Avoid unexpected focus changes during background read completion.
- Evidence retains source, attempt and policy provenance; scored/unsubmitted never becomes submitted through presentation mapping.
- Record only sanitized technical evidence: route category, result status, request count/bytes and timing. Real-user task observation uses the prepared worksheet; no new behavioral analytics service is introduced.

## 9. Sequence, validation and rollback

| Architecture increment | UI phase / findings | Gate |
|---|---|---|
| A0: bounded navigation/contract spike | Before affected implementation | History prototype, actual username source, write acknowledgement/idempotency behavior documented |
| A1: session draft owner + coaching reads | Phase 1 / UX-01, UX-02 | Back/Forward/role/exit safety and failure retry; save-success/read-failure distinction |
| A2: tokens + shared controls/errors | Phase 2 / UX-09, UX-10 | Blue theme scoped to Hub; keyboard/dialog/error states and bilingual visual review |
| A3: selected identity + scoped record sections | Phase 3 / UX-03, UX-04, UX-08 | Real-shaped contract tests, distinct views, exact evidence authorization and bounded older-history retrieval |
| A4: shared directory + simplified navigation | Phase 4 / UX-05, UX-06, UX-07 | No full-directory traversal; return-state restoration, compact mobile layout and old-link compatibility |
| A5: release verification and observation | Phase 5 / all | Full applicable gates, exact hosted revision, fixture cleanup and separately recorded human validation |

Use the existing foundation, browser/language/accessibility, production cookie-auth and applicable local DB/Auth gates. Focused tests cover meaningful failure modes: late responses after actor change, ambiguous saves, conflicts, failed refresh, empty/truncated data and browser history. Measure fixed-fixture request count/bytes before and after; do not turn synthetic improvement into a provider-egress claim.

Backend additive fields can deploy before frontend consumers. Keep compatibility through incremental commits; preserve a last-verified release reference. Roll back the affected slice on draft loss, unauthorized record visibility or assessment regression. Do not use rollback as a way to restore private in-memory drafts; warn users before voluntary reload/deployment disruption where appropriate. No schema rollback is planned because no schema change is currently required.

## 10. Decisions and remaining gates

**Selected for this plan:** incremental current-stack architecture; centralized Hub navigation; session-only draft ownership above panels; independent read/write state; explicit bounded directory calls; shared scoped blue theme and accessible controls; additive API compatibility; manual refresh; unchanged assessment/security contracts.

**Must be demonstrated before merging the affected slice:** history restoration mechanics; canonical username/status mapping; current save acknowledgement/idempotency semantics; report date-filter-before-limit behavior; whether optional directory summaries require an aggregate. These are engineering validation gates, not requests for a new branding decision.

The architecture plan is complete as a design artifact. It is not an assertion that the architecture has been implemented, tested in production, or accepted by trainers/learners. ADR 0013 remains Proposed until the implementation evidence supports updating its status.
