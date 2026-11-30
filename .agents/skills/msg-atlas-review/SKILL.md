---
name: msg-atlas-review
description: Compare README, AGENTS.md, and the code atlas with the current source. Use when the docs have drifted, grown too long, or contradict the code.
---

# Review project guidance

Read the code and the docs together. Look at tests and config as well as `README.md`, `AGENTS.md`, and `docs/atlas/`.

Find:

- statements the code no longer supports
- the same rule written in two places
- broken links and missing entry points
- commands that no longer run

## What stays where

- `README.md` stays a human introduction: how to play and how to run the game.
- `AGENTS.md` stays short. It should point at atlas pages, not repeat them.
- Detail about structure, flows, and fragile areas belongs in `docs/atlas/` only after you have checked it in source.
- Do not delete a project-specific note just because it is not in a template. Keep it if it is still true.

If a claim cannot be confirmed, leave a short note on that page saying it is unchecked. Do not mark a page as reviewed unless you opened the files it describes.

## Task tracking

`AGENTS.md` should say where work is tracked. In this repo that is `TODO.md` for the game roadmap and `tasks/` for agent tasks. Fix outdated commands and paths. Do not add a new tracker while repairing docs.

## If the atlas is missing or messy

- No atlas, and the repo is still easy to read: say that, and stop.
- No atlas, and agents keep getting lost: follow `msg-atlas-setup` and build the smallest set of pages that would help.
- Atlas exists: edit the pages that are wrong. Do not rewrite a whole page to match a preferred outline.

## Finish

Run `python .agents/skills/msg-atlas-setup/scripts/check_atlas.py` when `docs/atlas/` exists. Fix missing pages and broken links it reports. It does not prove the prose is true.

List what you changed, what you moved, what you left alone, and which source paths you opened. Call out anything you still could not verify.
