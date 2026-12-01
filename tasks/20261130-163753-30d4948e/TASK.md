# Refactor ship-to-ship docking system

- STATUS: TODO
- PRIORITY: 50
- TAGS: game,roadmap,docking
- DEPENDS_ON: 
- ASSIGNEE: 

## Purpose
Currently docking is one-sided and fragile. Refactor so that when two ships dock, both receive a shared DockingContext object.

## Acceptance criteria
- [ ] Currently docking is one-sided and fragile. Refactor so that when two ships dock, both receive a shared DockingContext object. This will: - Allow controlled docking with friendly ships for cargo/fuel/crew transfer. - Prevent multiple ships docking to the same target (limit to 1). - Enable staying docked after boarding a disabled ship (for repairs, shield sharing, crew transfer, etc.). - When two AI ships dock, designate a clear manager ship that controls all actions to prevent conflicting behaviour (e.g. fuel ping-ponging). - Keep player in primary control in most cases.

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

## Completion evidence
