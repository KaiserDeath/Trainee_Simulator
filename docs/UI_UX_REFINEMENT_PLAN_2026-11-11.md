# Hub UI/UX refinement plan — 11 November 2026

17 November execution update: A1–A4 are implemented. Release verification is recorded in the [refinement report](../outputs/ui-ux-refinement-2026-11-16/REPORT.md); human UX, screen-reader, curriculum and supervised-pilot acceptance remain separate pending gates. Earlier status paragraphs below are historical snapshots.


16 November execution update: Phase 1 has a local implementation and regression evidence in the [A1 report](../outputs/ui-ux-a1-2026-11-16/REPORT.md). Phase 2–5, hosted release checks and human acceptance remain pending. The original planning baseline and 11 November A0 outcome below are retained for context.

Status: Phases 1–4 implemented; Phase 5 release verification in progress; human acceptance pending. Based on the [fresh audit](../outputs/ui-ux-audit-2026-11-11/AUDIT.md) at application revision `0902e5f`. This is the execution plan for audit findings UX-01 through UX-10. It extends the previous UI/UX plan; it does not retrospectively mark its human acceptance gates complete.

Historical 11 November update: the [A0 architecture gate](../outputs/ui-ux-a0-2026-11-11/REPORT.md) found an unresolved history-restoration case. Phase 1 remains unimplemented; the isolated diagnostics are not product acceptance. Original audit evidence is preserved.

Architecture companion: [Hub UX architecture plan](HUB_UX_ARCHITECTURE_PLAN_2026-11-11.md) and [ADR 0013](adr/0013-hub-ux-state-and-presentation-architecture.md). These specify navigation, draft ownership, read/write state, API boundaries and the technical gates for each phase. The architecture is designed but not yet implementation-validated.

## Intended outcome

Trainers can find a learner, understand their situation and record coaching without losing work. Learners can identify their next activity and distinguish practice from official results. Every screen communicates loading, empty, error and stale states clearly. Mobile and desktop share a consistent visual language in English and Spanish.

Scope: Hub navigation, learner directory/detail, coaching, results, shared controls and their supporting API contracts. Preserve scoring, authorization, evidence provenance, policy versions and manual refresh. Existing simulator surfaces retain their own styling; review the transition into the simulator, not an unrequested game-interface redesign. No database migration is expected; confirm before implementation.

## Delivery order and audit coverage

| Phase | Work | Findings | Relative size | Exit condition |
|---|---|---|---|---|
| 1 | Protect coaching drafts and repair retry | UX-01, UX-02 | M | History/navigation and outage regression cases pass |
| 2 | Establish reusable visual and feedback components | UX-09, UX-10 | M | Consistent headers/buttons, field errors, focus and status states |
| 3 | Make learner records/results truthful and task-specific | UX-03, UX-04, UX-08 | L | Distinct tabs, correct identity, useful empty states and scoped timestamps |
| 4 | Simplify mobile navigation, directory and coaching entry | UX-05, UX-06, UX-07 | L | Compact task paths with bounded requests and preserved return state |
| 5 | Verify, deploy and observe use | All | M + participant availability | Technical evidence complete; human outcomes recorded separately |

M/L express relative engineering scope, not calendar promises. Deliver phase 1 independently rather than waiting for the visual work. Keep each later phase reviewable and releasable.

## Phase 1 — Protect work and recover from failure

### Coaching drafts

- Move draft ownership above the detail panel so same-document history navigation cannot silently erase it. Key draft state by authenticated actor and learner; clear it at logout/session identity change. Keep private note bodies in memory, not localStorage, analytics or URL parameters.
- Track actual edits to note fields and the saved baseline. Searching reports or changing unrelated filters must not mark coaching dirty.
- Route explicit links, Back to learners, workspace switching and browser Back/Forward through one leave policy. Provide Stay and Discard choices with keyboard focus restored. Same-learner tabs retain the draft. Use beforeunload as the best available reload/close warning; browser termination cannot guarantee recovery for memory-only drafts.
- Preserve existing idempotency and revision-conflict behavior. An ambiguous save must not be automatically submitted with a new identity. Clear draft/dirty state only after confirmed save or explicit discard.
- Test navigation history mechanics before adopting a router-wide change; preserve existing hash links and avoid duplicate history entries or navigation loops.

### Coaching recovery

- Give coaching its own Retry/Update action and request state. The detail-level Update should clearly indicate which visible dataset it refreshes.
- Retain successful history and typed form values when refresh fails. Show stale timestamp and a real Retry action; distinguish successful zero notes from unavailable notes.
- Prevent outdated requests from replacing a newly selected learner. Refresh must not reset the form.

