// One phone, headless: a 2-player game to a clash, the timer running out, a 4-player round with long words,
// at iPhone size (WebKit) and laptop (Chromium).  node tests/local-ui.mjs <url> [outDir]
import { createRequire } from "node:module"; import path from "node:path"; import os from "node:os"; import fs from "node:fs";
const require = createRequire(import.meta.url);
const pw = require(path.join(os.homedir(), ".claude/tools/node_modules/playwright"));
const url = process.argv[2] || "http://127.0.0.1:8131/", out = process.argv[3] || null;
if (out) fs.mkdirSync(out, { recursive: true });
const bad = [], ok = (c, t) => { console.log((c ? "ok   " : "FAIL ") + t); if (!c) bad.push(t); };

async function run(tag, engine, ctxOpt) {
  const b = await pw[engine].launch(), ctx = await b.newContext({ ...ctxOpt, serviceWorkers: "block" }), page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message)); page.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  const shot = (n) => (out ? page.screenshot({ path: path.join(out, `${tag}-${n}.png`) }) : null);
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1);
  const onScreen = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && r.width > 0; }, sel);
  const word = async (w) => {
    await page.click("[data-act=uncover]");
    ok(await onScreen("#word"), `${tag}: the word box is on screen`);
    await page.fill("#word", w); await page.click("[data-act=lock]");
  };
  // deal these categories next (by name), for a known game
  const deal = (names) => page.evaluate((ns) => import("./js/words.mjs").then((m) => { const L = window.DontSay.L; ns.forEach((n, k) => { const id = m.CATS.find((c) => c.name === n).id; const j = L.s.order.indexOf(id); [L.s.order[L.s.round - 1 + k], L.s.order[j]] = [id, L.s.order[L.s.round - 1 + k]]; }); }), names);
  try {
    await page.goto(url); await page.waitForFunction(() => window.DontSay);
    await page.evaluate(() => { localStorage.clear(); }); await page.reload(); await page.waitForFunction(() => window.DontSay);
    await shot("0-home"); ok(await fits(), `${tag}: home fits, no scroll`);
    ok(/No timer/.test(await page.textContent("#v-play")) && /Off/.test(await page.textContent(".tmr")), `${tag}: timer off by default`);
    for (const [i, n] of ["Ana", "Ben"].entries()) await page.fill(`[data-name="${i}"]`, n);
    await page.click("[data-act=local]");
    await deal(["Colors of the rainbow", "Numbers 1 to 10"]);
    ok(!(await page.$("#word")), `${tag}: covered until a player taps`);
    ok(/Pass to Ana/.test(await page.textContent(".cover")), `${tag}: pass to the first player`);
    await page.click("[data-act=uncover]");
    ok(/Colors of the rainbow/.test(await page.textContent("#catName")), `${tag}: the category is shown`);
    await shot("1-typing");
    await page.fill("#word", "Red"); await page.click("[data-act=lock]");
    ok(!/\bRed\b/.test(await page.textContent("#v-play")), `${tag}: Ana's word is hidden from Ben`);
    await word("blue");
    await page.waitForSelector(".stage .count"); await shot("2-count");
    ok((await page.textContent(".rnd b")) === "1" && /Score 0/.test(await page.textContent(".topbar")), `${tag}: during the 3-2-1 the top bar still says round 1, score 0 (no spoiler)`);
    await page.waitForSelector(".groups.flip .grp");
    ok(!(await page.$(".stage .grp.ok")) && !(await page.$(".trail .tr")), `${tag}: the cards turn before the verdict and the trail`);
    await page.waitForSelector(".stage .prev .grp.ok"); await page.waitForTimeout(500);
    ok((await page.locator(".stage .grp.ok").count()) === 2 && /Different/.test(await page.textContent(".stage")), `${tag}: two different words shown in green`);
    ok(/Numbers 1 to 10/.test(await page.textContent("#catName")), `${tag}: next category shown`);
    ok(/Score 1/.test(await page.textContent(".topbar")), `${tag}: score 1`);
    ok((await page.textContent(".stage .size.lv0")) === "10 answers", `${tag}: the category says how many answers it has`);
    await shot("3-survived"); ok(await fits(), `${tag}: reveal fits, no scroll`);
    await page.reload(); await page.waitForFunction(() => window.DontSay);
    ok((await page.locator(".stage .grp.ok").count()) === 2 && !(await page.$(".stage .count")), `${tag}: a reload keeps the game and doesn't count again`);
    await word("4"); await word("Four");
    await page.waitForSelector(".stage .result.lose", { timeout: 8000 });
    ok(/Same word!/.test(await page.textContent(".stage")) && (await page.locator(".grp.clash").count()) === 1, `${tag}: 4 and four: "Same word!" in red`);
    ok(/You lasted 1 round\b/.test(await page.textContent(".stage")), `${tag}: lasted 1 round`);
    await page.waitForTimeout(900); await shot("4-clash"); ok(await fits(), `${tag}: game over fits, no scroll`);
    ok(!(await page.$(".newbest")), `${tag}: the first game isn't a "New best"`);
    await page.evaluate(() => { window.__shared = null; navigator.share = (d) => { window.__shared = d.text; return Promise.resolve(); }; });
    await page.click("[data-act=share]");
    const sh = (await page.evaluate(() => window.__shared)) || "";
    ok(sh.startsWith("Don't Say the Same Word: we lasted 1 round\n1. Colors of the rainbow: Red · blue\n2. Numbers 1 to 10: 4 / Four ×2\n"), `${tag}: Share sends every round ${JSON.stringify(sh)}`);
    const rec = await page.evaluate(() => Profile.log().at(-1));
    ok(rec && rec.r === "l" && rec.sc === 1 && rec.m === "friends", `${tag}: game log has the game ${JSON.stringify(rec)}`);
    await page.click("[data-act=again]");
    ok(/Best: 1 round(?!s)/.test(await page.textContent(".trail-wrap")), `${tag}: play again keeps the best`);
    await deal(["Seasons", "Card suits", "Coin flip"]);
    await word("zq1"); await word("zq2");
    await page.waitForSelector(".stage .prev"); ok((await page.textContent(".stage .size")) === "Only 4 answers", `${tag}: a tight list says "Only 4 answers"`);
    await word("zq3"); await word("zq4");
    await page.waitForFunction(() => /Coin flip/.test((document.querySelector("#catName") || {}).textContent || ""));
    ok(/Only 2 answers/.test(await page.textContent(".stage .size.lv3")), `${tag}: the tightest list is red`);
    await shot("4b-tight");
    await word("Heads"); await word("heads");
    await page.waitForSelector(".stage .result.lose", { timeout: 8000 });
    ok(/You lasted 2 rounds/.test(await page.textContent(".stage")) && /New best!/.test(await page.textContent(".stage")), `${tag}: 2 rounds beats 1: "New best!"`);
    await page.waitForTimeout(900); await shot("4c-newbest");
    await page.click("#tabs [data-tab=settings]"); await page.click("#v-settings [data-act=quit]");
    // timer: on = 10 s, then down to 5 s; nothing typed -> Time's up
    await page.click("[data-step=timer][data-d='1']");
    ok(/10 s/.test(await page.textContent(".tmr")), `${tag}: timer on goes to 10 s`);
    await page.click("[data-step=timer][data-d='-1']");
    ok(/5 s/.test(await page.textContent(".tmr")), `${tag}: timer 5 s`);
    await page.click("[data-act=local]");
    await word("kiwi");
    await page.click("[data-act=uncover]");
    ok(await onScreen("#clock"), `${tag}: the clock shows`);
    await page.waitForTimeout(1500); await shot("5-clock");
    await page.waitForSelector(".stage .result.lose", { timeout: 9000 });
    ok(/Time's up!/.test(await page.textContent(".stage")) && /You lasted 0 rounds/.test(await page.textContent(".stage")), `${tag}: timer ran out: Time's up, 0 rounds`);
    await shot("6-timeup");
    // typed but not locked when the clock ends -> locked in
    await page.click("[data-act=again]");
    await word("aaa1"); await page.click("[data-act=uncover]"); await page.fill("#word", "bbb2");
    await page.waitForSelector(".stage .prev", { timeout: 9000 });
    ok(/Score 1/.test(await page.textContent(".topbar")), `${tag}: a typed word is locked in when time runs out`);
    await page.click("#tabs [data-tab=settings]"); await page.click("#v-settings [data-act=quit]");
    await page.click("[data-step=timer][data-d='-1']");
    // 4 players, long names and words
    for (let k = 0; k < 2; k++) await page.click("[data-step=players][data-d='1']");
    for (let i = 0; i < 4; i++) await page.fill(`[data-name="${i}"]`, "Longname" + i + "xyz");
    await shot("7-home4"); ok(await fits(), `${tag}: 4-player home fits`);
    await page.click("[data-act=local]");
    for (const w of ["supercalifragilistic", "antidisestablishment", "a b c d e f g h i j k", "floccinaucinihilipil"]) await word(w);
    await page.waitForSelector(".stage .prev .grp"); await page.waitForTimeout(700);
    await shot("8-reveal4"); ok(await fits(), `${tag}: 4 long words fit, no scroll`);
    ok(await onScreen("[data-act=uncover]"), `${tag}: the next button is still on screen with 4 players`);
  } catch (e) { ok(false, `${tag}: ${String(e.message).split("\n")[0]}`); await shot("x-fail"); }
  ok(!errs.length, `${tag}: no page errors ${errs.slice(0, 2).join(" | ")}`);
  await b.close();
}
await run("393", "webkit", { ...pw.devices["iPhone 15"], viewport: { width: 393, height: 659 } });
await run("1280", "chromium", { viewport: { width: 1280, height: 800 } });
console.log(bad.length ? `\n${bad.length} FAILED` : "\nall ok"); process.exitCode = bad.length ? 1 : 0;
