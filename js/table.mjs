// Don't Say the Same Word: what the table shows around the rules (pure, no DOM; tests/table.test.mjs).
import { CATS, band, groupWords } from "./words.mjs";

const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
const survived = (t) => !!t && !t.clash.length && !(t.late >= 0);

// During the 3-2-1 the game has already moved on (or ended). The top bar shows the round being
// revealed and the score before it, so it doesn't give the result away before the words appear.
export function shownRound(p, counting) {
  return counting ? Math.max(1, p.trail.length) : p.round;
}
export function shownScore(p, counting) {
  return counting && survived(p.trail.at(-1)) ? p.score - 1 : p.score;
}

// How many answers the category has, and how tight that is (0 wide ... 3 very tight; the same bands
// the deck is dealt in). Tight lists say "Only".
export function sizeTag(cat) {
  const n = CATS[cat].answers.length, level = band(cat);
  return { n, text: (level >= 2 ? "Only " : "") + n + " answers", level };
}

// A new best: more rounds than the group's best before this game. The group's first game isn't one.
export function beatsBest(prev, rounds) {
  return prev != null && rounds > prev;
}

// The text "Share" sends after a game: the score, every round's category and words, then the link.
export function shareText(p, url) {
  if (!p.over || !p.trail.length) return "";
  const rows = p.trail.map((t, r) => {
    const ws = groupWords(t.c, t.words).map((g) => g.forms.join(" / ") + (g.seats.length > 1 ? " ×" + g.seats.length : ""));
    if (t.late >= 0) ws.push("time's up");
    return `${r + 1}. ${t.name}: ${ws.join(" · ")}`;
  });
  return [`Don't Say the Same Word: we lasted ${plural(p.score, "round")}`, ...rows, url].filter((x) => x !== "").join("\n");
}

// Milliseconds between cards in the reveal: one card at a time (2 players: a long beat before the second).
export function revealStep(cards) {
  if (cards <= 1) return 0;
  return Math.max(400, Math.min(600, Math.floor(1800 / (cards - 1))));
}