Primary files: `HubLearnerDetail.jsx`, `HubCoachingWorkspace.jsx`, `HubPage.jsx`; extract a narrowly scoped draft/navigation helper if needed.

Acceptance: reproduce the audit's Back sequence with nonempty text and prove no silent loss; canceled navigation preserves URL/context; confirmed discard and successful save clear correctly; a transient notes failure followed by Retry succeeds without retyping; learner switching cannot expose another learner's draft.

## Phase 2 — Visual system and accessible feedback

### Selected color direction — navy, blue and sky-blue

User-selected direction: replace the Hub's teal accent with navy headings, blue actions and pale sky-blue supporting surfaces. Retain a light workspace for training content and dense records. This supersedes the earlier teal recommendation. Use semantic tokens instead of component-specific colors. These exact pairs were calculated using sRGB relative luminance; rendered hover, disabled, selected and focus states still require verification.

| Role | Foreground/fill | Background | Calculated contrast | Usage |
|---|---|---|---|---|
| Headings | Navy `#0F172A` | Page `#F8FAFC` | 17.06:1 | Page titles and brand text |
| Primary action | White `#FFFFFF` | Blue `#1D4ED8` | 6.70:1 | Continue, Save, primary task action |
| Primary hover/pressed | White `#FFFFFF` | Dark blue `#1E40AF` | 8.72:1 | Deliberate interaction feedback |
| Selected navigation | Dark blue `#1E40AF` | Pale blue `#EFF6FF` | 8.01:1 | Current section plus underline/marker and aria-current |
| Informational panel | Deep sky-blue `#0C4A6E` | Pale sky-blue `#E0F2FE` | 8.24:1 | Neutral guidance and context, not success |
| Body text | Slate `#334155` | Page `#F8FAFC` | 9.90:1 | Main text |
| Secondary text | Slate `#475569` | Page `#F8FAFC` | 7.24:1 | Labels and supporting text |
| Success | Green `#166534` | `#F0FDF4` | 6.81:1 | Confirmed saved/completed state |
| Warning | Amber `#B45309` | `#FFFBEB` | 4.84:1 | Stale data or required attention |
| Error | Red `#B91C1C` | `#FEF2F2` | 5.91:1 | Failed action and invalid field |
| Focus | Blue `#1D4ED8` | White `#FFFFFF` | 6.70:1 | Visible focus, with offset and tested surrounding colors |

White cards on the light page surface; subtle decorative borders. Input boundaries must be independently distinguishable. Do not reuse low-contrast decorative separators as the sole control boundary. Status always includes text and, where useful, an icon. Green must never imply that an unsubmitted score is official.

### Apply the palette by screen and state

- **Shell:** white header, navy identity, light slate page, white/light navigation with pale-blue selected items. Keep language/account controls compact. A full dark theme is outside this increment.
- **Training home and activity:** blue Continue action; progress bars use blue with numeric/text labels; pale sky-blue explains context. Keep reading areas white and reduce nested tinted cards.
- **Directory and learner detail:** navy headings, neutral rows/cards, blue record links, pale-blue active tabs. Account deactivation uses the destructive treatment, not the primary blue treatment.
- **Results and coaching:** clear blue Save/Update actions; informational blue is distinct from confirmed green, warning amber and error red. Preserve status text and icons across all states.
- **Controls:** define default, hover, pressed, focus, disabled, loading and selected tokens centrally. Disabled controls need a recognizable unavailable state and readable label; do not merely lower opacity on the entire component. Links remain identifiable without color alone.

### Color implementation sequence

1. Inventory hardcoded teal values, inline styles, charts, focus rules, selected states and native controls inside Hub scope. Keep simulator/game themes isolated.
2. Map existing CSS variables to semantic tokens for text, page, surface, action, action-hover, selection, information, status and focus. Replace conflicting overrides as each component is migrated.
3. Pilot the new palette with the shared components on learner Results and detail, including loading/empty/error/stale variants. Capture desktop and 390px previews in English and Spanish.
4. Extend the verified tokens to the shell, directory, coaching, learning and admin screens. Check menus, native selects, dialogs, long content and keyboard focus.
5. Validate contrast on actual computed foreground/background pairs, including hover and disabled appearances; inspect focus against both white and blue surfaces. Record before/after screenshots without private learner data.

Palette completion requires consistent semantic usage across the changed Hub screens and no accidental simulator recoloring. The calculated pairs above are design evidence, not a claim that the entire rendered application already meets accessibility requirements.

