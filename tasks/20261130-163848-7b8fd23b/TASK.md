# Fix Docking with disabled ship

- STATUS: TODO
- PRIORITY: 50
- TAGS: game, roadmap, docking
- DEPENDS_ON: 
- ASSIGNEE: 

## Purpose
When boarding a ship, another ship can also board the same ship and captures it and it starts moving off, first limit the number of ships that can dock to 1, also check if the docked ship is now not disabled, is moving etc so undock automatically.

## Acceptance criteria
- [ ] When boarding a ship, another ship can also board the same ship and captures it and it starts moving off, first limit the number of ships that can dock to 1, also check if the docked ship is now not disabled, is moving etc so undock automatically.

## Context and relevant files
[Refactor ship-to-ship docking system](../20261130-163753-30d4948e/TASK.md)

## Progress and decisions
Initial creation from TODO.md migration at 2026-11-30.

### 2026-12-01T12:41:36Z note

Collected user requirements for update: 1. Ship-to-ship docking limit to exactly 1 dock (planets/stations unlimited). 2. Introduce docking request/accept/deny system (currently auto-dock on proximity). Deny if disabled ship already has a dock. 3. Detect concurrent dock attempt and abort incoming autopilot. 4. Extend docking to non-disabled ships (e.g. escort): mutual approach, slow to stop, dock. 5. Post-capture of disabled ship: update DockingContext to escort variant, add 'transfer command' option in UI. 6. Transfer command swaps pilots (player control changes), keep docking UI visible, then undock/fly away. 7. Abort request from either side (attack) or if ship disables mid-request. Related refactor task exists. Review and expand acceptance criteria before starting.

### 2026-12-01T15:55Z design resolution
Single `DockingContext` (with `status: 'pending'|'active'`) reused for all docking. Asymmetric for passive targets (disabled/planets/stations): multiple approaches allowed, first-to-range claims. Symmetric shared context for active escort pairs. Request created immediately on B key. Abort via every-tick `target.dockingContext` check. `hasTransferCommandAction` + `transferCommand()` for pilot swap. Plan: `.kilo/plans/1796128697883-docking-request-and-escort-transfer-plan.md`.

## Completion evidence
