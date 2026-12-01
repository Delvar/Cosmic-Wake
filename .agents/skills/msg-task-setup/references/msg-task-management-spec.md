# Task file format

Each agent task is a folder under `tasks/<timestamp-id>/` containing `TASK.md`.

The header lists status, priority, tags, dependencies, and assignee. The body has:

- Purpose
- Acceptance criteria, as unchecked bullets
- Context and relevant files
- Progress and decisions
- Completion evidence, left empty until the work is finished

Related tasks are markdown links in the context section, not extra criteria bullets.

## Status

`TODO` has not started. `DEV` is in progress. `BLOCKED` cannot continue until something else is done. `DONE` means the criteria are met and evidence is recorded. `CANCELLED` means the work is no longer wanted.

## Script

Agents use this from the repo root. Put `--json` before the command.

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json <command>`

JSON is required for agents. It returns `id`, `revision`, `status`, and, for `show`, the section text. The following write must pass that `revision` as `--if-revision`. Exit code 3 means the file changed; show it again and retry once.

- `list --ready --limit 20` lists TODO tasks whose dependencies are DONE
- `list --all --search "phrase"` looks for an existing task before creating one
- `show <id>` is the read before any edit. `view` is the same command
- `create` adds a task and returns its id
- `update <id> --section "Name" --text-file note.txt --if-revision <rev>` replaces one section
- `start`, `note`, `block`, `complete`, and `cancel` change lifecycle state. They do not edit STATUS by hand
- `summary` counts statuses
- `validate` checks structure only

Do not edit `TASK.md` directly. Game roadmap items stay in `TODO.md`.

## End-to-end worked example (agent lifecycle)
1. `python .../msg_tasks.py --json show 20261130-163848-7b8fd23b` → returns revision "62a0dede7216"
2. `python .../msg_tasks.py --json start 20261130-163848-7b8fd23b --if-revision 62a0dede7216`
3. `python .../msg_tasks.py --json note 20261130-163848-7b8fd23b --if-revision 62a0dede7216 --text "Collected docking ideas"`
4. `python .../msg_tasks.py --json complete 20261130-163848-7b8fd23b --if-revision 638239e1633d --text "All criteria met, verified in dockingContext.js:48"`