Typography: retain the current system/Inter fallback stack, with no new font dependency. Target 16px body, 28/32px page titles (mobile/desktop), 20px section titles and 14px supporting labels. Use tabular numerals for scores and counts. Apply a 4/8/12/16/24/32px spacing scale, 8px controls and 12px cards. Avoid deeply nested cards. Use 44px touch targets as a product target, not a blanket claim about the WCAG minimum.

### Reusable components

Introduce or consolidate page header, primary/secondary/destructive button, status notice, empty state, loading state, field error/error summary and snapshot metadata components. Scope CSS to the Hub. Pilot these components on Results and learner detail before extending them to directory/admin forms.

- One primary action per task section; visually obvious secondary controls.
- Field validation: visible label, meaningful input type/name/autocomplete, inline error association and a focusable summary for multi-field server errors. General failures remain general; do not guess a field from arbitrary error text.
- Preserve valid values and focus the first invalid field or linked summary after failed submit. Do not announce errors on every keystroke.
- Loading states identify the pending action; refresh preserves prior data; empty states provide an available next action. Use polite status announcements and intentional alert behavior.
- Keep focus visible and unobscured; respect reduced motion. English/Spanish labels may wrap without clipping.

Primary files: `hub-theme.css`, shared Hub components, `HubAssessmentManagement.jsx`, `HubAdminAccounts.jsx`, locale catalogs. If structured field errors are absent, assess a small API error-contract extension while preserving generic fallback behavior.

Acceptance: page title dominates subsection titles; Update looks actionable; tested color pairs meet text contrast targets; keyboard users locate server validation errors; returning to a form retains inputs; screenshot review covers both languages and control states.

## Phase 3 — Clear learner records and results

### Selected learner record

Persistent header: display name, username, account status where authorized, Back to learners. Internal IDs move to optional technical details. Add username to the already authorized selected-learner response; verify the actual schema and visibility contract. Use real-shaped response fixtures, including duplicate display names.

| Destination | Purpose | Essential content |
|---|---|---|
| Overview | Understand and choose the next action | Assigned training summary, recorded attention reason, links to relevant detail |
| Learning | Review progression | Courses/modules, completed/remaining work, explicit prerequisite or assignment state |
| Evaluations | Review official attempt history | Evaluation, attempt, status, date, score, submission state, link to exact evidence |
| Evidence | Inspect a selected attempt | Explicit attempt selector/deep link, source/policy context, existing authorized evidence |
| Coaching | Record and follow up | Scoped notes, safe draft editor, relevant evidence and targeted training |

Preserve old detail hashes through compatible routing. Extend evidence links with an attempt identifier without exposing restricted content. Remove redundant participant search/group expansion from the single-learner mode; retain multi-person reporting separately.

Give each fetched section its own retrieved time and state. Supply date filters or an explicit link to a learner-filtered report when history is truncated; the recovery must actually retrieve older records within the authorized bounded contract. Show scope and limits. Never label an incomplete result set as a complete lifetime history.

### Learner Results

Provide separate learning, assigned practice and official evaluation sections. Distinguish no assignment, no completed activity, no attempts, scored/unsubmitted and officially submitted. Do not call a score a certification or pass unless the recorded policy/state supports it.

Use useful next steps: resume assigned training, open assigned evaluations, browse available modules where permitted, or a clear instruction to contact the trainer. Do not add a Contact button without a real supported destination. Explain the boundary between assigned practice and free simulator sessions without implying an unavailable consolidated history.

Primary files: `HubLearnerDetail.jsx`, `HubAttemptHistory.jsx`, `HubLearnerResults.jsx`, `supabaseHubRepository.js`, locale files and related contract/browser tests.

Acceptance: each tab serves a distinct task; empty/loading/error/stale/truncated states are actionable; identity matches the actual API; unauthorized identity/attempt access stays denied; Results never starts an attempt; evidence retains original/reconstructed and official/unsubmitted distinctions.

## Phase 4 — Faster mobile and trainer tasks

### Learner navigation and activity layout

Primary destinations: My training, Practice, Evaluations, Results. Keep account/language in the header. Put catalog and groups within My training; Continue opens the current learning workspace directly. Preserve existing URLs and active-state behavior.

At narrow widths, use a compact labeled menu or measured wrapping of the four primary links. Choose after testing Spanish labels at 320px and 390px; do not force an overflowing one-row navigation bar. Avoid adding fixed bottom navigation until safe-area, keyboard and assessment-overlay interactions justify it.

