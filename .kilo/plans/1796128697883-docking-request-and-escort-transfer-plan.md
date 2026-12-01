# Docking Request + Escort Transfer Plan (combined with shared-context refactor)

## Goal
Implement the requirements from both linked tasks using a single `DockingContext` object that holds pending + active state. This solves the disabled-ship race, enables mutual escort docking, supports transfer-command after capture, and enforces the 1-dock limit.

## Key Decisions (all resolved)
- Single `DockingContext` (add `status: 'pending'|'active'`) reused for every docking process; no new `DockingRequest` class.
- Asymmetric for passive targets (disabled ships, planets, stations, motherships): multiple ships may approach; first to reach range claims the dock and forces the context onto the target.
- Symmetric shared context for active pairs (escorts): both ships receive the same pending context on request; either side cancel aborts both.
- Request/claim created immediately on B key / `requestDock`.
- Abort detection: every-tick check in autopilots (`target.dockingContext != null` or status active) → stop autopilot.
- Post-capture: `hasTransferCommandAction` + `transferCommand()` swaps pilots and keeps UI open.
- **DockingContext holds both ships** (`requester` + `target`) so autopilots can recognise their own context.
- **Abort cleans up** both ships' `dockingContext` references.
- Out of scope: multi-escort follow-up cleanup, fighter return logic, station/planet landing changes.

## Ordered Tasks for Implementation Agent
1. Read (only): `src/ship/dockingContext.js`, `src/ship/ship.js:751` (canBoard/initiateBoarding), `src/autopilot/boardShipAutopilot.js`, `docs/atlas/modules/ship.md`, `docs/atlas/flows/landing-and-docking.md`, and the two TASK.md files.
2. Extend `DockingContext` constructor and `createDockingContext` to accept a `status` parameter (default 'active'); add `hasTransferCommandAction` flag.
3. Add `requester` and `target` references to `DockingContext`.
4. Add `requestDock(targetShip)` on Ship that creates a pending context on the requester (and on target for mutual pairs) and starts the appropriate autopilot.
5. Modify `canBoard` / boarding check to reject when target already has an active dockingContext **from a different ship**.
6. Update `BoardShipAutopilot` to recognise its own shared context and continue; abort only when target has a different active context. Claim dock on first-to-range for disabled targets.
7. Implement `transferCommand()`: swap `pilot` references, update UI window binding, leave context open.
8. Add abort-on-state-change guards (disabled mid-request, attacked) in the autopilot update paths; on abort, clear `dockingContext` on both ships.
9. Run `npm run lint` and test manually in browser (B key on disabled ship, escort mutual dock, capture + transfer, concurrent approach abort).
10. Manually expand the acceptance criteria and progress note in `tasks/20261130-163848-7b8fd23b/TASK.md` (and the linked refactor task) to record the resolved asymmetric/symmetric request model and single `DockingContext` reuse.

## Risks & Validation
- Risk: pilot swap leaves escort jobs pointing at wrong ship (explicitly out of scope for this plan).
- Validation: browser manual test + `npm run lint` only (no game test suite).
- All changes reuse existing `DockingContext`, `createDockingContext`, pilot/autopilot patterns.

## Open Questions
None — all decisions resolved with user.

Plan file: `.kilo/plans/1796128697883-docking-request-and-escort-transfer-plan.md`
