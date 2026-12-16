// Don't Say the Same Word: the pure rules. No DOM. Shared by the page, the online game and the tests.
import { CATEGORY_LIST } from "./categories.mjs";

// The key two words are compared by: case, spaces, punctuation and accents ignored, "&" read as "and",
// simple plurals folded to the singular (cats/cat, boxes/box, cherries/cherry, glasses/glass). Nothing fuzzier.
// (Same rule as the Same Word site.)
export function wordKey(w) {
  let k = String(w == null ? "" : w).normalize("NFD").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
  if (k.length > 4 && k.endsWith("ies")) k = k.slice(0, -3) + "y";
  else if (k.length > 4 && /(ss|sh|ch|x|z)es$/.test(k)) k = k.slice(0, -2);
  else if (k.length > 3 && k.endsWith("s") && !k.endsWith("ss")) k = k.slice(0, -1);
  return k;
}

// What a player typed, tidied for showing: one line, single spaces, at most 30 characters.
export const MAX_LEN = 30;
export function cleanWord(w) { return String(w == null ? "" : w).replace(/\s+/g, " ").trim().slice(0, MAX_LEN); }

// ------------------------------------------------------------------ categories
// CATS[i] = { id, name, answers: ["Shown spelling", ...], alias: Map(key -> key of the answer) }
export const CATS = CATEGORY_LIST.map(([name, list], id) => {
  const answers = [], alias = new Map();
  for (const grp of list.split(",")) {
    const forms = grp.split("=").map((x) => x.trim()).filter(Boolean);
    if (!forms.length) continue;
    const main = wordKey(forms[0]);
    answers.push(forms[0]);
    for (const f of forms) alias.set(wordKey(f), main);
  }
  return { id, name, answers, alias };
});

// The key a word is compared by inside one category: an alias counts as its answer ("four" = "4").
export function answerKey(cat, w) {
  const k = wordKey(w), c = CATS[cat];
  return (c && c.alias.get(k)) || k;
}

// Size bands: wide lists are dealt first, tight ones later.
export function band(cat) {
  const n = CATS[cat].answers.length;
  return n >= 9 ? 0 : n >= 6 ? 1 : n >= 4 ? 2 : 3;
}
// How many rounds come from each band before the next one starts (the rest of each band follows, tightest first).
export const RAMP = [3, 3, 4];
// The order categories are dealt in one game: 3 wide, 3 middle, 4 tight, then every very tight one,
// then what is left (tight, middle, wide). Random inside each band; never the same category twice.
export function deckOrder(rng) {
  const r = typeof rng === "function" ? rng : Math.random;
  const bands = [[], [], [], []];
  CATS.forEach((c) => bands[band(c.id)].push(c.id));
  for (const b of bands) for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  const out = [];
  RAMP.forEach((n, k) => out.push(...bands[k].splice(0, n)));
  for (const k of [3, 2, 1, 0]) out.push(...bands[k]);
  return out;
}

// ------------------------------------------------------------------ a round
// Why a word can't be locked in, or "" if it can.
export function wordProblem(w) {
  return wordKey(cleanWord(w)) ? "" : "Type a word.";
}

// Group one round's words by answer key. words: array (null/"" = no word from that seat).
// Returns [{ key, word, seats: [i...] }], biggest group first (ties: the order the first word was given).
export function groupWords(cat, words) {
  const map = new Map();
  (words || []).forEach((w, i) => {
    if (w == null || w === "") return;
    const k = answerKey(cat, w); if (!k) return;
    if (!map.has(k)) map.set(k, { key: k, word: cleanWord(w), forms: [], seats: [], first: i });
    const g = map.get(k), f = cleanWord(w);
    g.seats.push(i);
    if (!g.forms.some((x) => x.toLowerCase() === f.toLowerCase())) g.forms.push(f);   // "4" and "Four" both shown
  });
  return [...map.values()].sort((a, b) => b.seats.length - a.seats.length || a.first - b.first).map(({ key, word, forms, seats }) => ({ key, word, forms, seats }));
}

// The seats that said the same answer as someone else this round ([] = everyone different: you survive).
export function clashSeats(cat, words) {
  return groupWords(cat, words).filter((g) => g.seats.length > 1).flatMap((g) => g.seats).sort((a, b) => a - b);
}
