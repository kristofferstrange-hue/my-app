#!/usr/bin/env python3
"""File-based backlog for the agent team. Stdlib only.

Each item is team/backlog/<ID>.md with a simple `key: value` front matter block.
Run `python3 scripts/backlog.py -h` for usage.
"""
from __future__ import annotations

import argparse
import math
import re
import sys
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKLOG = ROOT / "team" / "backlog"
REPORTS = ROOT / "team" / "reports"

TYPES = {"bug": "BUG", "enh": "ENH", "task": "TASK"}
STATUSES = ["new", "ready", "in-progress", "in-review", "in-test", "done", "wontfix"]
OPEN = set(STATUSES) - {"done", "wontfix"}
SEVERITY_BASE = {"S1": 100, "S2": 60, "S3": 30, "S4": 10}
EFFORT_POINTS = {"S": 1, "M": 3, "L": 5}
FIELD_ORDER = [
    "id", "type", "title", "status", "severity", "value", "effort", "component",
    "found_by", "env", "regression", "pinned", "assignee", "branch", "sprint",
    "created", "updated",
]

BODY_TEMPLATES = {
    "bug": "## Description\n\n## Steps to reproduce\n1.\n\n## Expected\n\n## Actual\n\n"
           "## Environment\n\n## Acceptance criteria\n- [ ] Bug no longer reproducible; regression test added\n",
    "enh": "## User benefit\n\n## Description\n\n## Acceptance criteria\n- [ ] Given / When / Then\n\n"
           "## Technical notes\n",
    "task": "## Goal\n\n## Acceptance criteria\n- [ ]\n\n## Notes\n",
}


# ---------- storage ----------

def write_text(path: Path, text: str) -> None:
    """Write UTF-8 with LF line endings on every OS.

    Path.write_text translates "\\n" to CRLF on Windows; the repo is LF (.gitattributes).
    """
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def safe_console() -> None:
    """Never crash on characters the console cannot encode (BUG-0001).

    Keeps the console's own encoding, so UTF-8 consoles are unchanged, but replaces
    unencodable characters (e.g. the arrow on cp1252) with '?' instead of raising.
    """
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="replace")


def parse(path: Path) -> dict:
    text = path.read_text(encoding="utf-8")
    m = re.match(r"^---\n(.*?)\n---\n?(.*)$", text, re.S)
    if not m:
        raise SystemExit(f"Malformed item (no front matter): {path}")
    meta = {}
    for line in m.group(1).splitlines():
        if ":" in line:
            k, v = line.split(":", 1)
            meta[k.strip()] = v.strip()
    meta["_body"] = m.group(2)
    meta["_path"] = path
    return meta


def dump(meta: dict) -> None:
    keys = [k for k in FIELD_ORDER if k in meta] + sorted(
        k for k in meta if k not in FIELD_ORDER and not k.startswith("_"))
    fm = "\n".join(f"{k}: {meta[k]}" for k in keys if meta[k] not in (None, ""))
    body = meta.get("_body", "")
    write_text(meta["_path"], f"---\n{fm}\n---\n{body}")


def load_all() -> list[dict]:
    BACKLOG.mkdir(parents=True, exist_ok=True)
    return [parse(p) for p in sorted(BACKLOG.glob("*.md"))]


def find(item_id: str) -> dict:
    p = BACKLOG / f"{item_id.upper()}.md"
    if not p.exists():
        raise SystemExit(f"No such item: {item_id}")
    return parse(p)


def next_id(prefix: str) -> str:
    nums = [int(p.stem.split("-")[1]) for p in BACKLOG.glob(f"{prefix}-*.md")
            if p.stem.split("-")[1].isdigit()]
    return f"{prefix}-{(max(nums) + 1 if nums else 1):04d}"


def now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def add_log(meta: dict, text: str) -> None:
    body = meta.get("_body", "")
    if "\n## Log\n" not in "\n" + body:
        body = body.rstrip() + "\n\n## Log\n"
    meta["_body"] = body.rstrip() + f"\n- {now()} — {text}\n"


# ---------- priority ----------

def age_days(meta: dict) -> int:
    try:
        return (date.today() - datetime.strptime(meta["created"][:10], "%Y-%m-%d").date()).days
    except (KeyError, ValueError):
        return 0


def score(meta: dict) -> float:
    """Cost-of-delay / sqrt(effort), with hard overrides for S1 and pinned items."""
    t = meta.get("type")
    if t == "bug":
        base = SEVERITY_BASE.get(meta.get("severity", "S3"), 30)
        if meta.get("regression") == "true":
            base += 20
    else:
        try:
            base = int(meta.get("value", 3)) * 12
        except ValueError:
            base = 36
    base += min(age_days(meta), 60) / 3  # old items slowly float up
    pts = EFFORT_POINTS.get(meta.get("effort", "M"), 3)
    s = base / math.sqrt(pts)
    if t == "bug" and meta.get("severity") == "S1":
        s += 1000
    if meta.get("pinned") == "true":
        s += 500
    return round(s, 1)


