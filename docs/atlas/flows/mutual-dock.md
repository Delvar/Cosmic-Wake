# Flow: Mutual ship-to-ship dock

## Player goal

Dock the player ship with an allied (escort) flying ship by pressing `B` while the escort is the current target.

## Path

1. The `B` key is handled by `src/pilot/playerPilot.js` (`handleBoardingShipSelection`).
2. The target must be a `Ship`, `Flying`, in the same system, with an `Allied` relationship with the player ship (`PlayerPilot.isValidDockTarget`).
3. The player ship calls `Ship.requestDocking(target)` (outbound). This creates one pending `DockingContext` (`target` = the other ship, `requester` = the player ship, status `pending`) and stores it on the player ship's `pendingDockingContext`; it then asks the other ship to accept.
4. The other ship's pilot accepts: `AiPilot.requestDocking(requester, context)` requires the other ship to be `Flying` and allied with the requester. The other pilot enters the `Docking` pilot state via `changeState('Docking', new DockWithShipAutopilot(otherShip, requester, context))`. (`PlayerPilot.requestDocking` does not auto-accept inbound requests.)
5. The player pilot assigns the shared context's autopilot with `setAutopilot(new DockWithShipAutopilot(playerShip, targetShip, sharedContext))`. AI pilots use `changeState()` for the same, which routes through `setAutopilot()`.
6. Each ship now has a `DockWithShipAutopilot` for the other ship, sharing the one `DockingContext`. Each `DockWithShipAutopilot` drives the approach with a `FlyToTargetAutopilot` sub-autopilot. The target brakes to a standstill, then holds position.
7. When docking is possible (`Ship.canDock`), the first `Ship.initiateDocking(target)` call activates the shared `DockingContext` (status `active`), assigns the shared context to the other ship, and invokes the other ship's `initiateDocking`, so both ships transition to the `Landing` state and run their own landing animation onto each other.
8. Both ships finish the `Landing` animation into `Landed`. Each `DockWithShipAutopilot` reaches `Docked`, marks itself complete and stops.
9. The player pilot clears its autopilot once the `DockWithShipAutopilot` reports complete (`setAutopilot(null)`).

## State

`DockWithShipAutopilot` state machine (per ship):

- `Approaching`: drive towards the other ship using the approach sub-autopilot.
- `Braking`: brake until the other ship is at a standstill.
- `Waiting`: the target holds position until the shared docking context is active.
- `Docking`: while the ships are still `Flying`, docking is initiated via `Ship.initiateDocking` once possible; the target keeps braking while it is `Flying`.
- `Docked`: both ships landed; the autopilot completes and stops.

Both ships run their own landing animation into `Landed`; the target does not snap to `Landed`.

The shared `DockingContext` has `requester` set to the initiating ship and `target` set to the other ship, so only the requester owns and disposes the context. After docking, the docking window offers Undock/take off; `takeOff()` initiates takeoff on the requester and, while the target is `Landed`, on the target too.

## Check

With an allied (escort) flying ship in range, target it and press `B`. Both ships approach, brake, dock (both animate into `Landed`), and the docking window offers Undock/take off; Undock returns both ships to `Flying`.

## Files

- `src/pilot/playerPilot.js`
- `src/pilot/aiPilot.js`
- `src/ship/ship.js` (`requestDocking`, `initiateDocking`, `canDock`)
- `src/ship/dockingContext.js`
- `src/autopilot/dockWithShipAutopilot.js`
- `src/autopilot/flyToTargetAutopilot.js`
