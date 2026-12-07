# Training Hub course publishing and account recovery plan

**Plan date** 4 December 2026

**Status** The local pilot build is implemented and technically verified. The supervised staff pilot, hosted rollout, and existing-course conversion are pending.

## Goal

A trainer can create a draft, choose an audience, and submit it for approval from one editor. A learner can resume the right course version from **My training**. Administrators, trainers, and HR can find the accounts they support and help eligible users recover access.

## Workspaces and permissions

Keep the React frontend, Express API, and Supabase database. Open each workspace directly through in-app navigation. Support direct links and browser Back. Map old Hub section links to the corresponding workspace.

- **Studio Admin** opens to **Courses** for staff with authoring access. Group **Courses**, **Assignments**, and **Assets** under **Build & Deploy**. Place **Team & Roles** under **Organization**. Keep system status, account policies, and administrator security settings behind the gear. Preserve existing coaching, reports, evaluations, and cohort tools for the staff who use them.
- **Learner View** opens to **My training**, with one **Resume** action, actual progress, **Assigned to you**, and **Optional courses**. Show the mode switch only to staff entitled to both workspaces. Provide a read-only **Preview as learner** in the course editor.
- Use the avatar menu for **My account**, language, and **Sign out**. Keep language selection available at sign-in. Use solid emerald for primary actions with accessible text contrast.

| Role | Course and assignment access | Password recovery |
| --- | --- | --- |
| Administrator | Author courses, assign across the organization, and approve independent submissions | Reset any account, including other administrators, without a second approval. Every reset is audited. Administrators change their own password through **My account**. |
| Trainer | Author courses and assign live courses to the learners and groups they manage | Reset active learner accounts within their support scope |
| HR | Retain existing HR workspace access | Reset active learner accounts within HR's learner scope (new authority) |
| Learner | Access assigned courses and eligible optional courses | Change their own password or request sign-in help |

Trainers and HR cannot reset staff accounts.

The API checks the actor, action, and target for each request. A **group** is a cohort.

- **Trainer support scope** comes from active, unrevoked trainer–learner assignments or an administrator-approved cohort delegation that covers the learner and the action. A cohort creator or editor cannot grant themselves authority. Adding a learner to a cohort only expands a trainer's authority if an administrator approved that learner's membership for delegation. An administrator can approve the initial roster in bulk. Exclude inactive learners and withdrawn cohort enrolments. Apply the rule at the API and database command boundary, including legacy cohort and assignment commands that can add members or grant training access.
- **HR learner scope** covers all active learner-only accounts. HR can reset those accounts directly from the directory or learner record. Trainers and HR use the same reset dialog, with eligibility checked by the API.
- **Daily work** uses the approved scope automatically. Audience search shows eligible people and cohorts, and the audience panel shows the recipient count. Trainers can assign a live course within scope without an intervening approval. A missing scope grant goes through **Team & Roles** once and applies to later eligible actions.

The [current directory resolver](../backend/src/hub/assignedTrainerVisibilityResolver.js) can return active learners beyond a trainer's support scope. The [current staff reset route](../backend/src/routes/hubRoutes.js) checks the trainer role and the target's learner status. Phase 1 adds the target-scope check before granting HR access. Treat directory visibility and cohort membership as inputs to the check, with delegation recorded separately from ordinary cohort edits.

## Course editor and independent approval

1. **Create and edit.** Open a searchable, filterable course grid immediately. Show a thumbnail, title, available metrics, and a state such as **Draft**, **In review**, **Live**, or **Live · Draft changes**. Offer **+ New Course**, **Edit**, **Assign**, and **Duplicate**. Duplication creates a new draft. Put the module and lesson outline beside an editor that supports formatted text, approved media, and a simple knowledge check. Support keyboard reordering.
2. **Review audience and publish.** Use one panel to check readiness, choose the audience, and preview when access starts. During the pilot the primary action is **Submit for approval** for every course publication. One submission includes the audience and all prepared languages. Eligible admins see it in **Needs review**. Reviewer selection is optional, and the system sends the notification. If nobody is eligible, show that before submission and let the author queue it for later. Once queued, flag it in the administrator queue until someone becomes eligible. The pilot needs an eligible administrator who has not contributed to each release.
3. **Confirm the result.** Show whether the course is in review, live, or live with assignments still processing. Once assignments finish, show the confirmed recipient count and any failures that need attention.

