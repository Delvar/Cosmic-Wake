# Plan: Early docking context + autopilot ownership for planet and asteroid landing

## Goal
Replicate the boarding changes (early `createDockingContext('pending')` on requester, `_ownedDockingContext` guard in autopilot, claim on target when in range, ownership-checked stop/abort) for `LandOnPlanetAutopilot` and `LandOnAsteroidAutopilot`. For asteroids, also add `dockingContext` field + 1-ship claim logic (pending/active) to `Asteroid` class so only one ship can land at a time (no planet-side context on CelestialBody).

## Scope / Files to change (listed before any edit)
- `src/autopilot/landOnPlanetAutopilot.js`
- `src/autopilot/landOnAsteroidAutopilot.js`
- `src/starSystem/asteroidBelt.js` (Asteroid class)
- `src/ship/ship.js` (minor: canLand / initiateLanding reuse pending context like boarding)
- `docs/atlas/flows/landing-and-docking.md` (update ownership section + edge cases)
- No changes to CelestialBody, playerPilot, or dockingContext.js

## Pre-flight checks (run before first edit)
1. `npm run lint` (source only)
2. Manual browser test of current landing (L/M keys) to establish baseline.

## Ordered implementation steps
1. Use `python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json note 20261130-163753-30d4948e "Starting landing context ownership work (extends boarding fix); will also touch asteroidBelt for 1-ship limit"` (pass current revision).
2. Read asteroidBelt.js (Asteroid ctor + any landed state) + ship.js canLand/initiateLanding.
3. Update `LandOnPlanetAutopilot` and `LandOnAsteroidAutopilot`:
   - Add `_ownedDockingContext` + constructor seal.
   - In `start`: validate + create FlyToTarget.
   - In `update` (Flying branch): create pending context early on ship, store ownership, guard against foreign context, claim on target (planet skips claim, asteroid claims like disabled ship) when in range, call initiateLanding.
   - In `stop`: clear only if owned and not completed.
   - In `Landed`: handle any AI post-land logic if needed.
4. In `ship.js`: make `canLand` reject if asteroid already has active foreign context; make `initiateLanding` reuse pending context (status=active) exactly like `initiateBoarding`.
5. Add `dockingContext` + claim logic to `Asteroid` (mirror Ship pattern, no full DockingContext methods needed on asteroid).
6. Run `npm run lint`.
7. Manual browser tests of all boarding edge cases applied to landing:
   - Land on planet → press B (boarding starts, planet context survives).
   - Land on planet → press B → abort autopilot mid-takeoff (must not destroy planet context).
   - AI officer begins takeoff to board → player starts boarding officer's ship (player autopilot must not clear officer context).
   - Same three for asteroid landing (with 1-ship claim enforced).
8. Use msg-task script to `note` completion + evidence on task 20261130-163753-30d4948e.
9. Run `msg-atlas-update` skill on landing-and-docking.md and ship.md.

## Risks / mitigations
- Adding state to Asteroid violates "keep change small" – mitigated by limiting to minimal pending/active + requester check (reuse existing DockingContext class).
- Cross-context abort bugs reappear – mitigated by copying exact ownership guards from BoardShipAutopilot.
- Atlas row only names ship files – asteroidBelt edit noted as explicit scope expansion accepted by user.

## Open questions (none remaining – all resolved)
- Asteroid scope: include now with context on Asteroid only.
- Validation: full lint + browser edge cases + atlas update via skill.
- Task tracking: always via msg_tasks.py script.

## Plan file
`.kilo/plans/1796401833082-landing-docking-context-plan.md`
