# Project planning

Agent work items live in `tasks/<id>/TASK.md`. Change them only through:

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json <command>`

## Commands

- `list --ready --limit 20` shows tasks that can start.
- `list --all --search "phrase"` checks for an existing task before adding one.
- `show <id>` returns the revision required for the next write.
- `create` adds one bounded task with a purpose and checkable criteria.
- `start`, `note`, `block`, `complete`, and `cancel` record progress. Pass `--if-revision` from the latest `show`.

## Rules

- Do not edit `TASK.md` by hand.
- Do not copy the task list into the atlas.
- A task is ready only when it is `TODO` and every dependency is `DONE`.
- Do not mark a task `DONE` while any criterion is still unchecked.
- Creating or recommending a task does not start the work.
- Always run `start` on a TODO task before work begins (marks DEV automatically).
- Live-update acceptance criteria and enrich purpose/description as requirements/features are confirmed or refined (simple bug fix may grow to "refactor X + integrate Y").
- Add one `note` per decision point or batch of related changes (info is key; refactor notes later if verbose).
