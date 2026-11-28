# Sprint 02 — log

## Handoff — tech-lead — ENH-0031, BUG-0010, ENH-0011, ENH-0012, ENH-0030, TASK-0038 (refinement + wording check)
Outcome: done (TASK-0038 partial: waiting for the stakeholder's answer)
Changed: team/backlog/ENH-0031.md, BUG-0010.md, ENH-0030.md (new → ready, full AC); ENH-0011.md, ENH-0012.md (AC rewritten against the prototype, still ready); ENH-0027.md (dependency note); TASK-0038.md (findings, in-progress); this log. No code touched.
Tests: none (backlog and docs only)
New backlog items: none
Blockers / needs from human: one question on TASK-0038 (Norwegian at level 5), see the line below; nothing else blocks work.
- Question for the stakeholder: "At the hardest clock level the game says every single minute in Norwegian. Which sounds right to kids? (a) 3:16 'fjorten på halv fire' or 'seksten over tre'; (b) 3:01 'ett minutt over tre' or 'ett over tre', and should times like 3:07 be 'sju over tre' or 'sju minutter over tre'?" Until we hear back we keep today's wording; it is understandable and only shows at level 5.
Notes for SM:
- ENH-0012 decision: levels stay "8 of 10 moves you up" (as in production today) instead of an XP table; XP is the score.
- ENH-0027 edits src/apps/tell-time/client/App.tsx (Tell the time track). Run it after ENH-0012 on that track, not in parallel with it.
- ENH-0030 touches the shared header CSS and the game feedback, so schedule it after BUG-0010/BUG-0006 and ENH-0027.
- .claude/agents/tech-writer.md (line 20) still names `team/sprints/sprint-NN/release-notes.md`; the team now uses `docs/release-notes/sprint-NN.md`. Not edited (.claude/ is off-limits); needs a human or SM change.
Retro note: The prototype handoff listing what was actually built made the AC re-check fast; no Språkrådet guidance exists on spoken clock times, so the native-speaker question has to go to the stakeholder.