# ---------- commands ----------

def cmd_new(a):
    prefix = TYPES[a.type]
    BACKLOG.mkdir(parents=True, exist_ok=True)
    item_id = next_id(prefix)
    meta = {
        "id": item_id, "type": a.type, "title": a.title.replace("\n", " "), "status": "new",
        "component": a.component, "found_by": a.by, "env": a.env,
        "effort": a.effort or ("S" if a.type == "bug" else "M"),
        "created": now(), "updated": now(), "_path": BACKLOG / f"{item_id}.md",
    }
    if a.type == "bug":
        meta["severity"] = a.severity or "S3"
        meta["regression"] = "true" if a.regression else "false"
    else:
        meta["value"] = str(a.value or 3)
    body = Path(a.body_file).read_text(encoding="utf-8") if a.body_file else BODY_TEMPLATES[a.type]
    meta["_body"] = "\n" + body.rstrip() + "\n"
    add_log(meta, f"created by {a.by}")
    dump(meta)
    print(item_id)


def cmd_set(a):
    meta = find(a.id)
    changes = []
    for pair in a.pairs:
        if "=" not in pair:
            raise SystemExit(f"Expected key=value, got: {pair}")
        k, v = pair.split("=", 1)
        if k == "status" and v not in STATUSES:
            raise SystemExit(f"Invalid status '{v}'. Use one of: {', '.join(STATUSES)}")
        if k == "severity" and v not in SEVERITY_BASE:
            raise SystemExit("Severity must be S1..S4")
        if k == "effort" and v not in EFFORT_POINTS:
            raise SystemExit("Effort must be S, M or L")
        if k in ("id", "type", "created"):
            raise SystemExit(f"'{k}' cannot be changed")
        changes.append(f"{k}: {meta.get(k, '-')} → {v}")
        meta[k] = v
    meta["updated"] = now()
    add_log(meta, "; ".join(changes))
    dump(meta)
    print(f"{meta['id']}: " + "; ".join(changes))


def cmd_note(a):
    meta = find(a.id)
    meta["updated"] = now()
    add_log(meta, a.text)
    dump(meta)
    print(f"{meta['id']}: note added")


def cmd_show(a):
    print(find(a.id)["_path"].read_text(encoding="utf-8"))


def _filter(items, a):
    out = []
    for m in items:
        if a.status == "open" and m.get("status") not in OPEN:
            continue
        if a.status not in (None, "open", "all") and m.get("status") != a.status:
            continue
        if a.status is None and m.get("status") not in OPEN:
            continue
        if a.type and m.get("type") != a.type:
            continue
        if a.sprint and m.get("sprint") != str(a.sprint):
            continue
        out.append(m)
    return out


def table(items):
    rows = [("ID", "St", "Sev/Val", "Eff", "Score", "Sprint", "Title")]
    for m in items:
        sv = m.get("severity") if m.get("type") == "bug" else f"v{m.get('value', '?')}"
        rows.append((m["id"], m.get("status", ""), sv or "", m.get("effort", ""),
                     str(score(m)), m.get("sprint", "-"), m.get("title", "")[:60]))
    w = [max(len(r[i]) for r in rows) for i in range(6)]
    for r in rows:
        print("  ".join(r[i].ljust(w[i]) for i in range(6)) + "  " + r[6])


def cmd_list(a):
    items = sorted(_filter(load_all(), a), key=score, reverse=True)
    if not items:
        print("(no items)")
        return
    table(items)


def cmd_board(a):
    items = load_all()
    if a.sprint:
        items = [m for m in items if m.get("sprint") == str(a.sprint)]
    print(f"Board{' — sprint ' + str(a.sprint) if a.sprint else ''}")
    for s in STATUSES:
        col = [m for m in items if m.get("status") == s]
        if not col:
            continue
        print(f"\n[{s}] ({len(col)})")
        for m in sorted(col, key=score, reverse=True):
            print(f"  {m['id']}  {m.get('title', '')[:70]}")
    bugs = [m for m in items if m.get("type") == "bug" and m.get("status") in OPEN]
    counts = {k: sum(1 for b in bugs if b.get("severity") == k) for k in SEVERITY_BASE}
    print("\nOpen bugs: " + "  ".join(f"{k}={v}" for k, v in counts.items()))


