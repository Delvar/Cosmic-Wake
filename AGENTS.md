# Agent instructions

Read [docs/atlas/00-start-here.md](docs/atlas/00-start-here.md) and open only the row that matches the change. Then read that module or flow page and the source files it names. Do not read the rest of the atlas first.

Read these only when they apply:

- [docs/atlas/coding-conventions.md](docs/atlas/coding-conventions.md) before editing JavaScript.
- [docs/atlas/performance-guidelines.md](docs/atlas/performance-guidelines.md) and [docs/atlas/hazards.md](docs/atlas/hazards.md) before touching a frame loop, draw path, or collision check.
- [docs/atlas/testing.md](docs/atlas/testing.md) before checking behaviour. There is no game test suite. Use the browser and `npm run lint`.
- [docs/atlas/project-planning.md](docs/atlas/project-planning.md) before adding or updating a task.

## Rules

- Keep the change small. Reuse the existing class or pattern. Do not add a parallel one.
- Do not add a dependency unless the current code cannot do the job, and say why.
- Do not remove, skip, or weaken a failing test.
- Do not edit files with shell or external scripts unless the user asks. Use the editor.
- If the docs and the code disagree, follow the code and say the docs are stale.
- Update the atlas page when behaviour, structure, or the way to test it changes.
- Before editing, list the files, the check you will run, and the risk.
- Use UK English in names, comments, and documentation.
- Exclude all .md files from lint runs (npm run lint targets only source).
- On Windows (pwsh default shell), use ; or separate bash calls instead of && (pwsh does not support && as statement separator).

## Tasks

Agent work lives in `tasks/`. Change it only through the script, with `--json` before the command:

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json <command>`

`show` the task and pass that `revision` to `start`, `note`, `block`, `update`, `complete`, or `cancel`. Do not edit `TASK.md` by hand. Creating a task does not authorise the work.