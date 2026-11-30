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
