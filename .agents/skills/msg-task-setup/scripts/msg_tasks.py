"""Task store CLI. Agents should pass --json and talk to tasks only through this script."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import sys
from uuid import uuid4

ROOT = Path(".")
TASKS_DIR = ROOT / "tasks"
STATUSES = ["TODO", "DEV", "BLOCKED", "DONE", "CANCELLED"]
SECTIONS = [
    "Purpose",
    "Acceptance criteria",
    "Context and relevant files",
    "Progress and decisions",
    "Completion evidence",
]
PROPS = ["STATUS", "PRIORITY", "TAGS", "DEPENDS_ON", "ASSIGNEE", "RESUME_STATUS"]

class TaskError(Exception):
    def __init__(self, message, code=1, printed=False):
        super().__init__(message)
        self.code = code
        self.printed = printed


def ensure_dirs():
    TASKS_DIR.mkdir(exist_ok=True)

def generate_id():
    now = datetime.now()
    return now.strftime("%Y%m%d-%H%M%S-") + str(uuid4())[:8]

def task_dir(tid):
    return TASKS_DIR / tid

def task_file(tid):
    return task_dir(tid) / "TASK.md"


def now_stamp():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def revision_of(text):
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:12]


def split_list(value):
    if not value:
        return []
    return [part.strip() for part in value.split(",") if part.strip()]


def parse_task(tid, text):
    lines = text.splitlines()
    title = lines[0][2:].strip() if lines and lines[0].startswith("# ") else tid
    props = {name: "" for name in PROPS}
    sections = {name: "" for name in SECTIONS}
    current = None
    body = []
    for line in lines[1:]:
        if line.startswith("## "):
            if current:
                sections[current] = "\n".join(body).strip()
            current = line[3:].strip()
            body = []
            if current not in sections:
                sections[current] = ""
            continue
        if current is None and line.startswith("- ") and ":" in line:
            key, value = line[2:].split(":", 1)
            props[key.strip()] = value.strip()
            continue
        if current:
            body.append(line)
    if current:
        sections[current] = "\n".join(body).strip()
    try:
        priority = int(props.get("PRIORITY") or "50")
    except ValueError:
        priority = 50
    return {
        "id": tid,
        "title": title,
        "status": props.get("STATUS") or "TODO",
        "priority": priority,
        "tags": split_list(props.get("TAGS")),
        "depends_on": split_list(props.get("DEPENDS_ON")),
        "assignee": props.get("ASSIGNEE") or "",
        "resume_status": props.get("RESUME_STATUS") or "",
        "sections": sections,
        "revision": revision_of(text),
        "path": str(task_file(tid)).replace("\\", "/"),
    }


def render_task(task):
    props = [
        f"- STATUS: {task['status']}",
        f"- PRIORITY: {task['priority']}",
        f"- TAGS: {', '.join(task['tags'])}",
        f"- DEPENDS_ON: {', '.join(task['depends_on'])}",
        f"- ASSIGNEE: {task['assignee']}",
    ]
    if task.get("resume_status"):
        props.append(f"- RESUME_STATUS: {task['resume_status']}")
    parts = [f"# {task['title']}", "", *props, ""]
    for name in SECTIONS:
        parts.append(f"## {name}")
        parts.append(task["sections"].get(name, ""))
        parts.append("")
    return "\n".join(parts).rstrip() + "\n"


def read_task(tid):
    path = task_file(tid)
    if not path.exists():
        raise TaskError(f"Task {tid} not found.")
    text = path.read_text(encoding="utf-8")
    return parse_task(tid, text), text


def write_task(task, previous, expected_revision):
    if expected_revision and expected_revision != previous["revision"]:
        raise TaskError(
            f"Revision conflict for {task['id']}. Show the task again and retry.",
            code=3,
        )
    text = render_task(task)
    task_file(task["id"]).write_text(text, encoding="utf-8")
    task["revision"] = revision_of(text)
    return task


def load_tasks():
    ensure_dirs()
    found = []
    for folder in sorted(TASKS_DIR.iterdir()):
        path = folder / "TASK.md"
        if folder.is_dir() and path.exists():
            found.append(parse_task(folder.name, path.read_text(encoding="utf-8")))
    return found


def public_task(task, include_sections=False):
    data = {
        "id": task["id"],
        "title": task["title"],
        "status": task["status"],
        "priority": task["priority"],
        "tags": task["tags"],
        "depends_on": task["depends_on"],
        "assignee": task["assignee"],
        "revision": task["revision"],
        "path": task["path"],
    }
    if include_sections:
        data["sections"] = task["sections"]
    return data


def emit(payload, as_json, human):
    if as_json:
        print(json.dumps(payload, indent=2, ensure_ascii=False))
    else:
        print(human)


def fail(error, as_json):
    if error.printed:
        return error.code
    if as_json:
        print(json.dumps({"ok": False, "error": str(error)}, indent=2))
    else:
        print(str(error), file=sys.stderr)
    return error.code


def read_prose(args):
    if getattr(args, "text_file", None):
        return Path(args.text_file).read_text(encoding="utf-8").strip()
    if getattr(args, "stdin", False):
        return sys.stdin.read().strip()
    return (getattr(args, "text", None) or "").strip()


def dependencies_done(task, tasks):
    by_id = {item["id"]: item for item in tasks}
    missing = []
    for dep in task["depends_on"]:
        other = by_id.get(dep)
        if not other or other["status"] != "DONE":
            missing.append(dep)
    return missing


def unchecked_criteria(task):
    return [
        line for line in task["sections"].get("Acceptance criteria", "").splitlines()
        if line.strip().startswith("- [ ]")
    ]


def _criteria_lines(task):
    text = task["sections"].get("Acceptance criteria", "")
    return text.splitlines() if text else []


def _set_criteria(task, lines):
    task["sections"]["Acceptance criteria"] = "\n".join(lines).strip()


def normalize_newlines(text):
    if not text:
        return text
    return text.replace("\\n", "\n").replace("\r\n", "\n")


def add_criterion(task, text):
    lines = _criteria_lines(task)
    lines.append(f"- [ ] {text.strip()}")
    _set_criteria(task, lines)
    append_progress(task, "criteria added", text.strip())


def mark_criterion_done(task, index):
    lines = _criteria_lines(task)
    if index < 1 or index > len(lines):
        raise TaskError(f"Criteria index {index} out of range (1-{len(lines)}).")
    line = lines[index-1]
    if line.strip().startswith("- [ ]"):
        lines[index-1] = line.replace("- [ ]", "- [x]", 1)
        _set_criteria(task, lines)
        append_progress(task, "criteria completed", f"Marked #{index} done.")
    else:
        raise TaskError(f"Criteria #{index} already done or not a checkbox.")


def update_criterion(task, index, text):
    lines = _criteria_lines(task)
    if index < 1 or index > len(lines):
        raise TaskError(f"Criteria index {index} out of range (1-{len(lines)}).")
    lines[index-1] = f"- [ ] {text.strip()}"
    _set_criteria(task, lines)
    append_progress(task, "criteria updated", f"#{index}: {text.strip()}")


def delete_criterion(task, index):
    lines = _criteria_lines(task)
    if index < 1 or index > len(lines):
        raise TaskError(f"Criteria index {index} out of range (1-{len(lines)}).")
    removed = lines.pop(index-1)
    _set_criteria(task, lines)
    append_progress(task, "criteria deleted", f"Removed #{index}: {removed.strip()}")


def append_progress(task, heading, text):
    note = f"### {now_stamp()} {heading}\n\n{text}".strip()
    current = task["sections"].get("Progress and decisions", "").strip()
    task["sections"]["Progress and decisions"] = f"{current}\n\n{note}".strip() if current else note


def build_task_content(title, purpose="", criteria="", context="", progress="", tags=None, depends=None, priority=50, assignee=""):
    tags = ", ".join(tags or [])
    depends = ", ".join(depends or [])
    purpose = purpose.replace(r'\n', '\n')
    criteria = criteria.replace(r'\n', '\n')
    context = context.replace(r'\n', '\n')
    progress = progress.replace(r'\n', '\n')
    content = f"""# {title}

