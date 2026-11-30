"""Check that docs/atlas matches the layout used by this repo.

This checks files and links. It does not judge whether the prose is true.
"""
from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

REQUIRED = (
    "00-start-here.md",
    "system-overview.md",
    "app-structure.md",
    "coding-conventions.md",
    "change-guidance.md",
    "testing.md",
    "hazards.md",
    "project-planning.md",
    "flows/README.md",
    "modules/README.md",
)
LINK = re.compile(r"\[[^\]]+\]\(([^)#]+)\)")


def local_target(page: Path, raw: str, atlas: Path) -> Path | None:
    target = raw.strip()
    if not target or "://" in target or target.startswith("mailto:"):
        return None
    path = Path(target)
    if path.is_absolute():
        return None
    return (page.parent / path).resolve()


def check(root: Path) -> list[str]:
    errors: list[str] = []
    atlas = root / "docs" / "atlas"
    if not atlas.is_dir():
        return [f"missing atlas directory: {atlas}"]

    for relative in REQUIRED:
        path = atlas / relative
        if not path.is_file():
            errors.append(f"missing page: docs/atlas/{relative}")
        elif not path.read_text(encoding="utf-8").strip():
            errors.append(f"empty page: docs/atlas/{relative}")

    agents = root / "AGENTS.md"
    if not agents.is_file():
        errors.append("missing root AGENTS.md")
    elif "docs/atlas/00-start-here.md" not in agents.read_text(encoding="utf-8"):
        errors.append("AGENTS.md does not point at docs/atlas/00-start-here.md")

    start = atlas / "00-start-here.md"
    if start.is_file():
        text = start.read_text(encoding="utf-8")
        for name in ("system-overview.md", "app-structure.md", "testing.md", "hazards.md"):
            if name not in text:
                errors.append(f"00-start-here.md does not mention {name}")

    for page in atlas.rglob("*.md"):
        for raw in LINK.findall(page.read_text(encoding="utf-8")):
            target = local_target(page, raw, atlas)
            if target is None:
                continue
            if not target.exists():
                relative = page.relative_to(root).as_posix()
                errors.append(f"broken link in {relative}: {raw}")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="Check docs/atlas structure.")
    parser.add_argument("root", nargs="?", default=".", help="Repository root")
    args = parser.parse_args()
    root = Path(args.root).resolve()
    errors = check(root)
    if errors:
        for error in errors:
            print(error)
        print(f"{len(errors)} atlas check(s) failed.")
        return 1
    print(f"Atlas layout ok: {root / 'docs' / 'atlas'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
