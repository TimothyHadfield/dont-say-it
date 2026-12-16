// Breaks the rules one at a time (in a temp copy) and checks the tests catch every break.
// node tools/mutation-check.mjs
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { spawnSync } from "node:child_process";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const M = [
  ["js/words.mjs", '.toLowerCase()', '', "case not ignored"],
  ["js/words.mjs", '.replace(/[^a-z0-9]/g, "")', '.replace(/[^a-z0-9 ]/g, "")', "spaces not ignored"],
  ["js/words.mjs", '.normalize("NFD")', '', "accents not ignored"],
  ["js/words.mjs", '.replace(/&/g, "and")', '', "& not read as and"],
  ["js/words.mjs", 'k = k.slice(0, -1);', '', "plural s not folded"],
  ["js/words.mjs", 'k = k.slice(0, -3) + "y";', '', "plural ies not folded"],
  ["js/words.mjs", '!k.endsWith("ss")', 'true', "double s treated as plural"],
  ["js/words.mjs", 'return (c && c.alias.get(k)) || k;', 'return k;', "aliases ignored"],
  ["js/words.mjs", 'for (const f of forms) alias.set(wordKey(f), main);', 'alias.set(main, main);', "only the first spelling counts"],
  ["js/words.mjs", '.filter((g) => g.seats.length > 1)', '.filter((g) => g.seats.length > 2)', "a pair is not a clash"],
  ["js/words.mjs", '.filter((g) => g.seats.length > 1)', '.filter((g, i) => i === 0 && g.seats.length > 1 && g.seats.includes(0))', "only clashes with player 1 count"],
  ["js/words.mjs", 'if (w == null || w === "") return;\n    const k = answerKey(cat, w); if (!k) return;', 'const k = answerKey(cat, w);', "empty seats clash"],
  ["js/words.mjs", 'RAMP.forEach((n, k) => out.push(...bands[k].splice(0, n)));', '', "no easy start"],
  ["js/words.mjs", 'for (const k of [3, 2, 1, 0]) out.push(...bands[k]);', 'for (const k of [3, 2, 1, 0]) out.push(...bands[k], ...bands[k].slice(0, 1));', "a category repeats"],
  ["js/words.mjs", 'const j = Math.floor(r() * (i + 1));', 'const j = i;', "no shuffle"],
  ["js/game.mjs", 'end(s, "time");', 's.round++;', "time-out doesn't end the game"],
  ["js/game.mjs", 'if (clash.length) { end(s, "same"); return; }', '', "a clash doesn't end the game"],
  ["js/game.mjs", 's.best = s.best == null ? s.score : Math.max(s.best, s.score);', 's.best = s.score;', "best not kept"],
  ["js/game.mjs", 's.best = s.best == null ? s.score : Math.max(s.best, s.score);', 's.best = s.best == null ? s.score : Math.min(s.best, s.score);', "best = lowest"],
  ["js/game.mjs", 's.score++;', '', "survived rounds not counted"],
  ["js/game.mjs", 'locked: s.people.map((i) => s.words[i] != null)', 'locked: s.words', "words leak to the public view"],
  ["js/game.mjs", 'return s.people.filter((i) => s.words[i] == null);', 'return s.people;', "a locked word can change"],
  ["js/game.mjs", 'timer: timerOf(o.timer)', 'timer: o.timer || 0', "timer option not checked"],
  ["js/game.mjs", "seats[i].kind !== \"computer\" && ", "", "computer seats play"],
  ["js/table.mjs", "counting ? Math.max(1, p.trail.length) : p.round", "p.round", "top bar round spoils the result during the 3-2-1"],
  ["js/table.mjs", "counting && survived(p.trail.at(-1)) ? p.score - 1 : p.score", "p.score", "top bar score spoils the result during the 3-2-1"],
  ["js/table.mjs", "counting && survived(p.trail.at(-1)) ? p.score - 1 : p.score", "counting ? p.score - 1 : p.score", "a clash takes a point off during the count"],
  ["js/table.mjs", '(level >= 2 ? "Only " : "")', '""', "tight lists not called out"],
  ["js/table.mjs", "prev != null && rounds > prev", "prev == null || rounds > prev", "first game called a new best"],
  ["js/table.mjs", "prev != null && rounds > prev", "prev != null && rounds >= prev", "a tie called a new best"],
  ["js/table.mjs", 'if (t.late >= 0) ws.push("time\'s up");', "", "share hides a time-out"],
  ["js/table.mjs", "Math.min(600,", "Math.min(70,", "reveal too fast to feel"],];
let caught = 0;
for (const [file, from, to, what] of M) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dsi-mut-"));
  for (const d of ["js", "tests"]) fs.cpSync(path.join(root, d), path.join(tmp, d), { recursive: true });
  fs.writeFileSync(path.join(tmp, "package.json"), '{"type":"module"}');
  const f = path.join(tmp, file), src = fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n");   // a Windows checkout has CRLF
  if (!src.includes(from)) { console.log("MISSING  " + what); fs.rmSync(tmp, { recursive: true, force: true }); continue; }
  fs.writeFileSync(f, src.replace(from, to));
  const r = spawnSync(process.execPath, ["--test", "tests/words.test.mjs", "tests/game.test.mjs", "tests/table.test.mjs"], { cwd: tmp, encoding: "utf8" });
  const ok = r.status !== 0; if (ok) caught++;
  console.log((ok ? "caught   " : "MISSED   ") + what);
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`${caught} of ${M.length} breaks caught`); process.exitCode = caught === M.length ? 0 : 1;
