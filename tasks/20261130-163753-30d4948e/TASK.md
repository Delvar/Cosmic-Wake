# Refactor ship-to-ship docking system

- STATUS: DEV
- PRIORITY: 50
- TAGS: game, roadmap, docking
- DEPENDS_ON: 
- ASSIGNEE: 

## Purpose
Currently docking is one-sided and fragile. Refactor so that when two ships dock, both receive a shared DockingContext object.

## Acceptance criteria
- [ ] Shared DockingContext held by both ships (requester + target)
- [ ] 1-dock limit enforced on disabled targets via pending/active status
- [ ] requestDock + abort on concurrent claim for escorts and disabled
- [ ] transferCommand + hasTransferCommandAction post-capture for pilot swap
- [ ] clearFromShips + ownership guards prevent cross-context leaks
- [ ] undock/capture actions work for disabled + open path to non-disabled escort docking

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

## Completion evidence