A course has a stable identity, a working draft, and a pointer to its live version. Autosave uses the last known revision to detect edits from another tab or author. Show **Saving**, **Saved**, or **Couldn't save · Retry**. Keep unsaved edits available after a failed request or conflict. Submitting freezes the exact revision for review. When a reviewer requests changes, the system records the decision and comments against the submitted revision, then creates one linked editable draft. **Continue editing** opens it with the content, audience selections, and reviewer comments already in place. Changes require a fresh submission from that draft. Retrying the decision returns the same follow-up draft.

Build on `hub_content_versions` and `hub_content_review_events` for localized revision history and decisions. Add a course release record with stable lesson and knowledge-check IDs across languages, one live release pointer per course, an autosave revision for the working draft, contributor tracking, and links from reviewed revisions to follow-up drafts. See the [governance migration](../supabase/migrations/20260821000000_hub_auth_governance.sql).

A release links the approved English source and any approved Spanish rendition. Apply the [existing bilingual review rules](adr/0010-governed-bilingual-authoring.md) where relevant. For governed lessons, validate the Spanish companion against its exact English source and require its approval before making the matching release live. Where policy permits English-only delivery, display the approved English source and indicate available languages. A Spanish rendition approved later may be attached to that same release only when it matches that exact source and preserves the lesson IDs, completion rules, and grading. Previously approved content remains immutable. Switching languages keeps the same enrolment and progress.

An eligible administrator can complete the required review from one screen. Anyone who edited or submitted the release is ineligible to approve it. Enforce that rule in the database and API. Publication atomically switches the live release pointer, records the decision, and queues assignment and notification work. Retry notification delivery in the background.

## Enrolments, audience rules, and completion

An immutable published release defines module order, lessons, private asset references, and completion criteria. An enrolment points to one release across languages. Existing enrolments stay on their original version. Staff can explicitly assign a later release for required retraining while keeping the original enrolment, progress, and completion on record.

The [existing database](../supabase/migrations/20260820003000_hub_foundation.sql) allows one enrolment per learner and course. For the pilot, add version-specific enrolments for Studio courses and read both types through **My training** and **Assignments**. Keep the existing course, simulator, and assessment paths available while migration is validated.

**My training** shows one card per course and keeps each enrolment reachable. **Resume** continues the most recently studied unfinished enrolment. A newly assigned release appears separately on the same card as **Start required update** while the earlier work remains available. **Training history** shows both completion records. **Assignments** groups records under the course and lets staff expand the learner entry to see each assigned release and its status.

| Audience | Assignment rule |
| --- | --- |
| Selected people or groups | Capture recipients when the author confirms them. Offer an explicit setting to cover future group members. Recheck eligibility and scope at execution. Show any exclusions with a reason and allow a corrected retry. |
| Future new hires | Staff mark an eligible learner during setup. Account activation applies live onboarding rules. The administrator approves an organization-wide onboarding rule with the course or enables it for an already live course. Each eligible activation then runs automatically. Assign existing learners separately when needed. |
| Optional audience | Show the published course to eligible signed-in learners. Starting it creates an enrolment on the current live version. |

Use one enrolment per learner and course release, even if multiple rules overlap, a learner switches language, or a job retries. Enforce this with a database unique constraint and conflict-safe assignment writes. Record which rules applied. Show assignment failures and allow retries in **Assignments**. Show **Not started**, **In progress**, **Completed**, and **Overdue** where a due date applies. Complete a course when the learner finishes its required lessons and passes its required checks. Display formal assessment results separately.

## Account recovery

Put **Reset password** in the searchable people directory and on the learner record. Authorized staff choose the account, confirm once, and receive a code to share securely. At sign-in, **Trouble signing in?** gives the learner a place to enter the code or find the right support contact. Replace the [current temporary-password mechanism](../backend/src/auth/hubAccountService.js) before expanding reset access.

- **Start recovery.** In one database transaction, check authority, place the account in recovery, advance its server-side session generation, replace any existing code, and append the audit event. Generate a random, single-use, short-lived code. Show it once and store only a protected digest. Use shared rate-limit counters per account and per client address.
- **Block normal access during recovery.** Hub sign-in and the shared Hub and simulator identity verifier reject normal access while the account is in recovery. Bind authenticated sessions to the account generation using the verified Supabase session ID. A refresh keeps the original session binding. An expired access token, a refresh-only request, and an already-issued access token all require a valid binding to the current generation. Capture the account generation before password authentication and check it again when registering the verified session ID. Commit only for the same generation and an active account. Validate the binding before issuing Hub cookies, including after refresh. Allow existing valid sessions to transition only at the initial generation, before any recovery has been issued.
- **Complete recovery.** Redeem the code atomically and issue a short-lived session restricted to setting a new password. Coordinate the password update with Supabase, then close recovery only when the update is confirmed. A failed or uncertain provider response leaves recovery pending and supports a safe retry or staff reissue. After completion the learner signs in with the new password, and sessions from before recovery stay invalid. If the code expires, staff can reissue it from the same place.
- **Audit and rollout.** Keep an append-only record of actor, target, time, and outcome. Redact codes and passwords from logs. Confirm existing accounts with legacy username passwords can recover securely before retiring that compatibility path. Use assisted recovery for the pilot. Verified email recovery can follow.

