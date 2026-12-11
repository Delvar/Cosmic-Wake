# Testing

## Current state

This repository has no automated runtime tests for the game. `npm test` is a placeholder and will fail. Use ESLint and TypeScript with `checkJs` for static checks, and the browser for gameplay verification.

## Full static check

Run commands from the repository root. On a fresh checkout, install the locked development dependencies first:

```powershell
npm ci
npm run check
```

`npm run check` runs `npm run lint` followed by `npm run typecheck`. It stops at the first failing command and returns a non-zero exit code. Neither check edits source files or emits compiled JavaScript. Run the commands separately if lint fails and you also need the type diagnostics.

After changing JavaScript or static-check configuration, run `npm run check` before treating the work as done. Targeted lint is useful during editing, but it does not replace the final full check. Report the outcome of both checks; if lint prevented type checking, run `npm run typecheck` separately. Identify any remaining failures and whether they were already present. Fix new failures caused by the change without disabling checks or suppressing errors to obtain a pass.

## Lint commands

Run ESLint on its own, or on selected files during editing:

```powershell
npm run lint
npm run lint -- src/autopilot/boardShipAutopilot.js
npm run lint -- src/autopilot/boardShipAutopilot.js src/autopilot/landOnAsteroidAutopilot.js
```

Pass file paths directly after `--`; no `--files` option is needed. Quote paths containing spaces.

[`eslint.config.mjs`](../../eslint.config.mjs) owns the rules, environments, and exclusions. The full check discovers `.js`, `.mjs`, and `.cjs` files, including the ESLint configuration. `POC/` and `.kilo/` are excluded, as are ESLint's default exclusions such as `node_modules/`. Markdown and HTML are not linted. Game modules use browser globals; the worker entry uses worker globals; the ESLint configuration uses Node.js globals.

Errors fail the check. Warnings, including the current JSDoc warnings, are reported but do not fail it. Exit code 0 alone does not mean there were no warnings. Keep the recommended JSDoc checks and existing unused-variable exceptions unless a separate policy change is intended.

## Type checking

Run the same project type checks used by the editor:

```powershell
npm run typecheck
```

This invokes `tsc --project jsconfig.json --noEmit` using TypeScript pinned as a direct development dependency in [`package.json`](../../package.json) and [`package-lock.json`](../../package-lock.json). [`jsconfig.json`](../../jsconfig.json) enables `allowJs` and `checkJs`, includes `src/**/*`, and configures the game's `/src/...` import paths. The check reports incompatible arguments, return types, property access and comparisons using inferred types and JSDoc. Any type error fails the command.

Always check the whole project: changing a shared class or JSDoc contract can cause errors in its callers. Do not append individual file paths to `npm run typecheck` or `npm run check`; `tsc --project` cannot be combined with source-file arguments. For example, after editing docking code:

```powershell
npm run lint -- src/ship/ship.js src/pilot/pilot.js src/pilot/aiPilot.js
npm run check
```

ESLint and TypeScript provide complementary checks. `npm run lint` does not run the TypeScript compiler, and the TypeScript ESLint plugin does not reproduce compiler diagnostics such as `TS2367`. A clean lint result alone does not establish that the types are correct.

## Fixing lint issues

Start with a read-only check. For automatic fixes on selected files:

```powershell
npm run lint:fix -- src/autopilot/boardShipAutopilot.js
```

`npm run lint:fix` without file paths applies fixes across the full lint scope. Use that only for an intended project-wide cleanup. Preview fixes without writing files by invoking ESLint directly:

```powershell
npx --no-install eslint --fix-dry-run src/autopilot/boardShipAutopilot.js
```

Review the diff, fix remaining issues with small edits, and rerun the targeted lint check followed by `npm run check`. Preserve behaviour, keep parameter names and JSDoc aligned, and do not disable rules simply to make a check pass. `npm run lint:fix` does not fix TypeScript errors; trace those back to the implementation and its JSDoc contract. No separate lint report or manual counters are required.

## Editor diagnostics

The VS Code ESLint extension uses the same configuration. Workspace settings enable ESLint fixes on explicit saves; review those changes along with manual edits.

[`jsconfig.json`](../../jsconfig.json) also enables JavaScript type checking in the editor with `checkJs`. Use the workspace TypeScript version in VS Code so the editor and command line use the project's pinned compiler. These diagnostics are covered by `npm run typecheck` and `npm run check`, separately from ESLint. See [coding-conventions.md](coding-conventions.md) for conventions that require manual review.

## Browser verification

Serve the repository root over HTTP as described in [README.md](../../README.md), then open or refresh the game. Do not open `index.html` through `file://`.

- For bug fixes, reproduce the issue and verify the fix manually.
- For rendering changes, inspect the canvas output visually.
- For AI and behaviour changes, test the relevant ship or job flows in-game.
- Add automated tests only when the project adopts a test framework.

