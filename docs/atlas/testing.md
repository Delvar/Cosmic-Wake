# Testing

## Current state

This repository has no automated runtime tests for the game. `npm test` is a placeholder and will fail. Use ESLint for static checks and the browser for gameplay verification.

## Lint commands

Run these commands from the repository root after installing development dependencies with `npm ci`:

```powershell
npm run lint
npm run lint -- src/autopilot/boardShipAutopilot.js
npm run lint -- src/autopilot/boardShipAutopilot.js src/autopilot/landOnAsteroidAutopilot.js
```

Pass file paths directly after `--`; no `--files` option is needed. Quote paths containing spaces.

[`eslint.config.mjs`](../../eslint.config.mjs) owns the rules, environments, and exclusions. The full check discovers `.js`, `.mjs`, and `.cjs` files, including the ESLint configuration. `POC/` and `.kilo/` are excluded, as are ESLint's default exclusions such as `node_modules/`. Markdown and HTML are not linted. Game modules use browser globals; the worker entry uses worker globals; the ESLint configuration uses Node.js globals.

Errors fail the check. Warnings, including the current JSDoc warnings, are reported but do not fail it. Exit code 0 alone does not mean there were no warnings. Keep the recommended JSDoc checks and existing unused-variable exceptions unless a separate policy change is intended.

## Fixing lint issues

Start with a read-only check. For automatic fixes on selected files:

```powershell
npm run lint:fix -- src/autopilot/boardShipAutopilot.js
```

`npm run lint:fix` without file paths applies fixes across the full lint scope. Use that only for an intended project-wide cleanup. Preview fixes without writing files by invoking ESLint directly:

```powershell
npx --no-install eslint --fix-dry-run src/autopilot/boardShipAutopilot.js
```

Review the diff, fix remaining issues with small edits, and rerun the targeted check followed by the full check. Preserve behaviour, keep parameter names and JSDoc aligned, and do not disable rules simply to make a check pass. No separate lint report or manual counters are required.

## Editor diagnostics

The VS Code ESLint extension uses the same configuration. Workspace settings enable ESLint fixes on explicit saves; review those changes along with manual edits.

[`jsconfig.json`](../../jsconfig.json) separately enables JavaScript type checking in the editor with `checkJs`. These type diagnostics are not part of `npm run lint`, so a successful lint run does not prove the editor has no type errors. See [coding-conventions.md](coding-conventions.md) for conventions that require manual review.

## Browser verification

Serve the repository root over HTTP as described in [README.md](../../README.md), then open or refresh the game. Do not open `index.html` through `file://`.

- For bug fixes, reproduce the issue and verify the fix manually.
- For rendering changes, inspect the canvas output visually.
- For AI and behaviour changes, test the relevant ship or job flows in-game.
- Add automated tests only when the project adopts a test framework.

