---
name: msg-task-update
description: Record progress, blockers, or completion on an existing task file.
---

# Update a task

Change tasks only through the script (including notes and enrichment). Do not edit `TASK.md` directly.

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py`

Always pass `--json` before the command. Read the task first:

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json show <id>`

Use the returned `revision` as `--if-revision` on every change. If the command exits 3, show the task again and retry once with the new revision. Do not keep writing over a conflict.

If the user did not give an id, search with `--json list --search "phrase" --limit 20`, then `show` the match. Stop if more than one task fits.

Check the named files before recording progress. Then use a lifecycle command, not a hand edit of STATUS:

- `start <id> --if-revision <rev>` moves `TODO` to `DEV`. It refuses to start while a dependency is not `DONE`.
- `note <id> --if-revision <rev> --text "..."` appends a progress note.
- `block <id> --if-revision <rev> --text "..."` needs the blocker and the next useful action.
- `update <id> --section "Context and relevant files" --if-revision <rev> --text "..."` replaces that section. Do not put related-task links in the criteria section.
- `complete <id> --if-revision <rev> --text "..."` is only for real evidence. The script rejects it while any `- [ ]` criterion remains.
- `cancel <id> --if-revision <rev> --text "..."` needs a reason from the user.

For long text, write a UTF-8 file and pass `--text-file`. Quote-heavy `--text` values break in the shell.

Report the id, the new status, and the new revision. Updating the record does not authorise unrelated code changes.

Example: `show <id>` → `start <id> --if-revision <rev>` or `note <id> --if-revision <rev> --text "..."`