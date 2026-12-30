# Don't Say the Same Word (each round a category; say different words, last as many rounds as you can)

Live: https://timothyhadfield.github.io/dont-say-it/ (repo TimothyHadfield/dont-say-it, Pages from main / root).
Read progress.md first, and direction.md for Tim's words. Tim's global rules and Code Projects/CLAUDE.md apply.

- Plain static site, no build step. `npm test` = node tests for the rules (`tests/*.test.mjs`, a few seconds). `node tools/mutation-check.mjs` breaks the rules one at a time and checks the tests catch each.
- `js/categories.mjs` the category lists (answers + aliases, one line each). `js/words.mjs` the pure rules (matching, clash, deck order). `js/game.mjs` the game in the shape the `_online` kit wants (also used for one phone). `js/app.mjs` the page, including the online room (imports `js/online.js` only when a room is opened or resumed).
- Built from Same Word's code (`Board and Card Games/Same_Word`): same look, same reveal and online wiring.
- Online: shared kit `_online`, Firestore `th-board-games`, gameId `dont-say-it`. Never write to live Firestore from unit tests.
- Kit copies, unchanged (`-text` in .gitattributes): js/online.js, js/fx.js, js/profile.js, js/pwa.js, sw.js, css/profile.css, tools/make-icons.mjs, tools/pwa-check.mjs. Update by re-copying from `Board and Card Games/_<kit>/`. online.js is loaded as `online.js?v=<stamp>` (`node _online/tools/stamp.mjs`).
- `js/back.mjs` = the phone's Back button, `tests/back-ui.mjs` its check (`node tests/back-ui.mjs`): the same two files in all 8 mini games, so change them everywhere together.
- Bump `data-version` on the pwa.js tag in index.html and every `?v=` together on each deploy that changes files.
- No commercial version's name, wording or look anywhere.
