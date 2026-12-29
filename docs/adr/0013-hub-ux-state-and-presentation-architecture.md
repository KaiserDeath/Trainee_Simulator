# ADR 0013 — Hub navigation, draft ownership and presentation boundaries

17 November execution update: A1–A4 are implemented. Release verification is recorded in the [refinement report](../../outputs/ui-ux-refinement-2026-11-16/REPORT.md); human UX, screen-reader, curriculum and supervised-pilot acceptance remain separate pending gates. Earlier status paragraphs below are historical snapshots.


Date: 11 November 2026

Status: A1–A4 architecture implemented and locally validated. A5 release verification in progress; human acceptance pending.

## A1 decision update — 16 November 2026

The replacement spike resolves unowned same-document entries using `window.navigation.currentEntry.key` and `traverseTo(key)`, not a guessed delta or overwritten URL. Application browser tests cover legacy entries, Back/Forward, repeated/jumping traversal, Stay/Discard, focus and history length. This supersedes the proposed data-router migration below: the installed router's unknown-delta blocker cannot resolve that case on its own, while native keys permit the smaller adapter. No router or state-management dependency was added.

Coaching editing requires native entry keys/traversal. Browsers lacking them retain read access with an explicit update-browser message; they are not given a partial guard. Cross-document exits/reload use best-effort native beforeunload protection. The draft remains in actor/learner-scoped session memory above panels. Read refresh and explicit command state are separate; ambiguous writes retain their frozen key/payload.

The navigation/draft/read-write boundary is implemented locally for A1. The broader presentation and record architecture remains Proposed until A2–A5 are delivered. See the [A1 evidence and limits](../../outputs/ui-ux-a1-2026-11-16/REPORT.md); no hosted deployment or human acceptance is implied.

## A0 evidence update — 11 November 2026

The [A0 experiment](../../outputs/ui-ux-a0-2026-11-11/REPORT.md) rejected the marker-only navigation candidate for pre-adapter same-document history entries. Owned Back/Forward restoration worked in the isolated prototype; unknown entries lacked a reversible delta. The installed React Router blocker has the same unowned-entry limitation, so wrapping existing hash writes is insufficient.

Decision for the next spike: use the existing data-router dependency at the application navigation boundary and migrate Hub transitions as one owned flow, while separately proving treatment of legacy/unowned entries. This is a replacement validation direction, not an accepted implementation. A1 is not integrated; this ADR remains Proposed. Canonical username mapping and coaching acknowledgement/retry source contracts are documented in the report; local SQL execution was unavailable because Docker was not running.

## Context

The [UI/UX audit](../../outputs/ui-ux-audit-2026-11-11/AUDIT.md) reproduced draft loss on browser Back and ineffective coaching retry. It also identified mixed record/report responsibilities, empty-state gaps and inconsistent presentation. The [UI/UX plan](../UI_UX_REFINEMENT_PLAN_2026-11-11.md) requires a blue visual system and simpler task paths while preserving existing security and assessment behavior.

## Proposed decision

Evolve the existing React/Node application. Centralize Hub navigation behind a compatible hash-route adapter, elevate coaching drafts into actor/learner-scoped memory above route panels, separate server reads from save commands, and use explicit single-page directory queries. Introduce shared accessible UI components consuming scoped navy/blue/sky-blue semantic tokens. Extend existing authorized API responses additively where necessary.

The [architecture plan](../HUB_UX_ARCHITECTURE_PLAN_2026-11-11.md) defines ownership, state transitions, API boundaries, dependencies and acceptance gates. It is the detailed specification for this decision.

## Alternatives considered

- More component-local click guards: insufficient for browser history and parent unmounts.
- Persistent browser coaching drafts: would improve crash recovery but retain private content beyond the intended session; excluded from this increment.
- Full router/state/query-framework migration: broader risk than the measured defects justify; consider only if the bounded navigation spike fails, with a separate decision.
- Server autosave: changes persistence and revision semantics; unnecessary to fix the present explicit-save workflow.
- New dashboard APIs and complete-directory selectors: add load and redundant contracts; prefer existing bounded endpoints and scoped reads.

## Consequences

Draft lifetime becomes explicit; refresh cannot erase edits; visual changes remain separate from scoring and authorization. Shared controls reduce inconsistent states. The navigation adapter has a nontrivial history-restoration risk and requires a dedicated prototype/test gate. Session-memory drafts cannot survive browser termination. Optional aggregate summaries may require additional backend work and must not be represented as implemented.

## Validation before acceptance

Demonstrate correct Back/Forward/Stay/Discard behavior, identity cleanup, save retry/conflict semantics, real-shaped username mapping, and report truncation recovery. Pass focused tests and applicable full/local/hosted release checks. Update this ADR with actual commits/evidence when implemented; human usability and curriculum acceptance remain separate.
