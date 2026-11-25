# Sprint 01 — log

Goal: A kid can sign in securely on the live site, with an account the parent created, in their chosen language.
Environment notes: see team/WORKING_AGREEMENT.md "Local environment notes".

## Entries

## Handoff — developer — BUG-0001
Outcome: done
Changed: scripts/backlog.py (safe_console(): stdout/stderr reconfigure(errors="replace") at startup; write_text() helper writes UTF-8 with newline="\n" for items and plan --write reports, so no more CRLF on Windows), scripts/test_backlog.py (new), team/backlog/BUG-0001.md (status/notes), branch fix/BUG-0001-backlog-windows (not pushed or merged)
Tests: py -3 -m unittest -v scripts/test_backlog.py: 4/4 pass (they failed 4/4 before the fix). They cover set/note/show/list/board/plan/plan --write/new with PYTHONIOENCODING=cp1252 and titles with æøå and an em dash, check that a UTF-8 console still prints the arrow, and check that item and report files are LF + UTF-8. Manual check without PYTHONIOENCODING on the real Windows console: set/note/show/board/list/plan all exit 0.
New backlog items: none
Blockers / needs from human: none. For the Scrum Master: the WORKING_AGREEMENT note "Set PYTHONIOENCODING=utf-8 until BUG-0001 is fixed" can be dropped at the next retro after merge. The refined item named the branch fix/BUG-0001-backlog-encoding; I used fix/BUG-0001-backlog-windows as instructed.
Retro note: The portable repro (PYTHONIOENCODING=cp1252) made it easy to write a failing subprocess test first. Path.write_text writing CRLF on Windows was confirmed empirically before fixing.

## Handoff — tech-lead — BUG-0001
Outcome: done
Changed: main cb0f13a (squash of fix/BUG-0001-backlog-windows: scripts/backlog.py, scripts/test_backlog.py, team/backlog/BUG-0001.md, this log), plus a follow-up commit for status done and this entry. Local branch fix/BUG-0001-backlog-windows and its clean agent worktree removed (it was never pushed).
Tests: py -3 -m unittest -v scripts/test_backlog.py: 4/4 pass on main after the squash. Review: all ACs met; the only writes (dump, plan --write) go through write_text (UTF-8 + LF); safe_console runs before argparse output. Light QA (tooling): note/set/show/board run on the real Windows console WITHOUT PYTHONIOENCODING all exit 0, arrow shows as '?', item file stays LF. BUG-0001 set in-test, then done.
New backlog items: none filed. Proposed: chore "gitignore Python __pycache__/" (running the tests creates untracked scripts/__pycache__/; I deleted it by hand this time).
Blockers / needs from human: none. For the Scrum Master: the WORKING_AGREEMENT note "Set PYTHONIOENCODING=utf-8 until BUG-0001 is fixed" can be dropped at the next retro.
Retro note: The branch was checked out in an agent worktree, so I could not check it out on main. Squash-merging into the index and testing there before committing worked fine.
