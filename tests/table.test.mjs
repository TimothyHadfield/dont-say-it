import { test } from "node:test";
import assert from "node:assert/strict";
import { game } from "../js/game.mjs";
import { CATS } from "../js/words.mjs";
import { shownRound, shownScore, sizeTag, beatsBest, shareText, revealStep } from "../js/table.mjs";

const rt = (s) => JSON.parse(JSON.stringify(s));
const seats = (names) => names.map((name) => ({ kind: "human", name }));
const say = (s, seat, w) => game.apply(rt(s), seat, { t: "word", w });
const catId = (name) => CATS.findIndex((c) => c.name === name);
// a game whose first two categories are fixed, so the words are known
function fixed(names) {
  const s = game.setup(2, {}, Math.random, seats(names));
  s.order = [catId("Colors of the rainbow"), catId("Numbers 1 to 10"), ...s.order.filter((c) => c !== catId("Colors of the rainbow") && c !== catId("Numbers 1 to 10"))];
  return s;
}

test("the top bar doesn't give the result away during the 3-2-1", () => {
  let s = fixed(["Ana", "Ben"]);
  s = say(s, 0, "Red"); s = say(s, 1, "blue");             // survived: score 1, round 2
  let p = game.publicView(s);
  assert.equal(shownRound(p, 3), 1); assert.equal(shownScore(p, 3), 0, "counting: the score before this round");
  assert.equal(shownRound(p, 0), 2); assert.equal(shownScore(p, 0), 1);
  s = say(s, 0, "4"); s = say(s, 1, "Four");               // the same: game over, score stays 1
  p = game.publicView(s);
  assert.equal(shownRound(p, 2), 2); assert.equal(shownScore(p, 2), 1, "a clash: the score didn't move");
  assert.equal(shownScore(p, 0), 1);
  let t = fixed(["Ana", "Ben"]);
  t = game.apply(rt(t), 0, { t: "timeout" });              // time's up in round 1: no count, score 0
  assert.equal(shownScore(game.publicView(t), 3), 0);
});

test("the category's size: how many answers, and how tight that is", () => {
  assert.deepEqual(sizeTag(catId("Numbers 1 to 10")), { n: 10, text: "10 answers", level: 0 });
  assert.deepEqual(sizeTag(catId("Colors of the rainbow")), { n: 7, text: "7 answers", level: 1 });
  assert.deepEqual(sizeTag(catId("Card suits")), { n: 4, text: "Only 4 answers", level: 2 });
  assert.deepEqual(sizeTag(catId("Coin flip")), { n: 2, text: "Only 2 answers", level: 3 });
});

test("a new best is more rounds than the group's old best (the first game isn't one)", () => {
  assert.equal(beatsBest(null, 4), false);
  assert.equal(beatsBest(3, 4), true);
  assert.equal(beatsBest(4, 4), false);
  assert.equal(beatsBest(5, 4), false);
});

test("the share text lists every category and both words", () => {
  let s = fixed(["Ana", "Ben"]);
  s = say(s, 0, "Red"); s = say(s, 1, "blue");
  assert.equal(shareText(game.publicView(s), "x"), "", "nothing to share before the end");
  s = say(s, 0, "4"); s = say(s, 1, "Four");
  const lines = shareText(game.publicView(s), "https://example.org/").split("\n");
  assert.equal(lines[0], "Don't Say the Same Word: we lasted 1 round");
  assert.equal(lines[1], "1. Colors of the rainbow: Red · blue");
  assert.equal(lines[2], "2. Numbers 1 to 10: 4 / Four ×2");
  assert.equal(lines.at(-1), "https://example.org/");
  let t = fixed(["Ana", "Ben"]);
  t = game.apply(rt(t), 0, { t: "timeout" });
  assert.match(shareText(game.publicView(t), ""), /^Don't Say the Same Word: we lasted 0 rounds\n1\. Colors of the rainbow: time's up$/);
});

test("the reveal turns one card at a time", () => {
  assert.equal(revealStep(1), 0);
  assert.equal(revealStep(2), 600);
  assert.ok(revealStep(4) * 3 <= 1800 && revealStep(4) >= 400, "4 cards: " + revealStep(4));
});
