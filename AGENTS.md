# Agent instructions

Read [docs/atlas/00-start-here.md](docs/atlas/00-start-here.md) and open only the row that matches the change. Then read that module or flow page and the source files it names. Do not read the rest of the atlas first.

Read these only when they apply:

- [docs/atlas/coding-conventions.md](docs/atlas/coding-conventions.md) before editing JavaScript.
- [docs/atlas/performance-guidelines.md](docs/atlas/performance-guidelines.md) and [docs/atlas/hazards.md](docs/atlas/hazards.md) before touching a frame loop, draw path, or collision check.
- [docs/atlas/testing.md](docs/atlas/testing.md) before running checks or verifying behaviour.
- [docs/atlas/project-planning.md](docs/atlas/project-planning.md) before adding or updating a task.

## Rules

- Fix the underlying cause of a problem. When an exception or incorrect result occurs, trace how the application reached that state and correct the source of the invalid state or data. Do not add guards, early returns, or other checks solely to suppress the symptom unless that behaviour is an intentional part of the design. Keep the fix focused and as simple as the root cause allows; reuse existing classes and patterns, and avoid parallel implementations or unrelated changes.
- Do not add a dependency unless the current code cannot do the job, and say why.
- Do not remove, skip, or weaken a failing test.
- After changing JavaScript or static-check configuration, run `npm run check` before treating the work as done. This runs ESLint and the full `checkJs` type check; targeted lint alone is insufficient. Report any remaining failures. See [docs/atlas/testing.md](docs/atlas/testing.md) for commands and examples.
- Do not edit files with shell or external scripts unless the user asks. Use the editor.
- If the docs and the code disagree, follow the code and say the docs are stale.
- Update the atlas page when behaviour, structure, or the way to test it changes.
- Before editing, list the files, the check you will run, and the risk.
- Use UK English in names, comments, and documentation.
- On Windows (pwsh default shell), use ; or separate bash calls instead of && (pwsh does not support && as statement separator).
- Do not guard method calls with `typeof obj.method === 'function'` or `obj &&` existence checks when the base class declares the method; call it directly and rely on the type annotations.

## Tasks

Agent work lives in `tasks/`. Change it only through the script, with `--json` before the command:

`python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json <command>`

`show` the task and pass that `revision` to `start`, `note`, `block`, `update`, `complete`, or `cancel`. Do not edit `TASK.md` by hand. Creating a task does not authorise the work.
