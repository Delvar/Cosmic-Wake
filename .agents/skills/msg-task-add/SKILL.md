---
name: msg-task-add
description: Add one bounded agent task under tasks/, with a purpose and checkable criteria.
---

# Add a task

Agents must use the script. Do not create `TASK.md` files by hand.

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py`

Put `--json` before the command. JSON is the agent interface: it returns `id`, `revision`, `status`, and section text. The plain text list is for people and is easy to misread.

Before creating, search for an existing task:

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json list --all --search "short phrase" --limit 20`

A search miss does not prove the task is new. `show` any close match. If one matches the intent, use the `question` tool to ask the user: add new task, enrich existing (switch to msg-task-update), or abort.

Create one bounded task:

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json create "Title" --purpose "..." --criteria "- [ ] ..." --context "..." --tag "game"`

Longer prose can go in a UTF-8 file: `--purpose-file purpose.txt`.

- Purpose: the outcome, not the implementation steps.
- Criteria: checks you can observe. Related tasks do not belong here.
- Context: files to read, plus links such as `[Other title](../other-id/TASK.md)`.
- Leave completion evidence empty. Creating a task does not start the work.

Keep the returned `id`. For any later change (update, note, start, block, complete, cancel), first `show` the task, then pass its `revision` via `--if-revision`. Do not create another task because a follow-up write failed.

Example: `... create "Fix dock" --purpose "Limit to 1" --criteria "- [ ] limit docks" --tag "docking"` then `show` for revision.