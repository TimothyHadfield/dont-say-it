# Don't Say the Same Word: progress

## START HERE
**Live now: build 15 (2027-01-01), the current shared kits** (online e980ca45, profile 2.5.2, fx 1.0.4). Back calls off a join that is still waiting for the host (`NET.joining`), and leaving it says nothing. Checks: `manager-data/briefs/kit-rollout-2026-12-31.md`.
**Build 7 (2026-12-30), a fix from a new-user test.** Older build notes follow.
- **Back button** (`js/back.mjs`, the same file in all 8 mini games): the phone's Back closes what is open one layer at a time (rules, My stats, Settings, the Online screen) and asks "Quit this game?" / "Leave the room?" instead of leaving the site. `wireBack()` in app.mjs lists the layers: a new panel needs a line there.
- Letter tails (g, p, y) on the small button lines are no longer cut.
- Checks: new `tests/back-ui.mjs` 36 (fails on build 6), `npm test`, mutation, `tests/local-ui.mjs`. Not run: the real-Firestore test; Back in a live room on two real phones.
- **Tim's calls (plainest built):** the two questions' wording.

Built 2026-12-16 by one builder from `Code Projects/manager-data/briefs/dont-say-it-brief-2026-12-16.md` (+ the 12-15 wave brief). **Live, build 6** (Settings shows "Build 6"; build 1's stamp was 3, copied from Same Word's page); code commit `c4cc6ea` (in person + remote pass, brief `manager-data/briefs/minigames-inperson-remote-brief-2026-12-16.md`). Build 5 = polish pass (`docs/review-2026-12-16.md`).
- **Build 6:** home choices use the wording shared by all 8 mini games: big button **"Online: your own phones"** (note "apart or in the same room") and the one-phone section label **"Together: one phone"**; How to play says the same. Remote checked: online needs nothing said out loud (words typed, shown on every phone), so no game change. One phone keeps its "Pass to Ana" cover per word (needed for secret words).
- Checks build 6: `npm test` 20/20, `tests/local-ui.mjs` all ok locally (393 WebKit + 1280 Chromium; one run timed out once at 1280 under heavy laptop load, the rerun passed). LIVE `tests/two-browsers.mjs` all ok on the third run (18); runs 1 and 2 timed out at different lobby/round waits while the laptop was busy (home-text-only change, so read as load flakiness, not a bug).

- Live: https://timothyhadfield.github.io/dont-say-it/ (repo TimothyHadfield/dont-say-it, Pages from main / root)
- Tim's words: `direction.md`. File map and rules for working here: `CLAUDE.md`.
- The game: each round one category for everyone (Seasons, Card suits, Fast food chains...). Everyone types a word in secret; all show at once (3-2-1). Any two the same answer = everyone loses. Score = rounds survived; best per group.

