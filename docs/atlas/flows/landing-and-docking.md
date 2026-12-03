# Flow: Landing and docking

## Player goal

Land on a planet or asteroid, board a disabled ship, or dock to transfer and repair.

## Path

1. The interaction key is handled by `src/pilot/playerPilot.js`.
2. If the ship is not already on a valid object, the matching autopilot runs: `landOnPlanetAutopilot.js`, `landOnAsteroidAutopilot.js`, or `boardShipAutopilot.js`.
3. Contact and landed state are on `src/ship/ship.js`.
4. Shared docking actions are on `src/ship/dockingContext.js`: takeoff, repair, mining, capture.
5. The landed window is `src/ui/uiDomWindowDocking.js`.

## State

`Ship` moves through `Flying`, `Landing`, `Landed`, and `TakingOff`. Boarding a disabled ship also uses `DockingContext`. Two ships must not both own the same dock.

## Check

Land with `L` or `M`, board with `B`, and confirm the docking window opens only when landed or docked.

## Ownership and Cleanup

A `DockingContext` belongs to the code that created it. `BoardShipAutopilot` records ownership via an internal `_ownedDockingContext` reference and only clears a context it owns. This prevents one operation (e.g. a planet landing) from being accidentally destroyed by another (e.g. a boarding attempt).

The context must remain valid for the entire `TakingOff` animation. It is only destroyed when the ship finally enters the `Flying` state (`updateTakingOff` calls `destroyDockingContext` on completion).

### Documented edge cases

- Landed on planet → press `B` (boarding autopilot starts) — the planet context must survive until the ship reaches `Flying`.
- Landed on planet → press `B` → part-way through takeoff the player aborts the autopilot — the boarding autopilot must not clear the planet context.
- AI officer begins takeoff to board a disabled ship; while still `TakingOff` the player starts boarding the officer’s ship — the player’s autopilot must not clear the officer’s context.

In all cases the boarding autopilot must wait (or abort cleanly) rather than destroy a context it does not own. The context is always cleared after a successful undock/takeoff completes.
