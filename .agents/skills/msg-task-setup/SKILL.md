---
name: msg-task-setup
description: Prepare Markdown task tracking for this repo and confirm the helper script works.
---

# Prepare task tracking

Use this when `tasks/` or the helper script is missing, or when an agent needs the local task format explained.

Storage is one folder per task under `tasks/<timestamp-id>/`, with a `TASK.md` inside. Agents read and write tasks only through:

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json <command>`

`--json` comes before the command. It returns ids, revisions, and section text. Without it, an agent has to scrape the human list and can overwrite a task that changed.

Statuses are `TODO`, `DEV`, `BLOCKED`, `DONE`, and `CANCELLED`. A task is not done until its acceptance criteria are met and the completion section records what was checked.

Do not replace `TODO.md`. That file remains the game roadmap. Agent work items go in `tasks/`.

If the script is already present, run `init` only when `tasks/` is missing, then `summary` to confirm it can read existing tasks. Do not invent sample tasks.

CLI examples (always `--json` first):
- show: `python .../msg_tasks.py --json show <tid>`
- note (pass current revision): `python .../msg_tasks.py --json note <tid> --if-revision <rev> --text "..."`

Common agent flow: show (get revision) → start (with revision) → note/block/update (with revision) → complete/cancel.

Update now supports granular criteria (--criteria-add etc, multiple via repeat flag) and tag list ops (--tag-add/--tag-remove/--tag-replace mirroring criteria). --limit/--tag etc must appear before the subcommand or only on list/summary.

See references/task-lifecycle-directives.md for mandatory update rules (criteria, notes, DEV transition, purpose enrichment). These are injected into project-planning.md on skill use.