# Add JavaScript type checking to repository checks

- STATUS: DONE
- PRIORITY: 50
- TAGS: tooling
- DEPENDS_ON: 
- ASSIGNEE: 

## Purpose
Give contributors and agents a repeatable command that runs ESLint and the existing checkJs type checks, with clear verification instructions.

## Acceptance criteria
- [x] Add standalone typecheck and combined check npm scripts with TypeScript as an explicit locked development dependency.
- [x] Document commands, scope, failures and agent usage in AGENTS.md and the atlas.
- [x] Verify the scripts and dependency lock, and record any existing check failures without suppressing them.

## Context and relevant files
package.json; package-lock.json; jsconfig.json; eslint.config.mjs; AGENTS.md; docs/atlas/testing.md; docs/atlas/00-start-here.md. Preserve existing docking work.

## Progress and decisions
### 2026-12-08T20:46:33Z opened

Task created.

### 2026-12-08T20:46:53Z started

Work started.

### 2026-12-08T20:48:58Z note

Added separate lint/typecheck commands and a fail-fast combined check. Pinned the already-installed TypeScript 6.0.3 directly and retained jsconfig settings and ESLint rules. Updated AGENTS.md and atlas guidance with full-project and targeted examples. Existing docking work was left intact. ESLint passed; standalone typecheck reports the same 10 existing diagnostics. Offline npm ci dry run and atlas layout check passed. The dry run reports an existing Node engine warning for eslint-visitor-keys 5.0.1 (Node 22.11.0 installed; package requests 22.13.0 or newer in the Node 22 range).

### 2026-12-08T20:49:33Z section updated

Updated Acceptance criteria.

### 2026-12-08T20:49:44Z completed

npm run lint: exit 0, no diagnostics. npm run typecheck: exit 1 with 10 pre-existing diagnostics. npm run check: lint runs successfully, then typecheck reports those same diagnostics and propagates exit 1. Existing type errors: pirateJob.js:69 TS2554; aiPilot.js:387 TS2531, :402/:406/:408 TS2322, :405 TS2339 twice; playerPilot.js:96 TS2339; ship.js:302 TS2367 and :334 TS2322. No source files, rules or compiler settings were changed. Offline npm ci --dry-run --ignore-scripts --no-audit --no-fund: exit 0 with the existing Node engine warning recorded in progress. Atlas layout checker and scoped git diff --check passed. Documentation checked against package scripts, dependency lock, jsconfig.json and ESLint configuration.

## Completion evidence
npm run lint: exit 0, no diagnostics. npm run typecheck: exit 1 with 10 pre-existing diagnostics. npm run check: lint runs successfully, then typecheck reports those same diagnostics and propagates exit 1. Existing type errors: pirateJob.js:69 TS2554; aiPilot.js:387 TS2531, :402/:406/:408 TS2322, :405 TS2339 twice; playerPilot.js:96 TS2339; ship.js:302 TS2367 and :334 TS2322. No source files, rules or compiler settings were changed. Offline npm ci --dry-run --ignore-scripts --no-audit --no-fund: exit 0 with the existing Node engine warning recorded in progress. Atlas layout checker and scoped git diff --check passed. Documentation checked against package scripts, dependency lock, jsconfig.json and ESLint configuration.
