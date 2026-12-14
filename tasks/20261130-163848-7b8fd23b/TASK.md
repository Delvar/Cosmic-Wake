# Fix Docking with disabled ship

- STATUS: TODO
- PRIORITY: 50
- TAGS: game, roadmap, docking
- DEPENDS_ON: 
- ASSIGNEE: 

## Purpose
When boarding a ship, another ship can also board the same ship and captures it and it starts moving off, first limit the number of ships that can dock to 1, also check if the docked ship is now not disabled, is moving etc so undock automatically.

## Acceptance criteria
- [ ] 1-dock limit on disabled ships (pending/active claim)
- [ ] requestDock/abort on concurrent dock attempt
- [ ] undock auto when target no longer disabled/moving
- [ ] transferCommand post-capture for pilot swap
- [ ] clearFromShips ownership guards
- [ ] extend to non-disabled escort docking

## Context and relevant files
[Refactor ship-to-ship docking system](../20261130-163753-30d4948e/TASK.md)

## Progress and decisions
Initial creation from TODO.md migration at 2026-11-30.

### 2026-12-01T12:41:36Z note

Collected user requirements for update: 1. Ship-to-ship docking limit to exactly 1 dock (planets/stations unlimited). 2. Introduce docking request/accept/deny system (currently auto-dock on proximity). Deny if disabled ship already has a dock. 3. Detect concurrent dock attempt and abort incoming autopilot. 4. Extend docking to non-disabled ships (e.g. escort): mutual approach, slow to stop, dock. 5. Post-capture of disabled ship: update DockingContext to escort variant, add 'transfer command' option in UI. 6. Transfer command swaps pilots (player control changes), keep docking UI visible, then undock/fly away. 7. Abort request from either side (attack) or if ship disables mid-request. Related refactor task exists. Review and expand acceptance criteria before starting.

### 2026-12-01T15:55Z design resolution
Single `DockingContext` (with `status: 'pending'|'active'`) reused for all docking. Asymmetric for passive targets (disabled/planets/stations): multiple approaches allowed, first-to-range claims. Symmetric shared context for active escort pairs. Request created immediately on B key. Abort via every-tick `target.dockingContext` check. `hasTransferCommandAction` + `transferCommand()` for pilot swap. Plan: `.kilo/plans/1796128697883-docking-request-and-escort-transfer-plan.md`.

### 2026-12-01T16:02Z implementation
Implemented per plan: extended DockingContext+createDockingContext with status, added requestDock+hasTransferCommandAction+transferCommand, updated canBoard+BoardShipAutopilot for claim/abort, added state guards. Ran npm run lint (warnings only, JSDoc). Acceptance expanded: 1-dock enforced via active status check; mutual pending for escorts via shared context; post-capture transfer keeps UI open.

### 2026-12-01T20:02Z issue & fix plan
Autopilot aborts "Dock already claimed" because check doesn't recognise shared context. Fix: add `requester` + `target` to DockingContext; update canBoard and BoardShipAutopilot to allow own context; on abort clear both ships' dockingContext. Plan updated.

### 2026-12-01T20:15Z fix implemented
Added `requester` and `target` to DockingContext. Updated canBoard to allow own context. Updated BoardShipAutopilot to recognise own context and continue, abort only for other ships' active context. Added clearFromShips() and cleanup in autopilot stop(). Lint clean.

### 2026-12-04T15:06:00Z criteria replaced

Full criteria block updated.

### 2026-12-14T09:32:21Z note

Plan 1796128697883 archived. Key implemented decisions: single DockingContext (status pending/active, requester/target refs); symmetric shared context for escorts (requester owns/disposes); requestDock on B for allied flying targets; transferCommand post-capture; clearFromShips ownership guards; abort on foreign active context. Extended to non-disabled escort docking (mutual approach, DockWithShipAutopilot per ship). See mutual-dock.md and landing-and-docking.md for current behaviour. Risks noted in plan (pilot swap scope, context lifetime) addressed in code.

## Completion evidence
