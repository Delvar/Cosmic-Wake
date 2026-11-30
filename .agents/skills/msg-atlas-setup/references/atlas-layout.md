# Atlas layout for this repo

The live atlas is `docs/atlas/`. Do not create `docs/code-atlas/` or a numbered section tree.

Scaffolds in `../assets/atlas/` are empty shapes. Copy one only when that page is missing. Never overwrite a page that already has checked content.

| Scaffold | Live path | Use |
| --- | --- | --- |
| `root-agents-entry.md` | Merge into root `AGENTS.md` | Point agents at the atlas |
| `00-start-here.md` | `docs/atlas/00-start-here.md` | Reading order |
| `system-overview.md` | `docs/atlas/system-overview.md` | What the game does |
| `app-structure.md` | `docs/atlas/app-structure.md` | Where the code lives |
| `coding-conventions.md` | `docs/atlas/coding-conventions.md` | How to write code here |
| `performance-guidelines.md` | `docs/atlas/performance-guidelines.md` | Hot-path rules |
| `change-guidance.md` | `docs/atlas/change-guidance.md` | How to make a safe edit |
| `testing.md` | `docs/atlas/testing.md` | How behaviour is checked |
| `hazards.md` | `docs/atlas/hazards.md` | Fragile areas |
| `project-planning.md` | `docs/atlas/project-planning.md` | Roadmap versus agent tasks |
| `flows/README.md` | `docs/atlas/flows/README.md` | Index of user journeys |
| `modules/README.md` | `docs/atlas/modules/README.md` | Index of code areas |

Add `flows/<name>.md` or `modules/<name>.md` only for an area you have opened in source. Use lower-case kebab-case names. Leave `docs/atlas/generated/` for produced notes, not hand-written guidance.

Fill every page from files you inspected. Link to those paths. If a claim is unchecked, say so on that page. Do not add a page that would only contain a heading.
