---
name: msg-task-review
description: Check that a task file is complete, current, and safe to treat as done.
---

# Review a task

Use the script, with `--json` before the command. Do not treat a folder listing as the review.

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json validate`

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json summary`

Validation only checks structure: known statuses, dependency ids that exist, and `DONE` tasks that still have empty evidence or open criteria. It does not prove the work is correct.

Then `show` the tasks in scope. For one task, show that id. For a wider review, `list --all --limit 20` and follow further pages rather than loading every body at once.

Look for vague criteria, missing file paths, related-task notes stuffed into the criteria, and evidence that does not match the code. Report findings with task ids. Do not rewrite tasks unless the user asked for corrections. Corrections go through `msg-task-update`, using the revision from `show`.

Example: `validate` then `show <id>` to confirm before complete.