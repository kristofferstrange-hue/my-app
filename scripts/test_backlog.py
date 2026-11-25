"""Tests for scripts/backlog.py (BUG-0001). Stdlib only.

Run: py -3 -m unittest scripts/test_backlog.py   (or python3 -m unittest discover scripts)

Each test copies backlog.py into a temporary tree, so the real backlog is never touched.
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "backlog.py"
TITLE = "Søk på æøå — med pil"

ITEM = (
    "---\n"
    "id: ENH-0001\n"
    "type: enh\n"
    f"title: {TITLE}\n"
    "status: new\n"
    "value: 3\n"
    "effort: S\n"
    "created: 2026-11-25 09:00\n"
    "updated: 2026-11-25 09:00\n"
    "---\n"
    "\n## Description\nÆØÅ — tekst\n"
)


class BacklogCliTest(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        (self.tmp / "scripts").mkdir()
        shutil.copy(SCRIPT, self.tmp / "scripts" / "backlog.py")
        self.backlog = self.tmp / "team" / "backlog"
        self.backlog.mkdir(parents=True)
        (self.backlog / "ENH-0001.md").write_bytes(ITEM.encode("utf-8"))

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def run_cli(self, *args, encoding="cp1252"):
        env = dict(os.environ)
        env["PYTHONIOENCODING"] = encoding
        env.pop("PYTHONUTF8", None)
        return subprocess.run(
            [sys.executable, str(self.tmp / "scripts" / "backlog.py"), *args],
            env=env, capture_output=True, cwd=self.tmp,
        )

    def assert_ok(self, res):
        self.assertEqual(
            res.returncode, 0,
            f"exit {res.returncode}\nstdout: {res.stdout!r}\nstderr: {res.stderr!r}")

    def test_all_commands_survive_cp1252_console(self):
        cmds = [
            ("set", "ENH-0001", "status=ready"),
            ("note", "ENH-0001", "notat med æøå → og —"),
            ("show", "ENH-0001"),
            ("list",),
            ("list", "--status", "all"),
            ("board",),
            ("plan",),
            ("plan", "--write"),
            ("new", "bug", "Feil i æøå — visning", "--by", "test"),
        ]
        for cmd in cmds:
            with self.subTest(cmd=cmd):
                res = self.run_cli(*cmd)
                self.assert_ok(res)
                self.assertTrue(res.stdout.strip(), f"no output for {cmd}")

    def test_set_prints_replacement_on_cp1252(self):
        res = self.run_cli("set", "ENH-0001", "status=ready")
        self.assert_ok(res)
        self.assertIn(b"ENH-0001: status: new ? ready", res.stdout)

    def test_utf8_console_output_unchanged(self):
        res = self.run_cli("set", "ENH-0001", "status=ready", encoding="utf-8")
        self.assert_ok(res)
        self.assertIn("ENH-0001: status: new → ready".encode("utf-8"), res.stdout)
        res = self.run_cli("list", encoding="utf-8")
        self.assert_ok(res)
        self.assertIn(TITLE.encode("utf-8"), res.stdout)

    def test_files_written_with_lf_and_utf8(self):
        self.assert_ok(self.run_cli("set", "ENH-0001", "status=ready"))
        self.assert_ok(self.run_cli("note", "ENH-0001", "æøå → —"))
        self.assert_ok(self.run_cli("new", "task", "Ny oppgave æøå", "--by", "test"))
        self.assert_ok(self.run_cli("plan", "--write"))
        report = self.tmp / "team" / "reports" / f"sprint-input-{date.today().isoformat()}.md"
        files = [self.backlog / "ENH-0001.md", self.backlog / "TASK-0001.md", report]
        for f in files:
            with self.subTest(file=f.name):
                data = f.read_bytes()
                self.assertNotIn(b"\r\n", data, f"{f.name} has CRLF line endings")
                text = data.decode("utf-8")  # raises if not UTF-8
                self.assertTrue("æøå" in text or "Ny oppgave" in text or "Sprint" in text)
        self.assertIn("status: new → ready", (self.backlog / "ENH-0001.md").read_text("utf-8"))
        self.assertIn(TITLE, report.read_text("utf-8"))


if __name__ == "__main__":
    unittest.main()
