---
name: msg-atlas-setup
description: Write or tidy the root README and AGENTS.md, then decide whether this repo needs a code atlas. Use when project guidance is missing or being started from scratch.
---

# Set up project guidance

Read the repository before you write anything. Source files, tests, and config are the evidence. Existing docs are claims to check, not facts to copy.

## README and AGENTS.md

- `README.md` is for people: what the game is, how to run it, and where to start.
- `AGENTS.md` is a short routing sheet for agents: which atlas pages to read, and the rules that must not be skipped.
- If either file already exists, keep the parts that are still true. Do not blank them and start again.
- If a file is missing, create a short one from what you actually found in the repo.

## Whether an atlas is worth it

Skip an atlas when the repo is small enough to read in one pass. Say why you skipped it.

Build one when agents would otherwise have to rediscover layout, fragile areas, or user flows on every task. For this project the atlas lives in `docs/atlas/`, starting at `00-start-here.md`.

Read [repository guidance](references/repository-guidance.md) and [atlas layout](references/atlas-layout.md) before creating pages.

When you add or extend an atlas:

- Use `docs/atlas/` and the page names in the layout reference. Do not invent a second tree.
- Copy a file from `assets/atlas/` only when that live page is missing. Do not overwrite a page that already has checked content.
- Write only what you have seen in code or tests. No empty stubs and no guessed systems.
- Keep each page short. Link to source paths instead of pasting large excerpts.

If an atlas is already present, adjust the pages that are wrong. Do not replace the folder. If it is widely out of date, switch to `msg-atlas-review` instead of patching blindly.

## Task tracking

Record how work is actually tracked. Do not install a new tracker as part of this skill.

In this repo:

- Game roadmap notes live in `TODO.md`.
- Agent work items live under `tasks/`, managed with the `msg-task-*` skills and `msg_tasks.py`.

Mention that split in `AGENTS.md` and in `docs/atlas/project-planning.md` if those files are in scope. If you cannot tell how a repo tracks work, say so.

## Finish

Before you stop, run `python .agents/skills/msg-atlas-setup/scripts/check_atlas.py` from the repo root. It checks that the expected pages exist and that local links resolve. It does not prove the prose is true.

Re-read what you wrote against the files you inspected. Report:

- whether an atlas was created, updated, or skipped, and why
- which files changed
- which claims you checked in source
- which claims you could not confirm
