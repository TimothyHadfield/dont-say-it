import { test } from "node:test";
import assert from "node:assert/strict";
import { game, timerOf } from "../js/game.mjs";
import { CATS, band } from "../js/words.mjs";

const rt = (s) => JSON.parse(JSON.stringify(s));
const seats = (names) => names.map((name) => ({ kind: "human", name }));
const say = (s, seat, w) => game.apply(rt(s), seat, { t: "word", w });
// words that can never clash: each seat gets its own made-up word
const safe = (s, r) => { for (const i of s.people) s = say(s, i, `zz${r}q${i}`); return s; };

test("2 players: different words survive, the same answer ends the game", () => {
  let s = game.setup(2, {}, Math.random, seats(["Ana", "Ben"]));
  assert.equal(s.timer, 0, "timer off by default");
  const c1 = game.publicView(s).cat; assert.ok(c1 && c1.name);
  s = say(s, 0, "beach");
  const pub = JSON.stringify(game.publicView(s));
  assert.ok(!pub.includes("beach"), "no word in the public view before the reveal");
  assert.deepEqual(game.privateView(s, 0), { word: "beach" });
  assert.deepEqual(game.privateView(s, 1), {});
  assert.throws(() => say(s, 0, "sand"), /Not your turn/, "a locked word can't change");
  s = say(s, 1, "winter");
  assert.equal(s.score, 1); assert.equal(s.round, 2); assert.equal(s.over, false);
  assert.notEqual(game.publicView(s).cat.id, c1.id, "a new category");
  s = say(s, 0, "Pizza"); s = say(s, 1, "pizzas");
  assert.equal(s.over, true); assert.equal(s.end, "same"); assert.equal(s.score, 1, "score = rounds survived");
  assert.deepEqual(s.trail.at(-1).clash, [0, 1]); assert.equal(s.best, 1);
  assert.throws(() => say(s, 0, "more"), /isn't allowed/);
});

test("aliases in the dealt category end the game (4 = four)", () => {
  let s = game.setup(2, {}, Math.random, seats(["A", "B"]));
  s.order[0] = CATS.find((c) => c.name === "Numbers 1 to 10").id;
  s = say(s, 0, "4"); s = say(s, 1, "Four");
  assert.equal(s.end, "same"); assert.equal(s.score, 0);
});

test("3 and 4 players: any two the same and everyone loses", () => {
  let s = game.setup(4, {}, Math.random, seats(["A", "B", "C", "D"]));
  s = say(s, 0, "red"); s = say(s, 1, "blue"); s = say(s, 2, "green"); s = say(s, 3, "pink");
  assert.equal(s.over, false); assert.equal(s.score, 1);
  s = say(s, 0, "x1"); s = say(s, 1, "x2"); s = say(s, 2, "x3"); s = say(s, 3, "X2!");
  assert.equal(s.over, true); assert.deepEqual(s.trail.at(-1).clash, [1, 3]);
  let t = game.setup(3, {}, Math.random, seats(["A", "B", "C"]));
  t = say(t, 0, "cat"); t = say(t, 1, "dog"); t = say(t, 2, "Cats");
  assert.equal(t.over, true, "2 of 3 the same"); assert.deepEqual(t.trail.at(-1).clash, [0, 2]);
  assert.equal(game.maxSeats, 4, "2 to 4 players");
});

test("timer: a time-out ends the game; options are checked", () => {
  let s = game.setup(2, { timer: 10 }, Math.random, seats(["A", "B"]));
  assert.equal(s.timer, 10);
  s = safe(s, 1); s = say(s, 0, "lime");
  s = game.apply(rt(s), 1, { t: "timeout" });
  assert.equal(s.over, true); assert.equal(s.end, "time"); assert.equal(s.score, 1);
  assert.equal(s.trail.at(-1).late, 1);
  assert.throws(() => game.apply(rt(s), 0, { t: "timeout" }), /isn't allowed/, "no time-out after the end");
  assert.equal(timerOf(7), 0, "odd values fall back to off"); assert.equal(timerOf("15"), 15); assert.equal(timerOf(undefined), 0);
  assert.equal(game.setup(2, { timer: 99 }, Math.random, seats(["A", "B"])).timer, 0);
});

test("no repeat category in one game; the deck ends the game as a full win", () => {
  let s = game.setup(2, {}, Math.random, seats(["A", "B"]));
  const seen = new Set();
  let r = 0;
  while (!s.over) { const c = game.publicView(s).cat.id; assert.ok(!seen.has(c), "repeat category " + CATS[c].name); seen.add(c); s = safe(s, ++r); }
  assert.equal(seen.size, CATS.length); assert.equal(s.end, "all"); assert.equal(s.score, CATS.length);
  assert.deepEqual(s.trail.slice(0, 3).map((t) => band(t.c)), [0, 0, 0], "wide lists first");
});

test("best score: kept across Play again, the higher one wins", () => {
  let s = game.setup(2, {}, Math.random, seats(["A", "B"]));
  s = safe(s, 1); s = safe(s, 2); s = say(s, 0, "same"); s = say(s, 1, "same");
  assert.equal(s.best, 2);
  assert.deepEqual(game.toAct(s), [0, 1]);
  s = game.apply(rt(s), 1, { t: "again", g: 1 }, Math.random);
  assert.equal(s.over, false); assert.equal(s.trail.length, 0); assert.equal(s.round, 1); assert.equal(s.score, 0); assert.equal(s.gameNo, 2);
  assert.throws(() => game.apply(rt(s), 0, { t: "again", g: 1 }, Math.random), /Not your turn|isn't over/, "a second tap does nothing");
  s = say(s, 0, "same"); s = say(s, 1, "same");
  assert.equal(s.best, 2, "a shorter game keeps the best");
  s = game.apply(rt(s), 0, { t: "again", g: 2 }, Math.random);
  for (let r = 1; r <= 4; r++) s = safe(s, r);
  s = say(s, 0, "same"); s = say(s, 1, "same");
  assert.equal(s.best, 4);
});

test("computer seats sit out; a seat handed to a computer passes", () => {
  const st = [{ kind: "human", name: "A" }, { kind: "computer", name: "C2" }, { kind: "human", name: "B" }, { kind: "empty", name: "" }];
  let s = game.setup(4, {}, Math.random, st);
  assert.deepEqual(s.people, [0, 2]); assert.deepEqual(game.toAct(s), [0, 2]);
  s = say(s, 0, "tea");
  s = game.apply(rt(s), 2, game.bot({ pub: game.publicView(s) }, 2), Math.random);
  assert.equal(s.trail.length, 1, "a pass lets the round reveal"); assert.equal(s.over, false);
  assert.throws(() => game.setup(4, {}, Math.random, [st[0], st[1], st[3], st[1]]), /at least 2/);
});

test("random games: never stuck, JSON-safe, nothing secret leaks", () => {
  const pool = ["red", "blue", "one", "1", "dog", "cat", "x"];
  for (let g = 0; g < 300; g++) {
    const n = 2 + (g % 3);
    let s = game.setup(n, { timer: g % 2 ? 10 : 0 }, Math.random, seats(Array.from({ length: n }, (_, i) => "P" + i)));
    for (let step = 0; step < 2000 && !s.over; step++) {
      const who = game.toAct(s); assert.ok(who.length > 0, "someone can always act");
      const seat = who[Math.floor(Math.random() * who.length)];
      if (s.timer && Math.random() < 0.01) { s = game.apply(rt(s), seat, { t: "timeout" }); break; }
      const w = Math.random() < 0.3 ? pool[Math.floor(Math.random() * pool.length)] : "w" + step + "s" + seat;
      s = say(s, seat, w);
      if (!s.over && s.words[seat] != null && w.startsWith("w")) {   // unique words only (pool words may be in the trail)
        assert.ok(!JSON.stringify(game.publicView(s)).includes('"' + w + '"'), "a locked word is not public");
        for (const j of s.people) if (j !== seat) assert.ok(!JSON.stringify(game.privateView(s, j)).includes('"' + w + '"') || s.words[j] === w);
      }
      assert.deepEqual(rt(s), s);
    }
    assert.ok(s.over, "every game ends");
    assert.equal(s.score, s.trail.filter((t) => !t.clash.length && t.late < 0).length, "score = clean rounds");
  }
});
