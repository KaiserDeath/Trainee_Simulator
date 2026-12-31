# Training Hub UI/UX audit — 11 November 2026

## Verdict

The previous upgrade delivered useful navigation and data-handling improvements, but it is not a finished UX refinement. One reproduced data-loss interaction needs priority attention; recovery, information states and mobile composition also need work. A new visual theme is not the first priority.

Read-only audit of application revision `0902e5f0b80f757165d474e84d2677522fef7952`. Application source was not modified. New audit evidence is local and has not been committed or deployed.

## Method and limits

- Applied the installed **Vercel web-design-guidelines** skill using its freshly fetched rules, and **UI UX Pro Max** using focused local searches for back navigation, accessible error summaries and React form labels. Search results matched those concerns; no generic design-system generator was used to invent a new brand.
- Inspected React components, CSS, routing, directory API behavior and the selected-learner response contract. Inspected fresh Chromium screenshots of trainer mobile, learner results and Spanish learner screens. Reviewed the existing plan against implementation.
- Ran 14 existing accessibility/language browser tests: **14 passed**. Coverage includes four roles, 320px reflow, doubled text, reduced motion, keyboard navigation, assessment interaction and Spanish persistence. These are fixture-based checks, not a comprehensive accessibility certification.
- Ran three new diagnostic browser probes: **3 completed**, reproducing draft loss, empty states and ineffective coaching retry. A passing diagnostic means it observed the behavior, not that the product passed acceptance. Two additional axe scans reported no violations on the sampled coaching/results states.
- Browser API responses were intercepted with disposable synthetic data. No production accounts or records were changed. No new hosted authenticated session, full simulator visual audit, real screen-reader session, human usability study, hosted capacity test or provider egress measurement was performed. Earlier hosted evidence remains dated earlier evidence.
- Internet reviews were sampled for comparison themes, not collected from this project's users. Reviewer opinions and platform moderation do not establish causation or representative prevalence.

## Prioritized findings

### UX-01 — P1: browser Back discards an unsaved coaching draft

`frontend/src/components/hub/HubLearnerDetail.jsx:17` — guards document link clicks and document unload, but not same-document browser history navigation. `frontend/src/pages/HubPage.jsx:120` responds to the hash change and unmounts the detail view.

**Reproduced:** directory → learner → Coaching → enter text → browser Back to overview → browser Back to directory → reopen Coaching. There were **zero warning dialogs** and the draft was empty. Explicit Back-to-learners protection does not cover this path.

**Recommendation:** centralize navigation protection for links, history changes and workspace switches, or preserve a scoped in-memory draft with explicit discard. Avoid storing private coaching text in persistent browser storage by default. Track the actual form's dirty state rather than every input inside the learner record.

**Acceptance:** typed text survives canceled Back/Forward/navigation; confirmed discard clears it; saving clears the guard; unrelated report filters do not trigger a coaching warning. Evidence: `trainer-observations.json`.

### UX-02 — P2: the visible retry action does not reload coaching

`frontend/src/components/hub/HubCoachingWorkspace.jsx:32` — selected-learner loading depends only on `initialLearnerId`. `frontend/src/components/hub/HubLearnerDetail.jsx:81` — Update increments a revision consumed by the learner/report effects, not coaching.

**Reproduced:** fail notes loading, then press Update snapshot. Note reads remained **2 before and 2 after**; the retry message remained. The initial duplicate reads occur in the local development environment; the finding is the lack of another read after Update.

**Recommendation:** a local Retry coaching action or an explicit refresh token for that panel. Keep any typed text and distinguish an unavailable history from a successfully empty history.

**Acceptance:** one deliberate retry fetches notes/evidence and replaces the error on success without discarding the form. Evidence: `retry-observations.json`.

### UX-03 — P2: empty learner Results looks unfinished

`frontend/src/components/hub/HubLearnerResults.jsx:24` — maps course/practice/evaluation arrays without section-level empty states. “No recorded attempts” only appears when an evaluation exists with zero attempts; an empty evaluation collection has no explanation.

**Reproduced:** no enrollments/evaluations produces bare headings, explanatory copy and Update snapshot, with no next action. The learner cannot distinguish no assignment, no completion or no evaluation.

**Recommendation:** explicit states such as “No training assigned”, “No assigned practice completed” and “No evaluations assigned”, each with an appropriate permitted next step. Show a retrieval time and visible updating/stale state for results; the current refresh retains results but provides no timestamp or in-flight feedback.

**Acceptance:** empty, loading, success, retained-stale and unavailable states are distinguishable in both languages. Evidence: `learner-observations.json`, `results-empty-mobile.png`.

### UX-04 — P2: learner detail exposes the general report UI instead of a focused record

