# Flow: Cargo

## Player goal

Pick up, jettison, or mine cargo, and have AI ships do the same.

## Path

1. Hold contents and jettison live on `src/ship/ship.js`.
2. Floating containers live in `src/starSystem/cargoContainer.js` and `cargoContainerManager.js`.
3. Player collection autopilot is `src/autopilot/cargoCollectorAutopilot.js`.
4. AI collection is the `Collecting` state on `src/pilot/aiPilot.js`.
5. Mining writes into the hold from `src/ship/dockingContext.js` while landed on an asteroid.
6. Cargo types and prices are `src/core/commodity.js`.

## State

Pickup must check free capacity and leave excess in space. Destroyed ships jettison what they were carrying.

## Check

Fly over a container, press `C` to collect, and press `d` or `P` for jettison and retrieval. Confirm the log in `src/ui/uiDomWindowLog.js`.