def cmd_plan(a):
    items = [m for m in load_all() if m.get("status") in {"new", "ready"} and not m.get("sprint")]
    items += [m for m in load_all() if m.get("status") in OPEN - {"done"}
              and m.get("sprint") and a.carry_over]
    items = sorted({m["id"]: m for m in items}.values(), key=score, reverse=True)
    picked, used = [], 0
    for m in items:
        pts = EFFORT_POINTS.get(m.get("effort", "M"), 3)
        if used + pts <= a.capacity or (m.get("type") == "bug" and m.get("severity") == "S1"):
            picked.append(m)
            used += pts
    rest = [m for m in items if m not in picked]
    done = [m for m in load_all() if m.get("status") == "done"]
    open_bugs = [m for m in load_all() if m.get("type") == "bug" and m.get("status") in OPEN]

    def line(m):
        pts = EFFORT_POINTS.get(m.get("effort", "M"), 3)
        sv = m.get("severity") if m.get("type") == "bug" else f"value {m.get('value', '?')}"
        flags = []
        if m.get("status") == "new":
            flags.append("needs refinement")
        if m.get("regression") == "true":
            flags.append("regression")
        if m.get("pinned") == "true":
            flags.append("pinned")
        if m.get("sprint"):
            flags.append(f"carry-over from sprint {m['sprint']}")
        f = ", ".join(flags)
        return (f"| {m['id']} | {m.get('title', '')} | {sv} | {pts} | {score(m)} | "
                f"{m.get('found_by', '-')} | {f} |")

    out = [f"# Sprint planning input — {date.today().isoformat()}", "",
           f"Capacity: **{a.capacity} points** · proposed: **{used} points** · "
           f"open bugs by severity: " + ", ".join(
               f"{k}={sum(1 for b in open_bugs if b.get('severity') == k)}" for k in SEVERITY_BASE),
           f"Items done to date: {len(done)}", "",
           "## Proposed scope (ranked)", "",
           "| ID | Title | Sev/Value | Pts | Score | Reported by | Notes |",
           "|---|---|---|---|---|---|---|"]
    out += [line(m) for m in picked] or ["| – | nothing to plan | | | | | |"]
    out += ["", "## Next in line (not in capacity)", "",
            "| ID | Title | Sev/Value | Pts | Score | Reported by | Notes |",
            "|---|---|---|---|---|---|---|"]
    out += [line(m) for m in rest[:15]] or ["| – | empty | | | | | |"]
    out += ["", "## Scoring", "",
            "score = (base + min(age_days,60)/3) / sqrt(points); bug base S1=100 S2=60 S3=30 S4=10 "
            "(+20 regression); enhancement/task base = value×12; S1 bugs +1000 (always first, "
            "ignore capacity); pinned +500. Points: S=1, M=3, L=5."]
    report = "\n".join(out) + "\n"
    print(report)
    if a.write:
        REPORTS.mkdir(parents=True, exist_ok=True)
        p = REPORTS / f"sprint-input-{date.today().isoformat()}.md"
        write_text(p, report)
        print(f"Written: {p.relative_to(ROOT)}", file=sys.stderr)


def main():
    p = argparse.ArgumentParser(description="Agent team backlog")
    sub = p.add_subparsers(dest="cmd", required=True)

    n = sub.add_parser("new", help="create bug / enh / task")
    n.add_argument("type", choices=TYPES)
    n.add_argument("title")
    n.add_argument("--severity", choices=list(SEVERITY_BASE))
    n.add_argument("--value", type=int, choices=range(1, 6))
    n.add_argument("--effort", choices=list(EFFORT_POINTS))
    n.add_argument("--component", default="")
    n.add_argument("--by", default="unknown", help="reporter: agent name or 'human'")
    n.add_argument("--env", default="", help="local / staging / production")
    n.add_argument("--regression", action="store_true")
    n.add_argument("--body-file", help="markdown file with description / repro steps")
    n.set_defaults(func=cmd_new)

    s = sub.add_parser("set", help="set fields: set BUG-0001 status=ready effort=S")
    s.add_argument("id")
    s.add_argument("pairs", nargs="+")
    s.set_defaults(func=cmd_set)

    no = sub.add_parser("note", help="append a log note")
    no.add_argument("id")
    no.add_argument("text")
    no.set_defaults(func=cmd_note)

    sh = sub.add_parser("show")
    sh.add_argument("id")
    sh.set_defaults(func=cmd_show)

    ls = sub.add_parser("list", help="ranked list (default: open items)")
    ls.add_argument("--status", help="status, 'open' or 'all'")
    ls.add_argument("--type", choices=TYPES)
    ls.add_argument("--sprint", type=int)
    ls.set_defaults(func=cmd_list)

    b = sub.add_parser("board", help="kanban view")
    b.add_argument("--sprint", type=int)
    b.set_defaults(func=cmd_board)

    pl = sub.add_parser("plan", help="ranked sprint-planning input for the Scrum Master")
    pl.add_argument("--capacity", type=int, default=20)
    pl.add_argument("--no-carry-over", dest="carry_over", action="store_false",
                    help="exclude unfinished items from earlier sprints")
    pl.add_argument("--write", action="store_true", help="save to team/reports/")
    pl.set_defaults(func=cmd_plan)

    safe_console()
    a = p.parse_args()
    a.func(a)


if __name__ == "__main__":
    main()
