# Refactor ship-to-ship docking system

- STATUS: DONE
- PRIORITY: 50
- TAGS: game, roadmap, docking
- DEPENDS_ON: 
- ASSIGNEE: 

## Purpose
Currently docking is one-sided and fragile. Refactor so that when two ships dock, both receive a shared DockingContext object.

## Acceptance criteria
- [x] Shared DockingContext held by both ships (requester + target)
- [x] 1-dock limit enforced on disabled targets via pending/active status
- [x] requestDock + abort on concurrent claim for escorts and disabled
- [x] transferCommand + hasTransferCommandAction post-capture for pilot swap
- [x] clearFromShips + ownership guards prevent cross-context leaks
- [x] undock/capture actions work for disabled + open path to non-disabled escort docking
- [x] Early pending DockingContext + _ownedDockingContext ownership guard implemented for LandOnPlanetAutopilot, LandOnAsteroidAutopilot and BoardShipAutopilot (claim on Asteroid for 1-ship limit); canLand/initiateLanding reuse pending context exactly like boarding; updateTakingOff destroys context only on final Flying state

## Context and relevant files
[Fix Docking with disabled ship](../20261130-163848-7b8fd23b/TASK.md)

## Progress and decisions
Initial creation from TODO.md migration at 2026-11-30.

### 2026-12-01T16:02Z implementation
Single shared DockingContext with pending/active status implemented (asymmetric claim on disabled, symmetric for escorts). requestDock, transferCommand added reusing DockingContext. 1-dock limit and abort guards in place. Linked task updated.

### 2026-12-01T20:02Z issue & fix plan
Autopilot aborts "Dock already claimed" because check doesn't recognise shared context. Fix: add `requester` + `target` to DockingContext; update canBoard and BoardShipAutopilot to allow own context; on abort clear both ships' dockingContext. Plan updated.

### 2026-12-01T20:15Z fix implemented
Added `requester` and `target` to DockingContext. Updated canBoard to allow own context. Updated BoardShipAutopilot to recognise own context and continue, abort only for other ships' active context. Added clearFromShips() and cleanup in autopilot stop(). Lint clean.

### 2026-12-04T13:49:23Z started

Work started.

### 2026-12-04T13:49:32Z note

2026-12-04: Recent commits (8a40182, ef3c0d7) completed DockingContext rename landedObject > target + full ownership model (requester/target/clearFromShips). Refactor now directly enables disabled-ship fix (7b8fd23b) and non-disabled escort docking (dbc6c949) by providing shared context and undock/capture primitives.

### 2026-12-04T15:05:45Z criteria replaced

Full criteria block updated.

### 2026-12-04T17:26:53Z note

Starting landing context ownership work (extends boarding fix); will also touch asteroidBelt for 1-ship limit on asteroids

### 2026-12-04T17:32:12Z note

Implemented early docking context + ownership for LandOnPlanetAutopilot and LandOnAsteroidAutopilot (with claim on Asteroid); updated canLand/initiateLanding and added dockingContext to Asteroid. Lint clean.

### 2026-12-04T23:04:06Z note

Fixed context creation timing: added Flying precheck before subAutopilot delegation in both LandOn*Autopilot classes so pending context + ownership guard runs every tick (planet already edited by user; asteroid updated + duplicate removed).

### 2026-12-05T16:12:30Z note

Added Flying precheck to boardShipAutopilot so pending docking context is created every tick (mirrors planet/asteroid fix); removed duplicate block. Lint clean.

### 2026-12-14T09:32:24Z note

Plan 1796401833082 archived. Key implemented: early pending DockingContext + _ownedDockingContext ownership guard in LandOnPlanet/LandOnAsteroidAutopilot (and BoardShipAutopilot); claim on target (Asteroid gets dockingContext for 1-ship limit); canLand/initiateLanding reuse pending exactly like boarding; updateTakingOff destroys context only on final Flying. Edge cases (planet context survives boarding/takeoff abort) enforced. See landing-and-docking.md Ownership section.

### 2026-12-14T10:12:43Z section updated

Updated Acceptance criteria.

### 2026-12-15T17:24:32Z section updated

Updated Acceptance criteria.

### 2026-12-15T17:24:43Z completed

Refactor complete. transferCommand implemented with proper pilot propagation (transferToShip on Pilot/Job/Autopilot). capture() flow updated to leave boarded ship docked. recalculateActions() centralises all hasXXXAction flags. UI button added. All acceptance criteria met.

## Completion evidence
Refactor complete. transferCommand implemented with proper pilot propagation (transferToShip on Pilot/Job/Autopilot). capture() flow updated to leave boarded ship docked. recalculateActions() centralises all hasXXXAction flags. UI button added. All acceptance criteria met.
