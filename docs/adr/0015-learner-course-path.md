# ADR 0015: One course path for learners

- Status: Implemented locally; not deployed
- Date: 2026-12-29
- Changes the learner views in [ADR 0008](0008-hub-navigation-and-module-contract.md) and [ADR 0012](0012-task-oriented-hub-workspaces.md). Staff views are unchanged.

## Context

A learner saw the next module, the catalog, every module, targeted training,
progress and evaluations together, each with links of equal weight. A lesson
repeated progress, status and navigation several times. It was hard to tell
what to do next.

## Decision

- The learner menu has three places: **My course**, **Practice** and **Results**.
- My course shows one next step, then the whole course in order. Sections end at
  their checkpoint. A closed step is text, not a link, and names what opens it.
- The separate catalog is removed. `#/catalog` links open My course. Lessons
  remain searchable through Course reference inside a lesson.
- Reading, checklist and confirmation activities use one button, **Complete and
  continue**. It moves on only after the server confirms the save and only if
  the learner has not navigated away. Labs keep their own completion checks.
- Checkpoints open their evaluation page directly from the path. After a failed
  attempt, another attempt is the main action, because sending that result gives
  up the attempts that remain.
- A course still under review says so once, on My course, in place of a
  provisional label on each activity.
- Learners' targeted training loads with the Practice page.

`hubLearningModel.js` derives sections, step numbers and evaluation states from
the existing learning-path and evaluation responses. The server still decides
availability, completion and scores. There is no API or database change.

## Consequences

Module links, saved resume points and unsaved-entry warnings keep working.
Course filters in old catalog links are ignored.
