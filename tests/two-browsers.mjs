// Two phones in one room, on the REAL shared Firestore project (like _online/test/two-browsers.mjs).
// node tests/two-browsers.mjs <url> [outDir] [--engine webkit|chromium]
// Host makes a room (2-digit code), a friend sees "Find players" and joins with the code, the host turns the
// 10 s timer on, starts; round 1 two different words (the friend's word is not on the host's screen before the
// reveal), round 2 the host lets the clock run out -> "Time's up!" on both; Play again; both say the same
// word -> "Same word!" on both; best kept. The host then leaves (the kit's expiry sweeps the room).
import { createRequire } from "node:module"; import path from "node:path"; import os from "node:os"; import fs from "node:fs";
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), ".claude/tools/node_modules/playwright"));
const url = process.argv[2] || "http://127.0.0.1:8149/", out = process.argv[3] && !process.argv[3].startsWith("--") ? process.argv[3] : null;
const engine = process.argv.includes("--engine") ? process.argv[process.argv.indexOf("--engine") + 1] : "webkit";
if (out) fs.mkdirSync(out, { recursive: true });
const bad = [], ok = (c, t) => { console.log((c ? "ok   " : "FAIL ") + t); if (!c) bad.push(t); };
const b = await pw[engine].launch();
const dev = { ...pw.devices["iPhone 15"], viewport: { width: 393, height: 659 } };
if (engine !== "webkit") delete dev.isMobile;
const mk = async (tag) => { const ctx = await b.newContext(dev), page = await ctx.newPage(); page.setDefaultTimeout(30000); const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); }); await page.goto(url); await page.waitForFunction(() => window.DontSay); return { page, errs, tag }; };
const shot = (p, n) => (out ? p.page.screenshot({ path: path.join(out, `${p.tag}-${n}.png`) }) : null);
const say = async (p, w) => { await p.page.locator("#word").fill(w); await p.page.locator("[data-act=lock]").click(); };
const H = await mk("host"), F = await mk("friend");
let code = "";
try {
  await H.page.click("[data-act=online]"); await H.page.fill("#netName", "Hosty"); await H.page.click("[data-act=netcreate]");
  await H.page.waitForSelector("#netCodeShow"); code = (await H.page.textContent("#netCodeShow")).trim();
  ok(/^[1-9][0-9]$/.test(code), "room made, 2-digit code " + code);
  await H.page.click("[data-act=nettimer][data-d='1']");
  await H.page.waitForFunction(() => /10 s/.test(document.querySelector(".setup .tmr").textContent));
  ok(true, "host turned the timer on: 10 s");
  await F.page.click("[data-act=online]");
  ok(await F.page.waitForSelector("[data-online-find]", { timeout: 10000 }).then(() => true, () => false), "the friend sees the Find players button");
  await shot(F, "0-online");
  await F.page.fill("#netName", "Frendo"); await F.page.fill("#netCode", code); await F.page.click("[data-act=netjoin]");
  await H.page.waitForFunction(() => /Frendo/.test(document.querySelector(".net-people").textContent));
  ok(true, "the friend shows in the host's lobby");
  await F.page.waitForFunction(() => /10 s/.test((document.querySelector(".setup .tmr") || {}).textContent || ""));
  ok(true, "the friend's lobby shows the 10 s timer");
  await shot(H, "1-lobby"); await shot(F, "1-lobby");
  await H.page.click("[data-act=netstart]");
  await Promise.all([H.page.waitForSelector("#word"), F.page.waitForSelector("#word")]);
  const c1 = (await H.page.textContent("#catName")).trim();
  ok(c1 && c1 === (await F.page.textContent("#catName")).trim(), "both phones show the same category: " + c1);
  ok(await H.page.$("#clock") && await F.page.$("#clock"), "both phones show the clock");
  await say(F, "Zebrafish");
  await H.page.waitForFunction(() => document.querySelectorAll(".pchip.in").length === 1);
  ok(!/zebrafish/i.test(await H.page.textContent("#v-play")), "the friend's word is not on the host's screen before the reveal");
  await shot(H, "2-typing"); await shot(F, "2-locked");
  await say(H, "Yakbutter");
  for (const p of [H, F]) await p.page.waitForFunction(() => document.querySelectorAll(".stage .prev .grp.ok").length === 2, null, { timeout: 30000 });
  ok(/yakbutter/i.test(await F.page.textContent(".stage")) && /zebrafish/i.test(await H.page.textContent(".stage")), "both see both words, green, after the 3-2-1");
  await shot(H, "3-survived");
  // round 2: the friend answers, the host lets the clock run out
  await F.page.waitForSelector("#word"); await say(F, "Quokka");
  for (const p of [H, F]) await p.page.waitForSelector(".stage .result.lose", { timeout: 30000 });
  ok(/Time's up!/.test(await H.page.textContent(".stage")) && /Time's up!/.test(await F.page.textContent(".stage")), "host's clock ran out: Time's up! on both");
  ok(/You lasted 1 round(?!s)/.test(await F.page.textContent(".stage")), "lasted 1 round");
  await shot(H, "4-timeup"); await shot(F, "4-timeup");
  const rec = await H.page.evaluate(() => Profile.log().at(-1));
  ok(rec && rec.sc === 1 && rec.m === "online", "the game is in the host's game log " + JSON.stringify(rec));
  await F.page.click("[data-act=again]");
  for (const p of [H, F]) await p.page.waitForFunction(() => /Round\s*1/.test(document.querySelector(".rnd").textContent) && document.querySelector("#word"), null, { timeout: 30000 });
  ok(/Best: 1 round(?!s)/.test(await H.page.textContent(".trail-wrap")), "play again: fresh game on both, best kept");
  await say(H, "Same"); await say(F, "same!");
  for (const p of [H, F]) await p.page.waitForSelector(".stage .result.lose", { timeout: 30000 });
  ok(/Same word!/.test(await H.page.textContent(".stage")) && /Same word!/.test(await F.page.textContent(".stage")), "same word: game over on both");
  await F.page.waitForTimeout(900); await shot(F, "5-same");
  for (const p of [H, F]) ok(await p.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), p.tag + ": no sideways scroll");
} catch (e) { ok(false, String(e.message).split("\n")[0]); if (out) { await shot(H, "x"); await shot(F, "x"); } }
try { await H.page.click("#tabs [data-tab=settings]"); await H.page.click("[data-act=netleave]"); await H.page.waitForTimeout(1500); } catch (e) { /* ignore */ }
for (const p of [H, F]) ok(!p.errs.length, p.tag + ": no page errors " + p.errs.slice(0, 2).join(" | "));
await b.close();
console.log(bad.length ? `\n${bad.length} FAILED` : "\nall ok"); process.exitCode = bad.length ? 1 : 0;
