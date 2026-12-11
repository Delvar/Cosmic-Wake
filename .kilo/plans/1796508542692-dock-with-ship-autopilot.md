# Plan: Dock with non-disabled (flying) ships

Task: `tasks/20261130-163734-dbc6c949/TASK.md` — Dock with non-disabled ships.
Status: planning (implementation-ready). Scope: MVP only — mutual approach, shared DockingContext, docking UI with single take off/undock. Deferred to follow-ups: cargo/crew/fuel transfer, pilot swap, requestDock/accept/deny negotiation.

## Goal

Player targets a flying (non-disabled) ship, presses `b`/`B`, and initiates mutual docking. Both ships get a `DockWithShipAutopilot`, approach each other, slow to docking speed, then dock. Both ships reference ONE shared `DockingContext` (requester = initiator, usually the player; target = the other ship). The requester owns the context; the target accepts it and uses it in its autopilot. This single-ownership model prevents the ping-pong where both ships try to move cargo/disagree. Once docked the docking UI shows a single Undock/take off option; undocking returns both ships to flying.

## Decisions (resolved)

1. **Trigger key:** Reuse `b`/`B` (same as boarding). If the targeted ship is flying and a valid dock target (allied / player's escort), start mutual dock; if disabled, existing boarding behaviour applies. Player must be `Flying` to initiate.
2. **AI acceptance:** Player-escorting escorts always accept. No accept/deny UI in MVP.
3. **Single shared DockingContext:** One `DockingContext` instance created by the requester (`createDockingContext(target=otherShip, requester=this)`), then the same instance is assigned to the target ship's `dockingContext`. `context.requester` = initiator, `context.target` = other ship. The target does NOT create/dispose the context (no ownership) — it only references it.
4. **AI ship kept in dock autopilot:** Add an AiPilot `'Docking'` state (outside the Job state machine) with an `updateDocking` handler that runs the `DockWithShipAutopilot`. While `pilot.state === 'Docking'`, `updateJob` is not invoked (`aiPilot.update` only runs `stateHandlers[this.state]`), so jobs (`OfficerJob`/`EscortJob`) cannot clobber the autopilot. When docked, the AI holds `'Docking'` until `ship.dockingContext === null` (undock), then returns to `'Job'`.
5. **Who animates:** Only the requester runs the `Landing` animation onto the target. The target ship snaps directly to `Landed` (position/angle matched to requester) with no animation, to avoid both ships animating onto each other.
6. **No docked position ping-pong:** `Ship.updateLanded` currently copies `target.position/angle` for both sides when target is a Ship, which would oscillate (player copies AI, AI copies player). Guard it so only the non-requester (docked target) follows the requester; the requester is the dock anchor.
7. **UI:** No new buttons. Existing `uiDomWindowDocking` already shows only Undock when `target instanceof Ship` (`hasUndockAction=true`, `hasTakeOffAction=false`). Gate `hasCaptureAction` on `target.state === 'Disabled'` so Capture does not show for mutual dock with a flying ship.
8. **Mutual undock:** `DockingContext.takeOff()` calls `requester.initiateTakeoff()` and, when `target instanceof Ship` and `target.state === 'Landed'`, also `target.initiateTakeoff()`. Both ships then run `updateTakingOff` → `Flying` → `destroyDockingContext()`. `dispose()` → `clearFromShips()` clears both references once both are `Flying`.

## Affected files

New:
- `src/autopilot/dockWithShipAutopilot.js` — `DockWithShipAutopilot extends Autopilot<Ship>`: validation (flying Ship, same system, no foreign active dock context on either ship), sub-pilot `FlyToTargetAutopilot` to target at `Ship.LANDING_SPEED` within `target.radius`. On arrival: ensure shared context exists with `status='active'`; if `this.ship === context.requester` → `setState('Landing')` (animate onto target); else → `setState('Landed')` directly (snap to requester). `completed` when own ship is `Landed` and context status active. `stop()` clears the context only if this ship owns it (is the requester) and not completed.

Edits:
- `src/ship/dockingContext.js` — `hasCaptureAction` gated on `target.state === 'Disabled'`; `takeOff()` extends to `target.initiateTakeoff()` when target is a Landed Ship (mutual undock).
- `src/ship/ship.js` — `updateLanded` Ship-target branch: only copy target position/velocity/angle when `this.dockingContext.requester !== this` (avoid requester/target ping-pong).
- `src/pilot/aiPilot.js` — add `'Docking'` to `stateHandlers` + `updateDocking(deltaTime, gameManager)`: return to `'Job'` if `ship.dockingContext === null`; hold if `ship.state === 'Landed'`; run autopilot while active; on complete/error return to `'Job'`.
- `src/pilot/playerPilot.js` — in `handleBoardingShipSelection`, add branch: targeted flying ship that is a valid dock target → create shared `DockingContext` on player, assign same instance to target, set player autopilot `DockWithShipAutopilot(player, target)`, set target pilot state `'Docking'` with `DockWithShipAutopilot(target, player)`. Add `PlayerPilot.isValidDockTarget` static (Flying Ship, same system, allied). Import `DockWithShipAutopilot`.
- `src/core/game.js` — no change (`updateDockingUI` already shows when player ship has `dockingContext` and state `Landed`).
- `src/ui/uiDomWindowDocking.js` — no change.

Docs to update (behaviour changed):
- `docs/atlas/flows/landing-and-docking.md` — add mutual ship-to-ship dock path and `'Docking'` AI state; note single shared context owned by requester.
- `docs/atlas/modules/ship.md` — note symmetric ship-to-ship DockingContext and `updateLanded` requester anchor.

## Task list

1. Create `src/autopilot/dockWithShipAutopilot.js` (`DockWithShipAutopilot`).
2. Edit `src/ship/dockingContext.js`: `hasCaptureAction` gated on Disabled; `takeOff()` mutual ship undock.
3. Edit `src/ship/ship.js`: `updateLanded` requester-anchor guard for Ship targets.
4. Edit `src/pilot/aiPilot.js`: add `'Docking'` state + `updateDocking`.
5. Edit `src/pilot/playerPilot.js`: `b` key mutual-dock initiation on valid dock targets; `isValidDockTarget` static.
6. Run ESLint on all changed/new files; fix findings.
7. Manual browser verification: target player escort, press `b`, both approach and dock, UI shows single Undock, click Undock → both flying and contexts cleared.
8. Update atlas docs (`flows/landing-and-docking.md`, `modules/ship.md`).

## Risks

- Context lifetime with single shared instance: `clearFromShips()` has state guards requiring `Flying`/`Disabled` to null references; `destroyDockingContext` is called only after `setState('Flying')` in `updateTakingOff`, so guards pass. Both ships' `updateTakingOff` may dispose; the second is a no-op because `clearFromShips` already nulled references.
- AI job re-entrancy: `'Docking'` state skips `updateJob`, so jobs can't clobber the autopilot while docking.
- `updateLanding` on the AI ship is avoided (AI snaps directly to `Landed`), so no `target === self` animation drift.
- Circular `updateLanded` copying between two Landed ships referencing each other is prevented by the requester-anchor guard.
- `canBoard`/`initiateBoarding` require `Disabled` and are not reused for flying-ship dock; separate dock path.

## Validation

- `npm run lint -- src/autopilot/dockWithShipAutopilot.js src/ship/dockingContext.js src/ship/ship.js src/pilot/aiPilot.js src/pilot/playerPilot.js` (exit 0).
- Browser: serve repo root, target a player escort, press `b`, confirm both ships slow and dock, docking UI opens with a single Undock button, click Undock confirms both return to `Flying` and contexts cleared.

## Open questions

None remaining — scope, trigger, single shared context, AI retention, animation ownership, and UI behaviour are resolved above.
