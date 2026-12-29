# ADR 0014: Operator simulator inside the Training Hub

- Status: Implemented locally; not deployed
- Date: 2026-12-28

## Context

Trainers configured the simulator and reviewed its sessions at `/trainer`, a
separate dark console with its own navigation and no route back. The Hub linked
to it only from Reports. Signed-in learners were asked for their name again,
although the server replaces it with the account name. Sessions already had an
explicit account link (`hub_simulator_sessions`) that no trainer view used.

## Decision

- The Hub owns trainer navigation. A TRAINER sees a **Simulator** group:
  `#hub-simulator` (sessions), `#hub-simulator/session/:id`,
  `#hub-simulator-statistics` and `#hub-simulator-settings`.
- `DashboardPage` stays the single console. The Hub passes it a `route` and it
  adopts Hub tokens. When sign-in is required, `/trainer` becomes
  `#hub-simulator`. The standalone page remains for the identity-free prototype.
- `GET /api/trainer/sessions` adds `learner: {id, displayName} | null` from the
  explicit link and accepts `learnerId`. A name is never matched to an account.
- Settings use an explicit, validated save. Failed loads show no editable
  defaults, because saving those would replace the real configuration.
- Learners enter through Hub Practice, start with their account name, can resume
  a running session, and always have a link back.

Simulated back office and game windows keep their own appearance.

## Consequences

Permissions are unchanged: simulator tools remain TRAINER-only and the server
enforces it. There is no migration. The interface tolerates an older API that
does not return `learner`; those sessions appear as unlinked and the learner
record's Simulator tab is empty until the backend is deployed.
