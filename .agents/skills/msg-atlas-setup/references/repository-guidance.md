# Repository guidance

Read this before writing a README, `AGENTS.md`, or an atlas.

## What each file is for

- `README.md` tells a person what the project is and how to run it. Keep player and contributor notes here.
- `AGENTS.md` is a short route for agents: which atlas pages to open, which commands are real, and which rules must not be skipped. Do not paste the architecture into it.
- `docs/atlas/` is the map. It records structure, flows, conventions, and fragile areas that are slow to rediscover. It is not a second copy of the source.

Source files, tests, and config are evidence. Existing prose is a claim until you have checked it.

## How much guidance to add

Pick the smallest result that still helps:

1. README and `AGENTS.md` only, when the repo can be read in one pass.
2. The core atlas pages, when there are several modules, user flows, or fragile areas.
3. Extra flow or module pages later, only when a real area has no page that can explain it.

Do not decide from file count alone. Say what you saw that justified the choice.

## Task tracking

Look for the tracker the project actually uses. A `tasks/` folder does not by itself prove it is the source of truth.

In this repo the split is:

- `TODO.md` is the game roadmap.
- `tasks/` holds agent work items, changed only through `msg_tasks.py`.

Name that split in `AGENTS.md` and, if an atlas exists, in `docs/atlas/project-planning.md`. Do not copy the backlog into the atlas. Do not install a different tracker while writing docs.

If no tracker is obvious, say so. Do not invent one.
