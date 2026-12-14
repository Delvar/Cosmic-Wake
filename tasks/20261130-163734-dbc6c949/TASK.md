# Dock with non-disabled ships

- STATUS: TODO
- PRIORITY: 50
- TAGS: game, roadmap, docking
- DEPENDS_ON: 
- ASSIGNEE: 

## Purpose
Allow docking with other non-disabled ships (for example escorts) to trade or transfer cargo, or to take control of other ships when appropriate. This complements the ship-to-ship docking refactor and expands in-system interaction.

## Acceptance criteria
- [ ] Mutual approach + slow-to-stop for escort pairs
- [ ] Shared DockingContext for non-disabled (symmetric)
- [ ] requestDock/accept/deny for active escorts
- [ ] transfer cargo/crew/fuel while docked
- [ ] pilot swap (take control) post-dock
- [ ] undock/takeoff after transfer

## Context and relevant files


## Progress and decisions
Initial creation from TODO.md migration at 2026-11-30.

### 2026-12-04T15:06:14Z criteria replaced

Full criteria block updated.

### 2026-12-14T09:32:30Z note

Plan 1796508542692 archived (MVP scope). Key implemented decisions: B triggers mutual dock on allied flying escort (isValidDockTarget); single shared DockingContext (requester=initiator owns it); target accepts via AiPilot 'Docking' state + DockWithShipAutopilot (non-requester); both ships use DockWithShipAutopilot + FlyToTarget sub-autopilot; target brakes then waits; initiateDocking activates context and both animate into Landing (no snap — see mutual-dock.md correction); mutual undock via DockingContext.takeOff() calling initiateTakeoff on both; AI holds 'Docking' until context cleared. Deferred: cargo/crew/fuel transfer, pilot swap, request/accept/deny UI. Acceptance criteria updated to reflect MVP (mutual approach + shared context done; full transfer/pilot swap still open).

## Completion evidence
