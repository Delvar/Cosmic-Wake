# Flow: System travel

## Player goal

Move between Sol, Alpha Centauri, and Proxima Centauri through a jump gate.

## Path

1. Systems and gates are created in `src/core/galaxy.js`.
2. Gate objects and links live in `src/starSystem/starSystem.js` and `src/starSystem/celestialBody.js`.
3. The player key or autopilot is `src/autopilot/traverseJumpGateAutopilot.js`, started from `src/pilot/playerPilot.js`.
4. The ship plays the jump states on `src/ship/ship.js` (`JumpingOut`, `JumpingIn`).
5. NPC traders use `src/job/wandererJob.js` for the same gates.

## State

The ship must be on the gate before the jump starts. The current system on `Game` changes only after the jump completes.

## Check

Press `J` on a gate and confirm the ship appears in the linked system with the camera still following it.
