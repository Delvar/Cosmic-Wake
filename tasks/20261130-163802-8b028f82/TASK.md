# Enable AI Repair Control

- STATUS: DONE
- PRIORITY: 50
- TAGS: game, roadmap, ai
- DEPENDS_ON: 
- ASSIGNEE: 

## Purpose
Add to basic AI Pilots the ability to repair hull via docking when landed.

## Acceptance criteria
- [x] Add to basic AI Pilots the ability to repair hull via docking when landed.

## Context and relevant files


## Progress and decisions
Initial creation from TODO.md migration at 2026-11-30.

### 2026-11-30T19:55:27Z note

Regression after docking/landing refactor to dockingContext: captured ship escorts follow and land but skip auto-repair on landing. Ensure repair trigger fires for basic AI pilots in new landing path.

### 2026-12-01T09:26:16Z section updated

Updated Acceptance criteria.

### 2026-12-01T09:26:37Z completed

Implemented auto-repair in AiPilot.update() when Landed + dockingContext.hasRepairAction + hull damaged. Uses identical dockingContext.repairHull() call as the player path (GUI is the only difference). Added matching design intent note to docs/atlas/modules/pilot.md. No new classes or parallel logic.

## Completion evidence
Implemented auto-repair in AiPilot.update() when Landed + dockingContext.hasRepairAction + hull damaged. Uses identical dockingContext.repairHull() call as the player path (GUI is the only difference). Added matching design intent note to docs/atlas/modules/pilot.md. No new classes or parallel logic.