`frontend/src/components/hub/HubLearnerDetail.jsx:88` — Evaluations and Evidence render the same history component; Overview and Learning also share the same content. `frontend/src/components/hub/HubAttemptHistory.jsx:36` — asks users to expand a person and search/order participants even within an already selected learner.

**Observed:** an empty selected record says to clear report filters or try another name. The truncation message advises narrowing dates, but this detail screen has no date-range controls. The displayed snapshot timestamp comes from learner loading, not the report request.

**Recommendation:** give Overview a concise next-action summary; Learning a progression view; Evaluations an attempt timeline; Evidence either an explicit attempt destination or a clearly differentiated view. Remove redundant person selection in scoped mode. Add usable date controls/report navigation for truncation and distinguish report retrieval time from learner retrieval time.

**Acceptance:** each tab has a distinct task, empty-state advice is actionable, and any 500-attempt truncation has an actual recovery route.

### UX-05 — P2: learner mobile navigation still competes with task content

`frontend/src/components/hub/HubLearnerWorkspace.jsx:72` — seven top-level links include My training, Module catalog and Learning workspace. `frontend/src/styles/hub-theme.css:2` — wraps them rather than grouping secondary destinations.

**Visual observation:** at 390px both English and Spanish navigation occupies three rows. On the Spanish learning screenshot, a path card and nested prerequisite/progress panels precede the actual activity, which is below the initial viewport. This is a hierarchy/friction finding, not a reflow failure or measured task-time result.

**Recommendation:** keep a small primary set such as My training, Practice, Evaluations and Results; place catalog/groups in the relevant secondary context. Open the current learning workspace through Continue. Make prerequisite detail collapsible when satisfied and keep the next activity prominent.

**Acceptance:** learner can identify the next activity on a phone without interpreting overlapping destinations; validate with actual task observation. Preserve accessible navigation and active-state indication. Evidence: `spanish-learner-mobile.png`.

### UX-06 — P2: trainer list gives maintenance controls more space than training context

`frontend/src/components/hub/HubAssessmentManagement.jsx:249` — the directory emphasizes username, account status, course selection, Edit and Deactivate, without an at-a-glance learning/evaluation summary. `frontend/src/styles/hub-theme.css:177` — converts every row into a large multi-section card.

**Visual observation:** one synthetic learner card occupies roughly half the mobile screenshot. The record-opening action is visible, an improvement worth retaining, but browsing several learners requires substantial vertical scanning. The pending/applied search indicator is useful; two adjacent count presentations are redundant, and the directory does not display the returned retrieval time.

**Recommendation:** compact identity/status/primary-action cards; put maintenance actions behind an accessible secondary menu or in detail. Add only summary data already available or supplied by a bounded aggregate—never one detail request per learner. Show one count and one retrieval timestamp.

**Acceptance:** search and the first record remain visible at 390×844; actions are keyboard accessible; scanning improves in a multi-record fixture without per-person request fan-out. Evidence: `directory-mobile.png`.

### UX-07 — P2: standalone Coaching eagerly downloads the entire learner directory

`frontend/src/components/hub/HubCoachingWorkspace.jsx:24` — Open coaching calls `getHubPostulanteAccounts()` without parameters. `frontend/src/api/client.js:47` — this overload follows every cursor before returning; the panel then renders all learners in one select.

**Static finding:** this is not a missing-page bug—the helper actually fetches all pages. It creates an avoidable wait and a large selector as the directory grows. The selected-learner coaching flow already avoids this cost.

**Recommendation:** use the searchable, paginated learner directory as the entry point or implement a bounded accessible search selector. Retain manual refresh.

**Acceptance:** selecting one learner does not require completing a traversal of all learners; users can reach a learner beyond the first page through submitted search. No production scale/latency measurement was made.

### UX-08 — P2: selected learner identity falls back to an internal ID

`backend/src/hub/supabaseHubRepository.js:479` — selected-learner response selects only ID and display name before adding learning data. `frontend/src/components/hub/HubLearnerDetail.jsx:79` — displays `username || learnerId`.

**Static contract finding:** the normal response does not provide username, so the detail subtitle falls back to an internal ID. The current synthetic fixture includes username and masks this integration mismatch.

**Recommendation:** include the authorized username in the existing scoped response and use a clear identity subtitle; retain internal IDs in secondary technical details only.

**Acceptance:** real-shaped API fixtures and integration tests show display name plus username, including learners with identical display names. Do not weaken visibility checks.

### UX-09 — P2: new Results and detail controls lack consistent visual hierarchy

`frontend/src/components/hub/HubLearnerResults.jsx:24` — unclassed section heading and Update button do not use the page/control treatments applied elsewhere. `frontend/src/components/hub/HubLearnerDetail.jsx:76` similarly introduces unclassed controls.

