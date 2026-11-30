# Refactor ship animations

- STATUS: TODO
- PRIORITY: 50
- TAGS: game,roadmap,animation
- DEPENDS_ON: 
- ASSIGNEE: 

## Purpose
Currently all ship animations (takeoff, landing, jumping, etc.) are stored directly on the Ship class with many scratch variables and mixed state. Refactor into separate, lightweight animation classes (e.g. TakeoffAnimation, LandingAnimation, JumpOutAnimation) that are assigned to the ship when the animation starts and automatically removed when complete. This will clean up the Ship class, improve maintainability, and keep animation logic encapsulated.

## Acceptance criteria
- [ ] Currently all ship animations (takeoff, landing, jumping, etc.) are stored directly on the Ship class with many scratch variables and mixed state. Refactor into separate, lightweight animation classes (e.g. TakeoffAnimation, LandingAnimation, JumpOutAnimation) that are assigned to the ship when the animation starts and automatically removed when complete. This will clean up the Ship class, improve maintainability, and keep animation logic encapsulated.

## Context and relevant files


## Progress and decisions
Initial creation from TODO.md migration at 2026-11-30.

## Completion evidence
