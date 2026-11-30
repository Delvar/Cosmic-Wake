# Flow: Flight and combat

## Player goal

Fly the interceptor, select a ship, and fight or follow it.

## Path

1. `index.html` loads `src/core/game.js`.
2. `Game` creates the galaxy, the player ship, and a `PlayerPilot`.
3. Keys are handled from `Game` into `src/pilot/playerPilot.js`.
4. The pilot sets an autopilot or applies thrust, rotation, and fire on `src/ship/ship.js`.
5. Attack steering is `src/autopilot/attackAutopilot.js` and related attack autopilots.
6. Shots are spawned by `src/weapon/` and updated by `src/starSystem/projectileManager.js`.
7. Hostile reaction for NPC ships is `src/pilot/aiPilot.js`, not the job.

## State

- Player control stays on `PlayerPilot` until an autopilot is selected.
- AI combat uses the pilot states `Attack`, `Flee`, and `Avoid`.
- A ship with no hull moves to `Disabled` on `Ship`.

## Check

Serve the repo and fly in the browser. Fire with Space, attack with `A`, and confirm the target window in `src/ui/uiDomWindowTarget.js`.
