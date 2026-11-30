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

## Completion evidence