- STATUS: TODO
- PRIORITY: {priority}
- TAGS: {tags}
- DEPENDS_ON: {depends}
- ASSIGNEE: {assignee or ""}

## Purpose
{purpose or "Overall goal and background."}

## Acceptance criteria
{criteria or "- [ ] Define requirements here."}

## Context and relevant files
{context or ""}

## Progress and decisions
{progress or f"### {datetime.now().isoformat()}\n\nInitial creation."}

## Completion evidence
"""
    return content.strip() + "\n"

def create_task(args):
    tid = generate_id()
    d = task_dir(tid)
    d.mkdir()
    content = build_task_content(
        args.title,
        args.purpose,
        args.criteria,
        args.context,
        args.progress,
        getattr(args, "tag", None),
        getattr(args, "depends", None),
        getattr(args, "priority", 50),
        getattr(args, "assignee", "")
    )
    task_file(tid).write_text(content, encoding="utf-8")
    return tid

def load_all_tasks():
    tasks = {}
    for d in TASKS_DIR.iterdir():
        if d.is_dir():
            f = d / "TASK.md"
            if f.exists():
                text = f.read_text(encoding="utf-8")
                title = text.split("\n", 1)[0].replace("# ", "").strip()
                status = "TODO"
                priority = 50
                for line in text.splitlines():
                    if line.startswith("- STATUS:"):
                        status = line.split(":", 1)[1].strip()
                    if line.startswith("- PRIORITY:"):
                        try:
                            priority = int(line.split(":", 1)[1].strip())
                        except ValueError:
                            priority = 50
                tasks[d.name] = {"id": d.name, "title": title, "status": status, "priority": priority}
    return tasks

def list_tasks(show_completed=False, status_filter=None, tag_filter=None):
    tasks = load_all_tasks()
    filtered = list(tasks.values())
    if status_filter in ("DONE", "CANCELLED"):
        show_completed = True
    if not show_completed:
        filtered = [t for t in filtered if t["status"] not in ("DONE", "CANCELLED")]
    if status_filter:
        filtered = [t for t in filtered if t["status"] == status_filter]
    if tag_filter:
        filtered = [t for t in filtered if any(tag in t.get("tags", []) for tag in tag_filter)]
    if not filtered:
        print("No matching tasks.")
        return
    groups = defaultdict(list)
    for t in filtered:
        groups[t["status"]].append(t)
    total = len(filtered)
    for status in ["TODO", "DEV", "BLOCKED", "DONE", "CANCELLED"]:
        if status in groups:
            group = sorted(groups[status], key=lambda t: (-t["priority"], t["id"]))
            print(f"{status} ( {len(group)} ):")
            for t in group:
                print(f"{t['id']} | {t['status']} | {t['priority']} | {t['title']}")
            print()
    print(f"TOTAL ( {total} )")

def show_task(args):
    task, _ = read_task(args.tid)
    emit(public_task(task, include_sections=True), args.json, task_file(args.tid).read_text(encoding="utf-8"))


def select_tasks(args):
    tasks = load_tasks()
    chosen = tasks
    if args.status:
        chosen = [task for task in chosen if task["status"] == args.status]
    elif not args.all:
        chosen = [task for task in chosen if task["status"] not in ("DONE", "CANCELLED")]
    if args.ready:
        chosen = [
            task for task in chosen
            if task["status"] == "TODO" and not dependencies_done(task, tasks)
        ]
    if args.tag:
        wanted = set(args.tag)
        chosen = [task for task in chosen if wanted.intersection(task["tags"])]
    if args.search:
        needle = args.search.casefold()
        chosen = [
            task for task in chosen
            if needle in task["title"].casefold()
            or needle in task["sections"].get("Purpose", "").casefold()
        ]
    chosen.sort(key=lambda task: (-task["priority"], task["id"]))
    if args.limit:
        chosen = chosen[: args.limit]
    return tasks, chosen


def list_command(args):
    _, chosen = select_tasks(args)
    if args.json:
        emit({"ok": True, "total": len(chosen), "tasks": [public_task(task) for task in chosen]}, True, "")
        return
    if not chosen:
        print("No matching tasks.")
        return
    groups = defaultdict(list)
    for task in chosen:
        groups[task["status"]].append(task)
    for status in STATUSES:
        group = groups.get(status)
        if not group:
            continue
        print(f"{status} ( {len(group)} ):")
        for task in group:
            print(f"{task['id']} | {task['status']} | {task['priority']} | {task['title']}")
        print()
    print(f"TOTAL ( {len(chosen)} )")


def summary_command(args):
    tasks = load_tasks()
    counts = Counter(task["status"] for task in tasks)
    payload = {"ok": True, "total": len(tasks), "counts": {status: counts[status] for status in STATUSES}}
    if args.json:
        emit(payload, True, "")
        return
    for status in STATUSES:
        if counts[status]:
            print(f"{status} ( {counts[status]} )")
    print(f"TOTAL ( {len(tasks)} )")


def create_command(args):
    purpose = normalize_newlines(args.purpose or "")
    if args.purpose_file:
        purpose = normalize_newlines(Path(args.purpose_file).read_text(encoding="utf-8").strip())
    elif args.stdin:
        purpose = normalize_newlines(sys.stdin.read().strip())
    task = {
        "title": args.title,
        "status": "TODO",
        "priority": args.priority,
        "tags": args.tag or [],
        "depends_on": args.depends or [],
        "assignee": args.assignee or "",
        "resume_status": "",
        "sections": {
            "Purpose": purpose,
            "Acceptance criteria": normalize_newlines(args.criteria or "- [ ] Define the checkable outcome."),
            "Context and relevant files": normalize_newlines(args.context or ""),
            "Progress and decisions": normalize_newlines(args.progress or f"### {now_stamp()} opened\n\nTask created."),
            "Completion evidence": "",
        },
    }
    tid = generate_id()
    task_dir(tid).mkdir(parents=True)
    task["id"] = tid
    text = render_task(task)
    task_file(tid).write_text(text, encoding="utf-8")
    task["revision"] = revision_of(text)
    task["path"] = str(task_file(tid)).replace("\\", "/")
    emit({"ok": True, **public_task(task)}, args.json, f"Created task {tid}")


def require_revision(args, task):
    if not args.if_revision:
        raise TaskError("Pass --if-revision from the latest --json show before changing a task.", code=2)
    if args.if_revision != task["revision"]:
        raise TaskError("Revision conflict. Pass the latest revision from --json output of show/list before mutating.", code=3)


def mutate(args, change):
    task, _ = read_task(args.tid)
    previous = dict(task)
    previous["sections"] = dict(task["sections"])
    require_revision(args, task)
    change(task)
    saved = write_task(task, previous, args.if_revision)
    emit({"ok": True, **public_task(saved, include_sections=True)}, args.json, f"{saved['id']} is now {saved['status']}")


def update_command(args):
    if args.section and args.section not in SECTIONS:
        raise TaskError(f"Unknown section {args.section}. Expected one of: {', '.join(SECTIONS)}", code=2)

    def change(task):
        if args.priority is not None:
            task["priority"] = args.priority
        if args.tag is not None:
            task["tags"] = args.tag
        if args.tag_add:
            task["tags"] = list(set(task.get("tags", [])) | set(args.tag_add))
        if args.tag_remove:
            task["tags"] = [t for t in task.get("tags", []) if t not in args.tag_remove]
        if args.tag_replace:
            task["tags"] = args.tag_replace
        if args.depends is not None:
            task["depends_on"] = args.depends
        if args.assignee is not None:
            task["assignee"] = args.assignee
        if args.section:
            prose = read_prose(args)
            if not prose:
                raise TaskError("Section update needs --text, --text-file, or --stdin.", code=2)
            prose = normalize_newlines(prose)
            task["sections"][args.section] = prose
            append_progress(task, "section updated", f"Updated {args.section}.")
        if args.criteria_add:
            add_criterion(task, args.criteria_add)
        if args.criteria_done:
            for idx in args.criteria_done:
                mark_criterion_done(task, idx)
        if args.criteria_update:
            prose = read_prose(args)
            if not prose:
                raise TaskError("Criteria update needs --text.", code=2)
            for idx in args.criteria_update:
                update_criterion(task, idx, prose)
        if args.criteria_delete:
            for idx in sorted(args.criteria_delete, reverse=True):
                delete_criterion(task, idx)
        if args.criteria_replace:
            prose = read_prose(args)
            if not prose:
                raise TaskError("Criteria replace needs --text, --text-file, or --stdin.", code=2)
            prose = normalize_newlines(prose)
            task["sections"]["Acceptance criteria"] = prose
            append_progress(task, "criteria replaced", "Full criteria block updated.")

    mutate(args, change)


def start_command(args):
    def change(task):
        missing = dependencies_done(task, load_tasks())
        if missing:
            raise TaskError("Dependencies are not DONE: " + ", ".join(missing))
        if task["status"] == "BLOCKED":
            task["status"] = task.get("resume_status") or "DEV"
            task["resume_status"] = ""
        elif task["status"] in ("TODO", "DEV"):
            task["status"] = "DEV"
        else:
            raise TaskError(f"Cannot start a task in status {task['status']}.")
        append_progress(task, "started", "Work started.")

    mutate(args, change)


def block_command(args):
    prose = read_prose(args)
    if not prose:
        raise TaskError("block needs the blocker and the next useful action.", code=2)

    def change(task):
        if task["status"] != "BLOCKED":
            task["resume_status"] = task["status"]
        task["status"] = "BLOCKED"
        append_progress(task, "blocked", prose)

    mutate(args, change)


def note_command(args):
    prose = read_prose(args)
    if not prose:
        raise TaskError("note needs --text, --text-file, or --stdin.", code=2)

    def change(task):
        append_progress(task, "note", prose)

    mutate(args, change)


def complete_command(args):
    prose = read_prose(args)
    if not prose:
        raise TaskError("complete needs evidence text.", code=2)

    def change(task):
        missing = dependencies_done(task, load_tasks())
        if missing:
            raise TaskError("Dependencies are not DONE: " + ", ".join(missing))
        open_items = unchecked_criteria(task)
        if open_items:
            raise TaskError("Unchecked criteria remain:\n" + "\n".join(open_items))
        task["status"] = "DONE"
        task["sections"]["Completion evidence"] = prose
        append_progress(task, "completed", prose)

    mutate(args, change)


def cancel_command(args):
    prose = read_prose(args)
    if not prose:
        raise TaskError("cancel needs a reason.", code=2)

    def change(task):
        task["status"] = "CANCELLED"
        append_progress(task, "cancelled", prose)

    mutate(args, change)


def validate_command(args):
    tasks = load_tasks()
    by_id = {task["id"]: task for task in tasks}
    problems = []
    for task in tasks:
        if task["status"] not in STATUSES:
            problems.append({"id": task["id"], "problem": f"Unknown status {task['status']}"})
        for dep in task["depends_on"]:
            if dep not in by_id:
                problems.append({"id": task["id"], "problem": f"Missing dependency {dep}"})
        if task["status"] == "DONE" and unchecked_criteria(task):
            problems.append({"id": task["id"], "problem": "DONE task still has unchecked criteria"})
        if task["status"] == "DONE" and not task["sections"].get("Completion evidence", "").strip():
            problems.append({"id": task["id"], "problem": "DONE task has no completion evidence"})
    payload = {"ok": not problems, "problems": problems, "checked": len(tasks)}
    if args.json:
        emit(payload, True, "")
    elif problems:
        for item in problems:
            print(f"{item['id']}: {item['problem']}")
    else:
        print(f"Validated {len(tasks)} tasks.")
    if problems:
        raise TaskError("Validation failed.", printed=True)


def add_text_args(parser):
    parser.add_argument("--text", default="")
    parser.add_argument("--text-file")
    parser.add_argument("--stdin", action="store_true")
    parser.add_argument("--if-revision", dest="if_revision")


def main():
    p = argparse.ArgumentParser(description="""msg-tasks: manage agent tasks in readable Markdown files under tasks/.

