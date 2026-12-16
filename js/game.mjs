// Don't Say the Same Word: the game in the shape the shared online kit wants (js/online.js = _online/online.js).
// The one-phone game drives the same functions directly.
//
// A round: everyone gets the same category and locks in one word in secret (their private doc only).
// When the last one is in, all words are revealed at once. If any two players gave the same answer
// (aliases and simple plurals count), everyone loses together. Otherwise the round counts and the next
// category comes. Score = rounds survived. With the timer on, a player whose time runs out ends the game.
// After the end anyone may start the next game (the trail clears, the group's best stays).
//
// A computer seat (an open seat the host started with) sits out: there is no computer player. A seat the
// kit hands to a computer mid-game (its person left) passes its rounds ("pass" = no word, can't clash).
import { CATS, cleanWord, wordProblem, clashSeats, deckOrder, wordKey, groupWords, answerKey } from "./words.mjs";

const clean = (s, n) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, n);
export const MIN_PLAYERS = 2, MAX_PLAYERS = 4;
export const TIMER_STEPS = [0, 5, 10, 15, 20, 30];   // seconds; 0 = off
export const TIMER_DEFAULT = 10;                       // what "on" means
export const timerOf = (t) => (TIMER_STEPS.includes(Math.round(Number(t))) ? Math.round(Number(t)) : 0);

export const game = {
  id: "dont-say-it", minSeats: 2, maxSeats: MAX_PLAYERS,

  // options: { timer: seconds per word, 0 = off }
  setup(n, options, rng, seats) {
    const o = options || {}, people = [];
    for (let i = 0; i < n; i++) if (!seats || !seats[i] || (seats[i].kind !== "computer" && seats[i].kind !== "empty")) people.push(i);
    if (people.length < MIN_PLAYERS) throw new Error("This game needs at least 2 players.");
    return fresh({
      v: 1, n,
      names: Array.from({ length: n }, (_, i) => clean(seats && seats[i] && seats[i].name, 20) || "Player " + (i + 1)),
      people, timer: timerOf(o.timer), best: null, gameNo: 1,
    }, rng);
  },

  toAct(s) {
    if (s.over) return s.people.filter((i) => !s.skip.includes(i));
    return s.people.filter((i) => s.words[i] == null);
  },

  apply(s, seat, a, rng) {
    if (!a || !game.toAct(s).includes(seat)) throw new Error("Not your turn.");
    if (a.t === "pass") {                       // a computer playing an away player's seat
      if (s.over) s.skip.push(seat); else { s.words[seat] = ""; reveal(s); }
      return s;
    }
    if (a.t === "again") {
      if (!s.over) throw new Error("The game isn't over.");
      if (a.g != null && a.g !== s.gameNo) throw new Error("A new game already started.");
      s.gameNo++;
      return fresh(s, rng);
    }
    if (a.t === "timeout" && !s.over) {          // this player's clock ran out with no word
      const words = s.words.slice();
      s.trail.push({ c: s.order[s.round - 1], name: CATS[s.order[s.round - 1]].name, words, clash: [], late: seat });
      s.words = Array(s.n).fill(null);
      end(s, "time");
      return s;
    }
    if (a.t === "word" && !s.over) {
      const why = wordProblem(a.w);
      if (why) throw new Error(why);
      s.words[seat] = cleanWord(a.w);
      reveal(s);
      return s;
    }
    throw new Error("That move isn't allowed now.");
  },

  publicView(s) {
    const c = s.over ? null : s.order[s.round - 1];
    return { n: s.n, names: s.names, people: s.people, timer: s.timer, round: s.round,
      cat: c == null ? null : { id: c, name: CATS[c].name },
      locked: s.people.map((i) => s.words[i] != null), trail: s.trail, score: s.score, over: s.over, end: s.end,
      best: s.best, gameNo: s.gameNo };
  },

  // Only this seat's word for the round in progress (null until locked in).
  privateView(s, seat) { return s.over || s.words[seat] == null ? {} : { word: s.words[seat] }; },

  bot(ctx, seat) { return { t: "pass" }; },

  isOver() { return false; },   // after the end the table stays open for "Play again"
};

// A new game for the same players (keeps names, timer, best, gameNo).
function fresh(s, rng) {
  s.order = deckOrder(rng || Math.random);
  s.round = 1; s.words = Array(s.n).fill(null); s.trail = []; s.score = 0;
  s.over = false; s.end = null; s.skip = [];
  return s;
}

function end(s, why) {
  s.over = true; s.end = why;
  s.best = s.best == null ? s.score : Math.max(s.best, s.score);
}

// All words in: reveal them together; a clash ends the game, otherwise the round counts.
function reveal(s) {
  if (s.people.some((i) => s.words[i] == null)) return;
  const c = s.order[s.round - 1], words = s.words.slice(), clash = clashSeats(c, words);
  s.trail.push({ c, name: CATS[c].name, words, clash, late: -1 });
  s.words = Array(s.n).fill(null);
  if (clash.length) { end(s, "same"); return; }
  s.score++;
  if (s.round >= s.order.length) { end(s, "all"); return; }
  s.round++;
}

export { wordKey, groupWords, answerKey, CATS };
