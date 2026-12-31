# ADR 0016: Five trainer pages built around who needs help

- Status: Implemented locally; not deployed
- Date: 2026-12-29
- Changes the trainer views in [ADR 0012](0012-task-oriented-hub-workspaces.md). RRHH and ADMIN views are unchanged.

## Context

Trainers had thirteen menu entries. Reviewing one learner meant visiting
progress, evaluations, coaching, reports and account management separately, and
reopening a checkpoint was a row in a long table on another page.

## Decision

- The trainer menu has five places: **Today**, **Learners**, **Courses**,
  **Evaluations** and **Simulator**. Related pages are tabs inside them.
- Today is the first page. It lists closed checkpoints without a pass, overdue
  courses, learners without an operator course and unpublished checkpoints, in
  that order, each with one action.
- One learner record holds results, progress, coaching, practice and account
  actions. Reopening a checkpoint happens there and still requires a reason.
- Assign training is one page for operator courses and courses made in the Hub.
  Each keeps its existing server command, limits and eligibility rules.
- Published checkpoint rules are shown as text. Reports and private evidence
  load only when opened.
- `#hub-progress` and `#hub-coaching` open Learners for trainers. All other
  trainer addresses keep working.

`trainerModel.js` derives attention items and status from existing responses.
There is no API, permission or database change.

## Consequences

The learner list endpoint has no last-activity date or current step, so Today
does not report inactivity and lists show progress as a percentage. Checkpoint
records cover the 500 most recent attempt sets; the pages say so when that
limit is reached. RRHH keeps the earlier assessment screens, which share the
report, evidence, limits and learner creation components with the trainer pages.