Getting started (run from the repository root):
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json init
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json create "Fix Docking" --tag docking
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json list --ready
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json show <id>

Work on a task (always show first for revision):
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json show <id>
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json start <id> --if-revision <rev>
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json note <id> --if-revision <rev> --text "..."
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json block <id> --if-revision <rev> --text "..."
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json complete <id> --if-revision <rev> --text "evidence"

For agents and scripts:
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json list --ready --limit 10
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json show <id>
  python .agents/skills/msg-task-setup/scripts/msg_tasks.py --json update <id> --if-revision <rev> [--section "Acceptance criteria" --text "..."] [--criteria-add "..." | --criteria-done N | --criteria-update N --text "..." | --criteria-delete N | --criteria-replace --text "..."]

  Put --json before the command. Exit codes: 0 success; 1 error; 2 usage; 3 conflict.
  See references/msg-task-management-spec.md for full spec and examples.""", epilog="Always use --json first for agents. Full lifecycle in the spec.", formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--json", action="store_true", help="Print JSON for agents. Put this before the command.")
    p.add_argument("--all", action="store_true", help="Include DONE and CANCELLED tasks")
    p.add_argument("--ready", action="store_true", help="Only TODO tasks whose dependencies are DONE")
    p.add_argument("--status", choices=STATUSES)
    p.add_argument("--tag", action="append")
    p.add_argument("--search")
    p.add_argument("--limit", type=int, default=0)
    sub = p.add_subparsers(dest="cmd")

    create = sub.add_parser("create", help="create a TODO task with optional purpose text")
    create.add_argument("title")
    create.add_argument("--purpose", default="")
    create.add_argument("--purpose-file")
    create.add_argument("--criteria", default="")
    create.add_argument("--context", default="")
    create.add_argument("--progress", default="")
    create.add_argument("--tag", action="append")
    create.add_argument("--depends", action="append")
    create.add_argument("--priority", type=int, default=50)
    create.add_argument("--assignee", default="")
    create.add_argument("--stdin", action="store_true")

    listing = sub.add_parser("list")
    listing.add_argument("--all", action="store_true")
    listing.add_argument("--ready", action="store_true")
    listing.add_argument("--status", choices=STATUSES)
    listing.add_argument("--tag", action="append")
    listing.add_argument("--search")
    listing.add_argument("--limit", type=int, default=0)

    for name in ("show", "view"):
        shown = sub.add_parser(name)
        shown.add_argument("tid")

    sub.add_parser("init")
    sub.add_parser("summary")
    sub.add_parser("validate")

    update = sub.add_parser("update")
    update.add_argument("tid")
    update.add_argument("--section", choices=SECTIONS)
    update.add_argument("--priority", type=int)
    update.add_argument("--tag", action="append")
    update.add_argument("--tag-add", dest="tag_add", action="append")
    update.add_argument("--tag-remove", dest="tag_remove", action="append")
    update.add_argument("--tag-replace", dest="tag_replace", action="append")
    update.add_argument("--depends", action="append")
    update.add_argument("--assignee")
    update.add_argument("--criteria-add", dest="criteria_add")
    update.add_argument("--criteria-done", type=int, dest="criteria_done", action="append")
    update.add_argument("--criteria-update", type=int, dest="criteria_update", action="append")
    update.add_argument("--criteria-delete", type=int, dest="criteria_delete", action="append")
    update.add_argument("--criteria-replace", dest="criteria_replace", action="store_true")
    add_text_args(update)

    for name in ("note", "block", "complete", "cancel"):
        command = sub.add_parser(name, help={"note":"append a timestamped progress note","block":"record a blocker","complete":"mark DONE with evidence","cancel":"record cancellation reason"}[name])
        command.add_argument("tid")
        add_text_args(command)

    start = sub.add_parser("start")
    start.add_argument("tid")
    start.add_argument("--if-revision", dest="if_revision")

    args = p.parse_args()
    if args.cmd is None:
        p.print_help()
        return 2
    ensure_dirs()
    commands = {
        "init": lambda: emit({"ok": True, "tasks": "tasks/"}, args.json, "Task storage ready in tasks/"),
        "create": lambda: create_command(args),
        "list": lambda: list_command(args),
        "show": lambda: show_task(args),
        "view": lambda: show_task(args),
        "summary": lambda: summary_command(args),
        "validate": lambda: validate_command(args),
        "update": lambda: update_command(args),
        "start": lambda: start_command(args),
        "note": lambda: note_command(args),
        "block": lambda: block_command(args),
        "complete": lambda: complete_command(args),
        "cancel": lambda: cancel_command(args),
    }
    try:
        commands[args.cmd]()
    except TaskError as error:
        return fail(error, args.json)
    return 0

if __name__ == "__main__":
    sys.exit(main())
