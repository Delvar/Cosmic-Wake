# Codebase atlas

This folder helps developers and AI agents understand the app before changing code.

Read any atlas page or source file at any time when needed for the change. Start with the matching row, then read its module page and named files. If coverage is missing or insufficient, go directly to the code.

| Change | Open |
| --- | --- |
| Static checks and check configuration | [testing.md](testing.md), `package.json`, `eslint.config.mjs`, `jsconfig.json` |
| Frame loop, input wiring, startup | [modules/core.md](modules/core.md), `src/core/game.js` |
| Systems, planets, gates, world setup | [modules/core.md](modules/core.md), `src/core/galaxy.js`, [modules/starSystem.md](modules/starSystem.md) |
| Ship physics, cargo hold, landing state | [modules/ship.md](modules/ship.md), `src/ship/ship.js` |
| Docking, boarding, mining, repair | [modules/ship.md](modules/ship.md), `src/ship/dockingContext.js`, [flows/landing-and-docking.md](flows/landing-and-docking.md), [flows/mutual-dock.md](flows/mutual-dock.md) |
| Player keys and assisted flight | [modules/pilot.md](modules/pilot.md), `src/pilot/playerPilot.js` |
| AI personality and combat reaction | [modules/pilot.md](modules/pilot.md), `src/pilot/aiPilot.js` |
| Long-running NPC role | [modules/job.md](modules/job.md) |
| Steering, attack, land, jump, flee | [modules/autopilot.md](modules/autopilot.md) |
| Floating cargo, shots, particles | [modules/starSystem.md](modules/starSystem.md) |
| Guns and turrets | [modules/weapon.md](modules/weapon.md) |
| HUD, starfield, camera | [modules/camera.md](modules/camera.md) |
| DOM windows | [modules/ui.md](modules/ui.md) |
| Per-frame allocations | [performance-guidelines.md](performance-guidelines.md), [hazards.md](hazards.md) |

Then read [change-guidance.md](change-guidance.md) only if the edit touches shared patterns, and [testing.md](testing.md) before checking behaviour. system-overview.md and app-structure.md are the wider map if the table does not name the area.

When making a change:

1. Identify the relevant flow or module.
2. Read the relevant docs.
3. Inspect the actual source files.
4. Make the smallest safe change.
5. Run the relevant tests.
6. Update docs if the behaviour or structure changed.

Important:

- The source code is the source of truth.
- These docs are here to reduce blind exploration, not replace reading code.
- If these docs are wrong or stale, update them or flag the issue in the PR.

## Coding conventions

Before editing code, read:

- coding-conventions.md

This file defines project-specific JavaScript, JSDoc, import, naming, state machine, object sealing, and canvas rendering conventions.

## Project planning

Agent work is tracked under `tasks/` with the `msg-task-*` skills. Read `project-planning.md` before adding or updating a task. Do not keep a second backlog in the atlas.

## Suggesting atlas improvements

If a page is stale, missing coverage, or ambiguous, edit it or add a note in the relevant task. Use the code as the source of truth when docs and source disagree.
