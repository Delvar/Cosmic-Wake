# Ship Spec

- STATUS: TODO
- PRIORITY: 80
- TAGS: game, roadmap, ship
- DEPENDS_ON: 
- ASSIGNEE: 

## Purpose
Establish one data-driven ship specification so cargo capacity drives overall ship scale, and engines, reactor, fuel, and crew spaces scale with that size. New ships, including later freighters and fighters, should look and handle as part of the same fleet rather than as arbitrary sizes.

## Acceptance criteria
- [ ] Define cargo capacity as the driver of hull volume and mass, including a dry-mass plus cargo-mass displacement and a realistic cargo share of internal volume by role.
- [ ] Define engine size and maximum thrust as scaling with ship mass, with thrust-to-mass bands by role, plus plume size and heat signature.
- [ ] Define reactor volume and power as scaling with thruster, weapon, life-support, and sensor demand, including cooling and shielding volume.
- [ ] Define propellant tank size from range, specific impulse, and burn rate, and separate reaction mass from reactor fuel.
- [ ] Define cockpit or bridge volume, crew-station counts, and how visual size scales with ship class.
- [ ] Define crew accommodation: bridge crew, non-bridge crew, bunks or cabins, corridors, and the difference between zero-g and under-thrust access.
- [ ] Define life support and provisions per crew member, including mission duration and a recycling factor.
- [ ] Define passenger capacity separately from crew quarters, including cramped and luxury tiers.
- [ ] Keep the mass budget consistent with current Ship physics: hull, armour, systems, cargo, and crew.
- [ ] State role multipliers for freighter, interceptor, and liner, and how a new role or tech level can change ratios without breaking existing ships.
- [ ] State the canvas scaling rules so feature points, bounding box, trail emitters, and turret placement come from the same base dimensions.
- [ ] Note gameplay hooks: cargo versus handling and trade, crew versus maintenance or repair, and fuel versus range.
- [ ] Draft the specification with tables or formulas, a table of raw values per ship type, and a way to enter key values and see the graphical dimensions needed to draw the ship.
- [ ] Record how to apply the specification when adding a ship later.

## Context and relevant files
Merged from the former ship design note. Do not keep a second copy of this specification outside the task.

Relevant code: `src/ship/` for current mass, scale, and rendering. The follow-on task is [Apply Ship Spec](../20261130-163734-c50d6fef/TASK.md).

The specification must also cover power and heat (radiators and cooling), internal layout (engines aft, cargo central, crew forward, airlocks, and maintenance access), maintenance and EVA access, emergency craft scaled to crew and passengers, and small faction visual differences that do not change the core scaling rules.

## Progress and decisions
Initial creation from TODO.md migration at 2026-11-30.

### 2026-11-30T17:35:03Z section updated

Updated Purpose.

### 2026-11-30T17:35:08Z section updated

Updated Acceptance criteria.

### 2026-11-30T17:35:13Z section updated

Updated Context and relevant files.

## Completion evidence
