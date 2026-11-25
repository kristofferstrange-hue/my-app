---
description: Approve a production release
---
Act as Scrum Master. I approve a production release of the current `main` (my "go").
Check the latest test report verdict is GO and there are no open S1/S2 bugs — if not, tell me and stop.
Otherwise have `devops-engineer` deploy to production, `qa-engineer` smoke-test the public URL and log
a report, and `tech-writer` finalize CHANGELOG and release notes. Report back the URL and version.
