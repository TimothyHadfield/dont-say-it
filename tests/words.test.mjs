import { test } from "node:test";
import assert from "node:assert/strict";
import { wordKey, cleanWord, CATS, answerKey, clashSeats, groupWords, deckOrder, band, wordProblem } from "../js/words.mjs";

const cat = (name) => { const c = CATS.find((x) => x.name === name); assert.ok(c, "no category " + name); return c.id; };

test("matching ignores case, spaces, punctuation, accents; & = and", () => {
  const same = [["Summer", "summer"], ["SUM MER", "summer"], ["sum-mer!", "Summer"], ["Jalapeño", "jalapeno"], ["  piñata ", "PINATA"], ["Cookies & Cream", "cookies and cream"], ["Ice-cream.", "icecream"]];
  for (const [a, b] of same) assert.equal(wordKey(a), wordKey(b), `${a} = ${b}`);
});

test("simple plurals match the singular, nothing fuzzier", () => {
  const same = [["cat", "cats"], ["box", "boxes"], ["cherry", "cherries"], ["glass", "glasses"], ["peach", "peaches"], ["Spades", "spade"]];
  for (const [a, b] of same) assert.equal(wordKey(a), wordKey(b), `${a} = ${b}`);
  const diff = [["cat", "cut"], ["red", "reds hat"], ["mouse", "mice"], ["bus", "bush"], ["sea", "see"]];
  for (const [a, b] of diff) assert.notEqual(wordKey(a), wordKey(b), `${a} != ${b}`);
  assert.equal(wordKey("glass"), "glass"); assert.equal(wordKey("gas"), "gas");
});

test("aliases count as the same answer, only inside their category", () => {
  const nums = cat("Numbers 1 to 10"), ff = cat("Fast food chains"), seasons = cat("Seasons"), suits = cat("Card suits");
  assert.equal(answerKey(nums, "4"), answerKey(nums, "Four"));
  assert.equal(answerKey(nums, "ten"), answerKey(nums, "10"));
  assert.notEqual(answerKey(nums, "4"), answerKey(nums, "5"));
  assert.equal(answerKey(ff, "McDonald's"), answerKey(ff, "mcdonalds"));
  assert.equal(answerKey(ff, "Mickey D's"), answerKey(ff, "McDonalds"));
  assert.equal(answerKey(ff, "in n out"), answerKey(ff, "In-N-Out"));
  assert.equal(answerKey(seasons, "Autumn"), answerKey(seasons, "fall"));
  assert.equal(answerKey(suits, "heart"), answerKey(suits, "Hearts"));
  assert.equal(answerKey(cat("Vegetables"), "potatoes"), answerKey(cat("Vegetables"), "Potato"), "-oes plural via alias");
  assert.equal(answerKey(cat("Halloween candy"), "M&Ms"), answerKey(cat("Halloween candy"), "m and m's"));
  assert.notEqual(answerKey(seasons, "four"), answerKey(seasons, "4"), "number aliases belong to number categories");
  assert.equal(answerKey(seasons, "Sprung"), wordKey("Sprung"), "a word not on the list keeps its own key");
});

test("clash: any two of 2 to 4 players saying the same answer", () => {
  const nums = cat("Numbers 1 to 10");
  assert.deepEqual(clashSeats(nums, ["7", "seven"]), [0, 1], "2 players, alias");
  assert.deepEqual(clashSeats(nums, ["7", "3"]), [], "2 players, different");
  assert.deepEqual(clashSeats(nums, ["1", "2", "three"]), [], "3 players, all different");
  assert.deepEqual(clashSeats(nums, ["1", "2", "One"]), [0, 2], "3 players, seats 0 and 2");
  assert.deepEqual(clashSeats(nums, ["1", "2", "3", "4"]), [], "4 players, all different");
  assert.deepEqual(clashSeats(nums, ["1", "2", "3", "TWO"]), [1, 3], "4 players, the last two");
  assert.deepEqual(clashSeats(nums, ["1", "1", "2", "2"]), [0, 1, 2, 3], "4 players, two pairs");
  assert.deepEqual(clashSeats(nums, ["eleven", "Eleven!"]), [0, 1], "off-list words still clash");
  assert.deepEqual(clashSeats(nums, ["4", ""]), [], "a sat-out seat never clashes");
  assert.deepEqual(clashSeats(nums, ["", "", "5"]), [], "two empty seats are not the same word");
  assert.equal(groupWords(nums, ["7", "seven", "3"])[0].seats.length, 2);
  assert.deepEqual(groupWords(nums, ["7", "seven", "Seven"])[0].forms, ["7", "seven"], "both spellings shown once");
});

test("every category is a small closed list with no clashing aliases", () => {
  assert.ok(CATS.length >= 80, `80+ categories (${CATS.length})`);
  const names = new Set();
  for (const c of CATS) {
    assert.ok(!names.has(c.name), "duplicate category " + c.name); names.add(c.name);
    assert.ok(c.answers.length >= 2 && c.answers.length <= 12, `${c.name}: 2 to 12 answers (${c.answers.length})`);
    const mains = c.answers.map((a) => wordKey(a));
    assert.equal(new Set(mains).size, mains.length, `${c.name}: two answers fold to the same word`);
    for (const k of mains) assert.ok(k, `${c.name}: empty answer`);
    // an alias must not be another answer's own key
    for (const [k, m] of c.alias) if (mains.includes(k)) assert.equal(k, m, `${c.name}: alias ${k} is also an answer`);
  }
});

test("deck: every category once, wide lists first, tight lists later", () => {
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let g = 0; g < 50; g++) {
    const d = deckOrder(rng);
    assert.equal(d.length, CATS.length); assert.equal(new Set(d).size, CATS.length, "no repeat category");
    assert.deepEqual(d.slice(0, 3).map(band), [0, 0, 0], "rounds 1-3 wide");
    assert.deepEqual(d.slice(3, 6).map(band), [1, 1, 1], "rounds 4-6 middle");
    assert.deepEqual(d.slice(6, 10).map(band), [2, 2, 2, 2], "rounds 7-10 tight");
    assert.equal(band(d[10]), 3, "round 11 very tight");
  }
  const a = deckOrder(() => 0.1).join(), b = deckOrder(() => 0.9).join();
  assert.notEqual(a, b, "shuffled");
});

test("words are tidied; empty is refused", () => {
  assert.equal(cleanWord("  ice    cream "), "ice cream");
  assert.equal(cleanWord("x".repeat(50)).length, 30);
  assert.equal(wordProblem("  "), "Type a word."); assert.equal(wordProblem("?!"), "Type a word."); assert.equal(wordProblem("red"), "");
});