## Pilot rollout

Apply the [account recovery](../supabase/migrations/20261205000000_hub_account_recovery.sql) and [course Studio](../supabase/migrations/20261205001000_hub_course_studio.sql) migrations before running the updated backend. Set `TREZ_HUB_STUDIO_ENABLED=true` in the pilot backend environment to enable course authoring and approval. The flag controls Studio changes. Published learning, progress, and assisted recovery remain accessible while authoring is paused. A backend deployed before the additive migrations keeps the previous sign-in and random administrator-assisted staff reset. The new learner reset and session enforcement activate when the recovery schema becomes available. Retain that schema during application rollback.

Start the pilot with a new course. Existing simulator courses use their original lesson and assessment workflows. Before converting an existing course, compare its enrolments, progress, evidence, and published content in the target environment. The local test database and its fixtures cannot establish that reconciliation for a hosted environment.

Run `npm run verify:local:hub:auth` against a migrated local Supabase project. It checks scoped recovery, previous sessions, independent approval, bilingual course rendering, and learner completion against real authentication and the database. The [SQL assertions](../backend/test/integration/hubStudioAndRecovery.sql) cover recovery generations, overlapping assignments, requested changes, new-hire activation, and retained completion. The [browser checks](../frontend/browser/hub-studio.smoke.spec.js) cover Studio authoring, recovery, and learner resume.

A disposable local Supabase project passed the real-auth integration run. The full Chromium regression suite passed 121 tests in an isolated copy of the frontend. The final focused Studio suite passed four tests covering authoring, direct links, recovery, and learner resume. The production build, same-origin sign-in check, lint, language checks, and 273 backend tests passed.

## Delivery sequence and acceptance

| Phase | Implementation | Acceptance before proceeding |
| --- | --- | --- |
| 1. Navigation and recovery | Direct workspaces, avatar menu, people-directory actions, delegated scope checks, recovery codes, session invalidation, and audit | HR resets eligible learners from both entry points in one dialog. A trainer's ordinary cohort edits never grant new reset authority. Out-of-scope and revoked grants fail. The old password, old access token, and old refresh cannot restore access during recovery. Verify reissue, concurrent redemption, provider failure, successful sign-in with the new password, and audit redaction. |
| 2. Course editor and approval | Course grid, autosave, learner preview, one release across languages, contributor tracking, and review queue | A trainer creates and submits a course from one editor. An eligible admin approves it from one review screen. Contributors cannot approve it. Requested changes open a prefilled linked draft. Existing live training remains available while a replacement is reviewed. Verify conflict recovery and bilingual source matching. |
| 3. Assignments and learner home | Targeted and new-hire assignment, optional courses, resume, and completion tracking | One learner receives one enrolment per release across overlapping rules, retries, and language changes. A trainer can assign a live course within scope without peer approval. An older unfinished enrolment remains resumable after mandatory reassignment, and both completion records remain accessible. Verify optional access and the required lessons and checks. |
| 4. Existing-course migration | Reconcile existing enrolments, progress, content, and assessment evidence before migrating each course type | Existing learners retain access and history. Verify the pilot in English and Spanish. Use additive migrations and a feature flag so Studio authoring can be paused while published learning and recovery stay available. The backend has no feature-flag mechanism today, so add a server-side setting that the API checks; a frontend-only toggle is not enough. |

### Usability acceptance for trainers and course managers

Have a trainer and course manager run the pilot against a real onboarding example in English and Spanish. Observe them creating a draft, assigning an eligible group, submitting from one panel, responding to requested changes, and assigning an already-live course. Have HR reset an eligible learner's password from the directory. Confirm that participants can finish without coaching, manual save or refresh actions, duplicate audience entry, or technical version IDs. Reviewers should reach the submission from the queue and approve it from the same screen. Record elapsed time, where people hesitate, and any repeated steps. Fix blockers and repeat the affected tasks before expanding the pilot.

Include mobile and keyboard checks plus failed saves, notifications, and assignment retries. Review the recovery audit and reconcile course completions before general rollout.
