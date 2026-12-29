# Hub refinement delivery

Work began 16 November; release verification continued 17 November 2026. Baseline: `e973be2f42a2dcb1f5569805e8a2575901e5670a`. This folder keeps the original work date.

## Implementation

| Audit finding | Delivered behavior |
|---|---|
| UX-01 | Session-owned coaching draft, native history restoration, explicit Stay/Discard, safe command identity and access-loss clearing. |
| UX-02 | Coaching refresh/retry reloads notes and evidence independently of the draft; acknowledged writes survive subsequent read failures. |
| UX-03 | Results separates learning, assigned practice and official results, with empty, unavailable and stale states; viewing Results never starts an attempt. |
| UX-04 | Distinct Overview, Learning, Evaluations, Evidence and Coaching views; scoped timeline, explicit evidence selection and date-window links that survive reload. |
| UX-05 | Four primary learner destinations; catalog/groups are secondary resources; activity precedes remaining curriculum on phones; satisfied prerequisites collapse. |
| UX-06 | Compact identity/status rows with maintenance under Manage learner; applied search, one count/timestamp and return context retained. No invented learning aggregates or per-person fetches. |
| UX-07 | Coaching uses submitted server search and explicit pagination, opening the selected learner directly at Coaching. |
| UX-08 | Existing authorized detail response includes username/status after visibility checks; nullable usernames and duplicate display names stay distinct. |
| UX-09 | Hub-scoped navy/blue/sky-blue tokens, shared headers/buttons/snapshots/empty states, readable focus and responsive layouts. Simulator styling is unchanged. |
| UX-10 | Stable additive field-error codes, preserved inputs, associated inline errors and a focused linked summary for account creation. |

No schema migration, dependency, polling subscription, public evidence endpoint or scoring-policy change was introduced. A1 architecture and limitations are detailed in the [A1 report](../ui-ux-a1-2026-11-16/REPORT.md) and [ADR 0013](../../docs/adr/0013-hub-ux-state-and-presentation-architecture.md).

## Verification

`npm run verify:foundation` passed on the final source: 273 backend, 12 shared, 61 database-safety, 11 language/content/model, 3 coaching-state and 113 browser tests, plus frontend lint and build. Both production dependency audits reported zero vulnerabilities. Completed local evidence:

- Backend characterization: authorized selected identity projection, duplicate names, nullable username, denied visibility before projection and stable form error codes.
- Real local Auth/API: selected username/status, learner-role denial, cookie persistence, CSRF, creation/reset/deactivation, privacy and existing governance checks; disposable records cleaned up.
- Named local database: all workspace rollback suites passed. New 505-attempt fixture proves a capped current result and recovery of attempt 1 through an older date window; a duplicate-name identity gets no foreign history; learner report access denied.
- 1,005-row directory SQL suite: cursor completeness, deduplication, literal search and role/public denial passed with rollback.
- Production-build authentication check passed.
- Browser regressions cover scoped evidence, stale snapshot retention, date-window reload, generic/field errors, bounded coaching search, late-response isolation, same-learner draft preservation, canceled Back/Forward, unknown writes, and access revocation.
- English/Spanish screenshots at 320px, 390px and desktop; axe scans, 200% text, 400%-equivalent reflow, reduced motion and keyboard interaction. Three-record fixture covers duplicate and long display names. Automated and visual checks do not constitute a screen-reader or human usability session.

During implementation, tests caught a narrow module overflow and an inline error changing a field’s accessible name. Both were corrected. Navigation/maintenance tests were updated to use the new visible destinations and disclosure; their behavioral assertions were retained.

## Cost and transfer

[Measured directory benchmark](directory-transfer.json), same synthetic 1,005-person dataset and 50-row pages, built baseline versus built implementation:

| Opening standalone coaching | Before | After |
|---|---:|---:|
| Directory requests | 21 | 1 |
| JSON response body bytes | 98,387 | 4,727 |

Measured reduction: **95.2%**. Submitted search can find later learners without cursor traversal; [browser request evidence](coaching-requests.json) records two explicit directory requests for open + search and one selected detail read. These measurements exclude protocol overhead and are not metered monthly Supabase usage.

[Hub route bundle comparison](bundle-comparison.json): JavaScript +23,166 raw / +6,950 gzip bytes; CSS +5,419 raw / +791 gzip bytes versus baseline. No new runtime dependency or font was added. The measurement script requires the archived baseline build under `frontend/.cache/a1-baseline/frontend/dist`; it is intentionally outside the regular CI test command.

## Release and rollback

Release commit, CI, deployment and disposable hosted probe results: pending publication. The hosted script now verifies authorized identity, reload/auth, mobile directory return, native same-learner Back, failed coaching read followed by real retry, Stay/Discard, account reset and cleanup.

Rollback reference: baseline `e973be2`. Revert the implementation commit and redeploy both services if authentication, private access, assessment behavior or draft safety regresses. No database rollback is needed for this change.

## Remaining human gates

No human approval or pilot attendance was recorded. The configured reviewer is `Egalvez`; assignment is not approval. Use the [acceptance worksheet](ACCEPTANCE.md) and existing Capacitador packet to record actual bilingual curriculum/policy review, participants, observed UX timings, screen-reader results and supervised pilot evidence. Provider egress and non-Chromium browser coverage also remain separate measurements.

Browsers without native navigation entry keys/traversal can read coaching history but cannot edit notes; the UI explains the browser requirement. Cross-document exit/reload protection remains subject to browser unload-warning behavior.