**Visual observation:** Results' page title is visually weaker than its subsection headings, and Update resembles plain text. This survived automated accessibility scans because semantic markup can be valid while visual hierarchy remains poor.

**Recommendation:** shared page title, section, primary/secondary button and status components with explicit typography/spacing tokens. Keep the existing restrained teal palette; avoid a decorative redesign. Review controls visually at mobile/desktop sizes in both languages.

### UX-10 — P2: server form errors are presented as a general page notice

`frontend/src/components/hub/HubAssessmentManagement.jsx:95` and `:225` — create failures are sent to a shared status paragraph rather than field-associated errors or a focusable error summary. Native required validation exists, but it does not cover server rejection.

**Static finding:** no field mapping or error-summary focus is implemented in this path. This audit did not simulate every server validation response.

**Recommendation:** retain submitted values; distinguish general failures from field errors; focus a linked summary on failed submit when field errors exist. Associate messages using `aria-describedby` and `aria-invalid`. Avoid automatically resubmitting account creation.

**Acceptance:** keyboard and screen-reader users can locate the rejected field and retry without retyping valid data.

## Internet comparison and project-specific implications

Sources retrieved 11 November 2026. Opinions are paraphrased; no numeric rating is used to claim a particular layout is superior.

| Source | Feedback inspected | Implication for this Hub |
|---|---|---|
| [TalentLMS user reviews, Capterra](https://www.capterra.com/p/132935/TalentLMS/reviews/) | July 2026 reviews praise straightforward content/user assignment but criticize cumbersome reporting; a May 2025 review describes confusion from multiple interfaces. | Preserve direct assignment and a consistent task map; simplify scoped reporting rather than adding another dashboard layer. |
| [Canvas user reviews, Capterra](https://www.capterra.com/p/127214/CANVAS/reviews/) | September 2026 feedback values centralized materials/results but describes scattered information and clutter. A November 2026 review mentions inconsistent course navigation and extra steps to find older information. | Distinct, predictable learner tabs and fewer mobile navigation choices are stronger priorities than additional cards. |
| [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md) | Forms, focus, navigation/state, empty content, localization and interaction feedback provide code-review criteria. | Applied to observable behavior; brand/copy conventions are recommendations, not universal accessibility requirements. |
| [UI UX Pro Max](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | Targeted local search returned Back Button, Active State, Focusable Error Summary and React form-label guidance. | Supports the navigation and form findings; does not prove user-study outcomes. |

## What is working and should remain

- Submitted server search clearly distinguishes unapplied edits; bounded directory pages and explicit Load more are in place.
- Staff mobile navigation is compact. The first learner action is visible on the tested 390px fixture.
- Official submissions remain distinct from scored/unsubmitted results; opening Results does not initiate an assessment in the existing tested flow.
- Manual refresh and retained stale snapshots exist in the overview. Do not replace them with polling.
- The existing accessibility/language suite passes; visible focus, skip navigation, role-specific screens and assessment keyboard paths have useful coverage.
- The attention list describes its limited scope and does not treat missing evidence as failure.

## Recommended execution plan

1. **Protect work and restore recovery:** UX-01 and UX-02, with history navigation and transient-failure regression cases.
2. **Clarify records and results:** UX-03, UX-04 and UX-08; test empty/failed/truncated states and real-shaped response contracts.
3. **Reduce phone task friction:** UX-05, UX-06 and UX-07; compare before/after screenshots with multiple learners and representative bilingual content.
4. **Unify presentation and errors:** UX-09 and UX-10; review page hierarchy, field errors, keyboard focus and loading feedback consistently.
5. **Observe actual use:** use the prepared usability worksheet with trainers/HR and learners. Measure finding evidence, writing coaching, resuming training and understanding official status. Record actual sample size; do not infer success from tests or screenshots.

Human curriculum review, bilingual wording approval and supervised pilot acceptance remain separate. This audit does not close those gates. No functionality was changed as part of the audit.

## Reproduction and evidence

`audit-probes.spec.js.txt` contains the three probes with fixture setup. To rerun, temporarily copy it to `frontend/browser/ux-audit-temp.smoke.spec.js`, set `TREZ_BROWSER_TEST_PORT=4187`, and run `npm --prefix frontend run test:browser -- ux-audit-temp`. Run from the repository root. Remove that temporary test afterward; it is a diagnostic, not an acceptance test. Outputs are written to this audit directory.

Existing suite command: `npm --prefix frontend run test:browser -- hub-accessibility hub-language`. That suite overwrites its historical screenshot paths; the refreshed images were copied here and the historical tracked files restored after this audit.

Evidence: `trainer-observations.json`, `learner-observations.json`, `retry-observations.json`, `directory-mobile.png`, `results-empty-mobile.png`, `empty-evaluations.png`, `spanish-admin.png`, `spanish-learner-mobile.png`.

