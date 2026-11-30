---
name: msg-atlas-update
description: Refresh the atlas pages that a finished code change has made stale. Use after a feature, refactor, or removal, before the work is treated as done.
---

# Update the atlas after a code change

Run this only once the code change has settled. Do not update docs for a half-finished edit.

Start at `docs/atlas/00-start-here.md` and open the flow or module page that covers the files you changed. If `docs/atlas/` does not exist, say so. Suggest `msg-atlas-review` only if this change made the repo hard to navigate without one.

## What to change

Read the diff, or the files the user names, plus the tests and config those files depend on. Then update only the atlas pages that now describe the wrong structure, behaviour, controls, or risks.

- Add a page only when no existing page can explain an important new area.
- If you add or rename a page, update the links in `00-start-here.md`.
- If `README.md` or `AGENTS.md` now gives a wrong command or a wrong file path, fix that sentence. Do not expand those files with atlas detail.
- If nothing documented has changed, leave the atlas alone and say so.

Check each edited sentence against the current source. If you are not sure, say you are not sure. Do not invent a verification stamp.

## Task tracking

If the change is about how tasks are stored or how agents should record work, update `AGENTS.md` and `docs/atlas/project-planning.md`. Keep the game roadmap in `TODO.md` and agent tasks in `tasks/`. Do not paste the backlog into the atlas.

## Finish

Run `python .agents/skills/msg-atlas-setup/scripts/check_atlas.py` if you added, renamed, or relinked a page.

Report the doc files you changed, the source you checked, and anything a human should still confirm.
