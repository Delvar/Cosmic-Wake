---
name: msg-task-plan
description: Read open tasks and name the next one that can start.
---

# Choose the next task

Use the script. Do not scan `tasks/` by hand.

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json summary`

Then list only ready work:

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json list --ready --limit 20`

`--json` is required so the result is a task list with ids, not a prose table. `--limit` matters: the first page is not the whole queue. Say so if you did not list everything.

A ready task is `TODO` and every dependency is `DONE`. Priority orders the queue. It is not an estimate. Use `show <id>` only for the few tasks you might recommend.

Recommend one task, with its id and the criteria that make it the next step. Do not change tasks in this skill unless the user asked for a reorder. A recommendation does not start the work.

Example: `... summary` then `list --ready` → pick id for start.