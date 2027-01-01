# Don't Say the Same Word: chat log

## 2026-12-16 — built from scratch (builder)
- Brief: `manager-data/briefs/dont-say-it-brief-2026-12-16.md` (+ the 12-15 wave brief). Reused Same Word's page, matching, reveal and online wiring (copied, Same Word untouched); new online.js with Find players + 2-digit codes (stamp 9e5f984d).
- Built 143 categories with aliases, clash rules for 2-4 players, ramped deal order, optional shot clock, one phone + online (build 1 live c806c71), then the reveal shows both spellings of a clash, two category fixes, handoff notes (build 4).
- Verified: unit 15/15, mutation 24/24 (each test seen failing on broken code), local UI both widths all ok, PWA 18/18, two phones on real Firestore all ok.
- Left for Tim: name, 2-4 players, timer steps, "10+ rounds = win" in the game log, achievement names, icon (progress.md).

## 2026-12-16 — polish pass (builder, brief `manager-data/briefs/minigames-polish-brief-2026-12-16.md`)
- Played it headlessly, wrote `docs/review-2026-12-16.md`. Main find: the top bar showed "Score 1" during the 3-2-1, so you knew you survived before the words showed.
- Built (build 5, live 39ef225): no spoilers, card-by-card reveal (neutral until the verdict, shake on a clash), answer count per category green to red, "New best!", Share, home tagline, red clash words in the trail. Logic in `js/table.mjs`.
- Verified: unit 20/20, mutation 32/32 (the tool now reads files CRLF-safe; on a Windows checkout the "empty seats clash" mutation was silently MISSING), local UI both widths local and on live (failed on the old build first), two phones on live 18 ok, PWA 18/18.

## 2026-12-16 — in person + remote pass, build 6 (builder, brief `manager-data/briefs/minigames-inperson-remote-brief-2026-12-16.md`)
- Tim: "make each one supported so that you can play in person well and easily, but also a remot option". Checked both modes: online already needs no talking. Home wording now shared by all 8 mini games ("Online: your own phones" / "Together: one phone"). Live c4cc6ea.

## 2026-12-30 — new-user fix, build 7 (builder, manager's brief)
- Asked: Back left the site while a panel or a game was open. Fixed; `js/back.mjs` and `tests/back-ui.mjs` are the same files in all 8 mini games.

## 2027-01-01 — shared kits, build 15 (builder rollout-C)
- online e980ca45, profile 2.5.2, fx 1.0.4; Back calls off a join in progress, no message after leaving one.