Learning workspace order: course/module identity → next activity and primary action → progress/prerequisite context → remaining curriculum. Keep blocking prerequisites visible; collapse satisfied detail when it adds no immediate decision value. Preserve assessment navigation locks and timer explanations.

### Trainer directory

Desktop: name/username, available training summary, account status and Open learner; secondary maintenance actions remain discoverable. Mobile: compact identity/status row and primary Open learner action. Move assignment/edit/deactivation to detail or an accessible secondary action panel; deactivation retains confirmation.

Keep submitted search, applied-filter indication, Load more, one matching-result count and a retrieval timestamp. Preserve query, loaded pages and scroll when returning. Support shareable non-sensitive filter state where practical; never put credentials or note content in URLs.

Only show learning summaries that the existing bounded response can provide correctly. If unavailable, use a small authorized aggregate query; explicitly measure requests/bytes. Do not add a per-learner fetch or invent zero completion.

### Coaching entry

Replace the all-directory select with the existing search/list selection flow in coaching mode, opening the chosen learner directly at Coaching. Fetch one page at a time and use server search for later learners. A full directory traversal must not be a prerequisite for writing one note.

Primary files: `HubLearnerWorkspace.jsx`, `HubPage.jsx`, `HubAssessmentManagement.jsx`, `HubCoachingWorkspace.jsx`, `client.js`, `hub-theme.css` and locale catalogs.

Acceptance: search and first learner action visible at 390×844; no horizontal page overflow at 320px; multiple records scan more compactly than the audit screenshot; long names and Spanish labels fit; keyboard-only actions work; one learner selection does not fetch all directory pages; deep links and return context survive.

## Phase 5 — Verification, release and actual use

For each slice, add focused behavioral tests for changed risks, not tests that merely mirror markup. Replace the audit's defect-observation assertions with desired-behavior regressions. Use contract-realistic fixtures and failure injection. Preserve historical screenshot artifacts and save new before/after evidence separately.

Before release:

1. Run focused tests, then the full foundation gate and production-build authentication checks. Run real local DB/Auth integration for the username contract or changed data behavior.
2. Inspect desktop and mobile screenshots in English/Spanish at 320px, 390px and representative desktop width; test 200% text, 400%-equivalent reflow, reduced motion, long names and empty/failed/stale states.
3. Run axe and keyboard checks; conduct an actual screen-reader pass for navigation, errors, announcements and draft dialogs. Report any unavailable assistive-technology coverage.
4. Compare route bundle size and fixed-fixture request count/bytes against the pre-change baseline. Reject unbounded directory loading or per-person detail fan-out. Provider monthly egress remains a separate operational measurement.
5. Verify CI on the exact release commit; deploy; verify the exact hosted revision, auth reload, real-shaped selected learner identity, safe retry and key navigation using disposable fixtures; clean them up. Inspect artifacts for real learner data before saving or publishing.

Rollback: retain the last verified release reference, isolate changes into reversible commits, and revert the affected slice if auth, evidence access, assessment start/submission or draft safety regresses. If an unexpected schema change becomes necessary, plan compatibility and rollback before applying it.

Observed validation, coordinated with the configured Capacitador: aim for three trainer/HR participants and five learners where available, report the actual sample, and include English/Spanish and phone use. Proposed targets are at least 80% finding the named learner's evidence within 60 seconds unaided, at least 80% choosing the correct continuation within 15 seconds, no observed coaching draft loss, and every participant correctly distinguishing practice from official submission before a timed attempt. These are targets, not measured outcomes or promises.

Technical completion means all ten findings have implemented behavior plus evidence, or an explicitly documented accepted deferral. Human UX acceptance requires observed results and remediation of material findings. Curriculum approval and supervised pilot acceptance are separately owned by the Capacitador; never infer them from green tests.

## Design basis

The [audit](../outputs/ui-ux-audit-2026-11-11/AUDIT.md) records sampled TalentLMS/Canvas feedback about reporting friction and inconsistent or scattered navigation. This supports investigating clearer task paths, not copying a competitor's layout or claiming their users represent ours.

[Vercel guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md) inform navigation, forms, focus and states. [W3C contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) sets 4.5:1 for normal text and 3:1 for qualifying large text; the plan deliberately uses stronger normal-text pairs.

UI UX Pro Max was consulted for system-wide direction. Its first result suggested a marketing hero/CTA structure; one narrower palette query returned a financial-dashboard scheme. Neither matched this training workspace closely enough to adopt. The palette above follows the user's subsequent blue/sky-blue/navy preference with calculated contrast, not a claimed verified skill recommendation or proof that blue improves task performance. No additional font, animation library, theme framework or paid product is required by this plan.