## What is built
- **Categories** (`js/categories.mjs`): 143 small closed lists, 2 to 12 answers each, with aliases ("4" = "four", McDonald's = Mickey D's, fall = autumn). Bands: wide (9+), middle (6-8), tight (4-5), very tight (2-3, incl. "this or that" pairs). Deal order per game: 3 wide, 3 middle, 4 tight, then all very tight, then the rest; shuffled inside each band; never a repeat. All 143 used = "Every category done!".
- **Rules** (`js/words.mjs`, `js/game.mjs`): matching ignores case, spaces, punctuation, accents, "&" vs "and", simple plurals (same rule as Same Word), plus the category's aliases. A word not on the list is allowed. 2-4 players; any two the same = game over. The reveal shows both spellings of a clash ("4 / Four").
- **Timer** (optional, off by default): steps Off / 5 / 10 / 15 / 20 / 30 s; "+" from Off goes to 10 s. Each player's clock starts when their word box shows (one phone: after tapping their cover; online: when the new category shows). Time runs out with a word typed = it's locked in; nothing typed = "Time's up!", game over.
- **One phone**: passed around, "Pass to Ana" cover (same as Same Word).
- **Online**: shared `_online` kit (stamp 9e5f984d, with Find players + 2-digit codes), Firestore `th-board-games`, gameId `dont-say-it`, 2-4 players, host sets the timer in the lobby, `turnTimeoutSec: 0`. A seat the kit hands to a computer (person left) sits out.
- **Polish (build 5, `js/table.mjs`):** no spoilers during the 3-2-1 (top bar keeps the round and score of the round being revealed; trail and buttons wait); cards turn over one at a time (`revealStep`: 0.6 s with 2 players), neutral until the verdict, then green "Different!" or red + the table shakes; each category shows its answer count coloured by band (`sizeTag`: "10 answers" green ... "Only 2 answers" red); "New best!" (more rounds than the group's best on this device, not on the first game) with the "big" celebration; Share after a game (Web Share, else clipboard) with every category and both words; home tagline; clashing words red in the trail again.
- **2026-12-30: profile kit 2.4.2 + shared `online.js` a77165e1** (build 10): the phone's Back closes My stats and Rules, and My stats no longer lists the same average twice. `js/profile.js` and `css/profile.css` copied unchanged; friend-match parts stay off here.
- **2026-12-30: game-pwa kit 1.5.0** (build 8): the "New version" check no longer fires on a deploy that didn't happen. A newer server date is only a hint now; the live files must really differ (`js/pwa.js`, `sw.js`, `tools/pwa-check.mjs` copied unchanged).
- Game log (`_profile`, co-op `par: false`, score = rounds, high is good; a game of 10+ rounds counts as a "win"), 3 achievements. PWA kit, sound kit. House look from Same Word / Yacht.

## Checks run (2026-12-16, build 5)
- `npm test`: 20 pass (5 new in `tests/table.test.mjs`, seen failing on stubs first). `node tools/mutation-check.mjs`: 32 of 32 caught (8 new; the tool now reads files CRLF-safe). `node tools/pwa-check.mjs`: 18/18.
- `node tests/local-ui.mjs`: all ok, 393 WebKit + 1280 Chromium, local; new checks: round 1 / score 0 during the count, cards before the verdict, "10 answers", "Only 4 answers", red "Only 2 answers", Share text, "New best!" at 2 rounds after 1. Failed against the old live build first (4 fails).
- `node tests/two-browsers.mjs` on the LIVE build 5: 18 ok.
- Screenshots looked at: home, survived with the answer count, tight category, new best (393 and 1280).

## Checks run (2026-12-16, build 4)
- `npm test`: 15 pass (matching, aliases, clash with 2/3/4 players, every category list checked for answers that fold together, deck order + no repeat, timer, best score, 300 random games for secrecy/JSON/no stuck state).
- `node tools/mutation-check.mjs`: see the latest chat.md entry for the count.
- `node tests/local-ui.mjs <url>`: WebKit 393x659 + Chromium 1280x800, local server.
- `node tests/two-browsers.mjs <url>`: two phones on real Firestore (2-digit code, Find players button, lobby timer, survive, time-out, play again, same word).
- Screenshots looked at: home, typing with clock, survived reveal, clash, time's up, lobby, online home (393 and 1280).

## NOT verified
- A real iPhone (only Safari's engine headless); the iOS keyboard over the word box with the clock.
- The iPhone share sheet itself (tests stub `navigator.share`); the reveal mid-animation and the shake were not screenshotted.
- Online with 3-4 phones; a player leaving mid-game; host hand-over.
- The Find players sheet listing a waiting room (only the button was checked).
- Challenge games (`_profile`): not wired (co-op, like Same Word).
- Category lists were checked by hand by one builder; regional answers (UK words, other chains) may be missing.

## Decisions waiting for Tim (defaults are in place)
1. Name "Don't Say the Same Word" (repo `dont-say-it`, home-screen name "Don't Say It").
2. Players 2-4 online and on one phone.
3. Timer steps Off/5/10/15/20/30 s; typed-but-not-locked word is locked in when time runs out.
4. The game log counts 10+ rounds as a "win" (co-op game with no real win).
5. Achievements: "Different minds" (5 rounds), "Worlds apart" (10), "Beat the clock" (5 with the timer).
6. Icon: Same Word's two speech bubbles with a red "no" sign.
7. Polish pass wording: tagline "Same category. Say different words.", "10 answers" / "Only 2 answers", "New best!", "Share".
8. Showing the answer count tells players how tight the list is (more tension; it doesn't show the answers). Could be a switch if Tim finds it a hint.

## Standing instructions
- No computer player. No commercial version's name, wording or look.
- Kit files are unchanged copies (list in CLAUDE.md).
- Bump `data-version` and every `?v=` in index.html on each deploy.

## Traps
- The parent folder is not a repo: run git only inside `Dont_Say_It` (or its worktree).
- Port 8131 was taken by another agent's server; use a free port for local tests.
- `tests/two-browsers.mjs` uses the real shared Firestore (a throwaway room, left at the end). Don't loop it.
- Mutation check takes ~6 min (the 300-random-games test is slow).
- The play view keeps a hidden "Done" button with `data-act=quit`; tests click `#v-settings [data-act=quit]`.
- `.grp` cards only animate during a reveal (`.groups.flip`); clash cards only flash.

## Rejected
- (none yet)
