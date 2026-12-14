# Flow: Landing and docking

## Player goal

Land on a planet or asteroid, board a disabled ship, dock to transfer and repair, or dock with a flying ship.

## Path

1. The interaction key is handled by `src/pilot/playerPilot.js`.
2. If the ship is not already on a valid object, the matching autopilot runs: `landOnPlanetAutopilot.js`, `landOnAsteroidAutopilot.js`, `boardShipAutopilot.js`, or `dockWithShipAutopilot.js` (mutual dock with a flying ship).
3. Contact and landed state are on `src/ship/ship.js`.
4. Shared docking actions are on `src/ship/dockingContext.js`: takeoff, repair, mining, capture.
5. The landed window is `src/ui/uiDomWindowDocking.js`.

## State

`Ship` moves through `Flying`, `Landing`, `Landed`, and `TakingOff`. Boarding a disabled ship also uses `DockingContext`. Two ships must not both own the same dock. AI ships use a `Docking` pilot state (outside the job machine) so jobs cannot clobber a mutual-dock autopilot.

## Check

Land with `L` or `M`, board/dock with `B`, and confirm the docking window opens only when landed or docked.

## Mutual ship-to-ship dock

A player flying ship targeting a flying ship that is escorting them can press `B` to initiate a mutual dock. `src/pilot/playerPilot.js` creates one `DockingContext` owned by the requester (the player) and shares it with the target ship; the target accepts and enters the `Docking` pilot state. Both ships get a `DockWithShipAutopilot` (`src/autopilot/dockWithShipAutopilot.js`) and approach each other, with the target braking to a standstill before docking. Both ships run their own landing animation into `Landed`; the target does not snap to `Landed`. The shared context has `requester` set to the initiator and `target` set to the other ship, so only the requester owns/disposes the context. Once docked the docking UI shows a single Undock/take off button; clicking it calls `takeOff()` which also initiates takeoff on the target ship, returning both to `Flying`.

The step-by-step flow is in [mutual-dock.md](mutual-dock.md).

## Ownership and Cleanup

A `DockingContext` belongs to the code that created it. `BoardShipAutopilot`, `LandOnPlanetAutopilot` and `LandOnAsteroidAutopilot` each record ownership via an internal `_ownedDockingContext` reference and only clear a context they own. Asteroids also hold a `dockingContext` (1-ship claim via pending/active). This prevents one operation from destroying another's context.

The context must remain valid for the entire `TakingOff` animation. It is only destroyed when the ship finally enters the `Flying` state (`updateTakingOff` calls `destroyDockingContext` on completion).

### Documented edge cases

- Landed on planet → press `B` (boarding autopilot starts) — the planet context must survive until the ship reaches `Flying`.
- Landed on planet → press `B` → part-way through takeoff the player aborts the autopilot — the boarding autopilot must not clear the planet context.
- AI officer begins takeoff to board a disabled ship; while still `TakingOff` the player starts boarding the officer’s ship — the player’s autopilot must not clear the officer’s context.

In all cases the boarding/landing autopilot must wait (or abort cleanly) rather than destroy a context it does not own. The context is always cleared after a successful undock/takeoff completes. Asteroid landings now enforce single-ship claim.
