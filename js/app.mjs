// Don't Say the Same Word: the page. Home (online room or one phone), the lobby, the table (both modes), settings.
// Built from the Same Word site's page. The rules live in words.mjs and game.mjs; the online room is the
// shared kit js/online.js, loaded only when someone opens Online or comes back to a room.
import { game, MIN_PLAYERS, MAX_PLAYERS, TIMER_STEPS, TIMER_DEFAULT, timerOf } from "./game.mjs";
import { wordKey, wordProblem, groupWords, cleanWord, MAX_LEN } from "./words.mjs";
import { shownRound, shownScore, sizeTag, beatsBest, shareText, revealStep } from "./table.mjs";
import { backButton, panels, askHTML } from "./back.mjs";

const FX = window.FX, Profile = window.Profile;
const ONLINE_URL = "./online.js?v=8cf0e991";   // node _online/tools/stamp.mjs
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (t) => String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const clamp = (v, lo, hi, d) => { v = Math.round(Number(v)); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const BUILD = (document.querySelector("script[data-version]") || { dataset: {} }).dataset.version || "0";
const plural = (n, w) => n + " " + w + (n === 1 ? "" : "s");
const WIN_AT = 10;   // the game log counts 10+ rounds survived as a win
const timerTxt = (t) => (t ? t + " s" : "Off");
// Timer stepper: Off, 5, 10, 15, 20, 30; turning it on from Off goes straight to 10 s.
function stepTimer(t, d) {
  const i = TIMER_STEPS.indexOf(timerOf(t));
  if (i === 0 && d > 0) return TIMER_DEFAULT;
  return TIMER_STEPS[Math.max(0, Math.min(TIMER_STEPS.length - 1, i + d))];
}

// ------------------------------------------------------------------ storage (always try/catch)
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
};
const SET_DEF = { players: 2, names: [], timer: 0, netName: "" };
const settings = Object.assign({}, SET_DEF, store.get("dontsay:settings", {}));
settings.players = clamp(settings.players, MIN_PLAYERS, MAX_PLAYERS, 2);
settings.timer = timerOf(settings.timer);
if (!Array.isArray(settings.names)) settings.names = [];
const saveSettings = () => store.set("dontsay:settings", settings);

// best rounds per group of names (both modes; higher is better)
const groupKey = (names) => names.map((n) => wordKey(n) || n.toLowerCase()).sort().join("|");
function bestFor(names) { const b = store.get("dontsay:best", {}); return b[groupKey(names)] == null ? null : b[groupKey(names)]; }
function saveBest(names, rounds) { const b = store.get("dontsay:best", {}), k = groupKey(names); if (b[k] == null || rounds > b[k]) { b[k] = rounds; store.set("dontsay:best", b); } }

// ------------------------------------------------------------------ state
// L = the one-phone game { s, gid }; NET = the online room (kit) and its last snapshot.
let L = null, tab = "play", home = "home", uncovered = -1, err = "", counting = 0, countTimer = null, shownKey = "", seen = 0;
const NET = { room: null, loading: null, snap: null, busy: false, joining: false, msg: "", finder: false };
const saveLocal = () => { if (L) store.set("dontsay:game", L); };
const netOn = () => !!(NET.snap && ["lobby", "joining", "playing", "finished"].includes(NET.snap.status));
const netPlaying = () => !!(NET.snap && (NET.snap.status === "playing" || NET.snap.status === "finished") && NET.snap.pub);

function view() {
  if (netPlaying()) {
    const s = NET.snap, p = s.pub;
    return { mode: "online", p, me: s.mySeat, myWord: (s.mine && s.mine.word) || null, code: s.code, key: "n:" + s.code };
  }
  if (L) return { mode: "local", p: game.publicView(L.s), me: -1, myWord: null, code: "", key: "l:" + L.gid };
  return null;
}
const namesOf = (p) => p.people.map((i) => p.names[i]);

// ------------------------------------------------------------------ one phone
function startLocal() {
  const n = settings.players, seats = [];
  for (let i = 0; i < n; i++) seats.push({ kind: "human", name: (settings.names[i] || "").trim().slice(0, 12) || "Player " + (i + 1) });
  L = { s: game.setup(n, { timer: settings.timer }, Math.random, seats), gid: Date.now().toString(36) };
  uncovered = -1; err = ""; saveLocal(); renderPlay();
}
function quitLocal() {
  if (Profile && L && !L.s.over) { try { Profile.abandon("g"); } catch (e) { /* ignore */ } }
  L = null; uncovered = -1; store.del("dontsay:game"); closeSheet(); setTab("play");
}

// ------------------------------------------------------------------ online (the shared kit)
function loadNet() {
  if (NET.room) return Promise.resolve(NET.room);
  if (!NET.loading) NET.loading = import(ONLINE_URL).then((m) => {
    const r = m.createOnline({ game, gameId: "dont-say-it", botDelayMs: 800 });
    r.on("change", onSnap);
    r.on("error", (m2) => toast(typeof m2 === "string" ? m2 : (m2 && m2.message) || "Online error"));
    NET.room = r; return r;
  }).catch((e) => { NET.loading = null; throw e; });
  return NET.loading;
}
// The kit's "Find players" button next to "Make a room" (one call; it re-adds itself after every redraw).
function wireFinder() {
  if (NET.finder) return;
  NET.finder = true;
  import(ONLINE_URL).then((m) => m.findPlayers({ online: () => loadNet(), code: "#netCode", join: "[data-act=netjoin]", create: "[data-act=netcreate]" }))
    .catch(() => { NET.finder = false; });
}
function onSnap(s) {
  const was = NET.snap; NET.snap = s;
  if (["none", "closed", "left"].includes(s.status)) {
    if (s.status === "closed" && Profile) { try { Profile.cancel("online"); } catch (e) { /* ignore */ } }
    if (was && was.status !== s.status && (was.status === "playing" || was.status === "lobby")) toast(s.status === "closed" ? "The room was closed." : "You left the room.");
    NET.snap = null; home = "home";
  }
  if (tab === "play") renderPlay(); else if (tab === "settings") renderSettings();
}
async function netGo(kind) {
  if (NET.busy) return;
  const name = (($("#netName") || {}).value || "").trim().slice(0, 12) || (Profile && Profile.name) || "Player";
  settings.netName = name; saveSettings();
  const code = (($("#netCode") || {}).value || "").replace(/[\s-]/g, "").toUpperCase();
  if (kind === "join" && !/^\d{2}$/.test(code) && code.length !== 5) { NET.msg = "Room codes are 2 numbers."; renderPlay(); return; }
  NET.busy = true; NET.joining = kind === "join"; NET.msg = ""; renderPlay();
  let r;
  try {
    const o = await loadNet();
    r = kind === "create"
      ? await o.createRoom({ name, seats: ["human"].concat(Array(MAX_PLAYERS - 1).fill("empty")), options: { timer: settings.timer, turnTimeoutSec: 0 } })
      : !NET.joining ? { ok: false, left: true } : await o.joinRoom(code, name);   // called off while the kit was loading
  } catch (e) { r = { ok: false, message: "Online play couldn't load. Check your internet and try again." }; }
  NET.busy = NET.joining = false;
  if (!r.ok && !r.left) NET.msg = r.message || "That didn't work. Try again.";   // left = went away before the host answered
  renderPlay();
}
async function netAct(a) {
  if (!NET.room) return;
  const r = await NET.room.act(a);
  if (!r.ok && r.message) toast(r.message);
}
const goHome = () => { if (NET.joining) netLeave(); else { home = "home"; renderPlay(); } };   // Back also calls off a join in progress
function netLeave() {
  if (NET.joining) NET.busy = NET.joining = false;   // the form can be used again at once
  if (Profile && netPlaying() && !NET.snap.pub.over) { try { Profile.abandon("online"); } catch (e) { /* ignore */ } }
  const r = NET.room; NET.snap = null; home = "home";
  if (r) r.leave();
  closeSheet(); setTab("play");
}

// ------------------------------------------------------------------ game log (profile kit)
const LOG = { scoreName: "Rounds", low: false, par: false, roundsName: "Rounds", note: "" };
const recorded = () => store.get("dontsay:rec", []);
const variantOf = (p) => `${p.people.length} players · timer ${p.timer ? p.timer + " s" : "off"}`;
function logSync(v) {
  if (!Profile) return;
  try {
    if (!v) { Profile.settle(false); return; }
    const p = v.p, key = v.key + ":" + p.gameNo;
    if (p.over) return;
    Profile.begin({ key, slot: v.mode === "online" ? "online" : "g", mode: v.mode === "online" ? "online" : "friends", players: p.people.length, seat: null, variant: variantOf(p), challenge: false });
  } catch (e) { /* stats never break the game */ }
}
function recordEnd(v) {
  const p = v.p, key = v.key + ":" + p.gameNo, rounds = p.score;
  saveBest(namesOf(p), rounds);
  const done = recorded(); if (done.includes(key)) return;
  store.set("dontsay:rec", done.concat([key]).slice(-40));
  if (!Profile) return;
  const slot = v.mode === "online" ? "online" : "g", mode = v.mode === "online" ? "online" : "friends";
  try {
    Profile.begin({ key, slot, mode, players: p.people.length, seat: null, variant: variantOf(p), challenge: false });
    Profile.recordResult({ mode, won: rounds >= WIN_AT, score: rounds,
      extra: { rounds, players: p.people.length, timer: p.timer },
      log: { slot, players: p.people.length, rounds, score: rounds, variant: variantOf(p) } });
  } catch (e) { /* ignore */ }
}

// ------------------------------------------------------------------ moves
function lockWord(auto) {
  const v = view(); if (!v || v.p.over) return;
  const inp = $("#word"), w = cleanWord(inp ? inp.value : "");
  const why = wordProblem(w);
  if (why) { if (auto) return timeOut(); err = why; renderGame(true); FX && FX.play("error"); return; }
  err = ""; clock.key = "";
  if (v.mode === "online") { netAct({ t: "word", w }); FX && FX.play("place"); return; }
  const seat = uncovered;
  if (seat < 0 || !game.toAct(L.s).includes(seat)) return;
  try { L.s = game.apply(L.s, seat, { t: "word", w }, Math.random); } catch (e) { err = e.message; renderGame(true); return; }
  uncovered = -1; FX && FX.play("place"); saveLocal(); renderGame();
}
function timeOut() {
  const v = view(); if (!v || v.p.over) return;
  clock.key = ""; err = "";
  if (v.mode === "online") { netAct({ t: "timeout" }); return; }
  const seat = uncovered;
  if (seat < 0 || !game.toAct(L.s).includes(seat)) return;
  L.s = game.apply(L.s, seat, { t: "timeout" }, Math.random);
  uncovered = -1; saveLocal(); renderGame();
}
function playAgain() {
  const v = view(); if (!v || !v.p.over) return;
  if (v.mode === "online") { netAct({ t: "again", g: v.p.gameNo }); return; }
  L.s = game.apply(L.s, L.s.people[0], { t: "again", g: L.s.gameNo }, Math.random);
  uncovered = -1; err = ""; saveLocal(); renderGame();
}

// ------------------------------------------------------------------ the shot clock (optional)
// One clock per turn: it starts when the word box first shows for that turn (one phone: when the player
// taps their cover; online: when the new category shows). Run out with a word typed = it's locked in;
// with nothing typed = "Time's up!" and the game ends.
const clock = { key: "", end: 0, sec: 0, t: null };
function clockFor(turnKey, sec) {
  if (!sec) { clock.key = ""; return; }
  if (clock.key !== turnKey) { clock.key = turnKey; clock.end = Date.now() + sec * 1000; clock.sec = sec; }
  if (!clock.t) clock.t = setInterval(tickClock, 100);
  tickClock();
}
function tickClock() {
  const bar = $("#clock");
  if (!clock.key || !bar) { clearInterval(clock.t); clock.t = null; return; }
  const left = Math.max(0, clock.end - Date.now());
  bar.style.setProperty("--f", (left / (clock.sec * 1000)).toFixed(3));
  const n = Math.ceil(left / 1000), lab = $("#clockN");
  if (lab && lab.textContent !== String(n)) { lab.textContent = n; if (n <= 3 && n > 0) FX && FX.play("tick"); }
  bar.classList.toggle("low", left <= 3000);
  if (left <= 0) { clearInterval(clock.t); clock.t = null; clock.key = ""; FX && FX.play("error"); lockWord(true); }
}

// ------------------------------------------------------------------ the 3-2-1 before a reveal
function checkReveal(v) {
  const sk = v.key + ":" + v.p.gameNo, n = v.p.trail.length;
  if (shownKey !== sk) {   // a new table (or a reload): show what's there, no count
    shownKey = sk; clearInterval(countTimer); counting = 0; seen = n;
    if (v.p.over) recordEnd(v);
    return;
  }
  const last = v.p.trail.at(-1);
  if (n > seen && !counting && last && last.late >= 0) { seen = n; afterReveal(); return; }   // a time-out: no count
  if (n > seen && !counting) {
    counting = 3; FX && FX.play("tick");
    countTimer = setInterval(() => {
      counting--;
      if (counting <= 0) { clearInterval(countTimer); counting = 0; seen = (view() || { p: { trail: [] } }).p.trail.length; afterReveal(); }
      else FX && FX.play("tick");
      renderGame();
    }, 650);
  } else if (n < seen) seen = n;
}
// After the 3-2-1 the cards turn over one at a time (a flip sound each); the verdict comes after the last.
const R = { key: "", t0: 0, step: 0, cards: 0, doneT: 0, newBest: "", timer: null };
const revKey = (v) => v.key + ":" + v.p.gameNo + ":" + v.p.trail.length;
const revealEnd = () => R.t0 + R.step * Math.max(0, R.cards - 1) + 450;
const revealing = (v) => R.key === revKey(v) && Date.now() < revealEnd();
const calm = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
function afterReveal() {
  const v = view(); if (!v) return;
  const p = v.p, last = p.trail.at(-1); if (!last) return;
  const cards = groupWords(last.c, last.words).length + last.words.filter((w) => w === "").length + (last.late >= 0 ? 1 : 0);
  const prev = p.over ? bestFor(namesOf(p)) : null;   // the best before this game is saved
  clearTimeout(R.timer);
  Object.assign(R, { key: revKey(v), t0: Date.now(), step: calm() || last.late >= 0 ? 0 : revealStep(cards), cards, doneT: 0 });
  if (last.late < 0) for (let k = 0; k < cards; k++) setTimeout(() => FX && FX.play("cardFlip"), k * R.step);
  R.timer = setTimeout(() => {
    R.doneT = Date.now();
    if (p.over) {
      R.newBest = beatsBest(prev, p.score) ? R.key : "";
      recordEnd(v);
      if (p.end === "all") { FX && FX.play("ding"); setTimeout(() => FX && FX.celebrate({ kind: "win" }), 150); }
      else {
        FX && FX.play("error");
        if (R.newBest) setTimeout(() => FX && FX.celebrate({ kind: "big" }), 500);
      }
    } else FX && FX.play("ding");
    renderGame();
    const st = $(".stage.lost"); if (st && FX && FX.shake) FX.shake(st);
  }, Math.max(0, revealEnd() - Date.now()));
}
async function shareGame() {
  const v = view(), text = v ? shareText(v.p, location.origin + location.pathname) : "";
  if (!text) return;
  try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
  try { await navigator.clipboard.writeText(text); toast("Copied. Paste it to your friends."); } catch (e) { toast("Sharing doesn't work in this browser."); }
}

// ------------------------------------------------------------------ home
const hero = `<div class="hero"><a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><h1>Don't Say the Same Word</h1></div>`;
function renderHome() {
  const n = settings.players, t = settings.timer;
  const names = `<div class="names">${Array.from({ length: n }, (_, i) => `<input class="txt" data-name="${i}" maxlength="12" placeholder="Player ${i + 1}" value="${esc(settings.names[i] || "")}" aria-label="Name of player ${i + 1}">`).join("")}</div>`;
  const best = bestFor(Array.from({ length: n }, (_, i) => (settings.names[i] || "").trim().slice(0, 12) || "Player " + (i + 1)));
  $("#v-play").innerHTML = `<div class="setup">
    ${hero}
    <p class="tag">Same category. Say different words.</p>
    <button class="btn big warm" data-act="online">Online: your own phones<span class="sub">apart or in the same room</span></button>
    <div class="lbl-row"><span class="label">Together: one phone</span><button class="q" data-act="rules" aria-label="How to play">?</button></div>
    <div class="set-grid">
      <div class="stepper"><span>Players</span><div class="row"><button class="btn small" data-step="players" data-d="-1" aria-label="Fewer players" ${n <= MIN_PLAYERS ? "disabled" : ""}>−</button><b class="num">${n}</b><button class="btn small" data-step="players" data-d="1" aria-label="More players" ${n >= MAX_PLAYERS ? "disabled" : ""}>+</button></div></div>
      <div class="stepper"><span>Timer</span><div class="row"><button class="btn small" data-step="timer" data-d="-1" aria-label="Less time" ${!t ? "disabled" : ""}>−</button><b class="num tmr">${timerTxt(t)}</b><button class="btn small" data-step="timer" data-d="1" aria-label="More time" ${t >= TIMER_STEPS.at(-1) ? "disabled" : ""}>+</button></div></div>
    </div>
    <div class="muted small" style="text-align:center">${t ? `${t} seconds to pick each word` : "No timer: take your time"}${best != null ? ` · Best: ${plural(best, "round")}` : ""}</div>
    ${names}
    <button class="btn big primary" data-act="local">Start<span class="sub">pass the phone around</span></button>
    <div class="links"><button class="btn small ghost" data-act="rules">How to play</button><button class="btn small ghost pf-open" data-act="stats">${Profile ? Profile.avatarSVG(Profile.avatar, 22) : ""}My stats</button></div>
  </div>`;
}
function renderOnlineHome() {
  const s = NET.snap, nm = settings.netName || (Profile && Profile.name) || "";
  let body;
  if (s && s.status === "joining") {
    body = `<p class="muted" style="text-align:center">${s.askingHost ? "Waiting for the host to let you in…" : "Joining " + esc(s.code) + "…"}</p>
      <button class="btn" data-act="netleave">Cancel</button>`;
  } else if (s && s.status === "lobby") {
    const ppl = s.seats.map((q, i) => ({ q, i })).filter((x) => x.q.kind === "human"), n = ppl.length, t = timerOf((s.options || {}).timer);
    const best = n >= 2 ? bestFor(ppl.map((x) => x.q.name)) : null;
    body = `<div class="label" style="text-align:center">Room code</div><div class="net-code" id="netCodeShow">${esc(s.code)}</div>
      <p class="muted small" style="text-align:center">Friends open this page, tap Online and type the code.</p>
      <div class="lbl-row"><span class="label">In the room · ${n} of ${MAX_PLAYERS}</span></div>
      <div class="net-people">${ppl.map((x) => `<span class="pchip${x.i === s.mySeat ? " me" : ""}"><i style="background:var(--good)"></i><span>${esc(x.q.name)}${x.q.isHost ? " · host" : ""}</span></span>`).join("")}</div>
      <div class="stepper"><span>Timer <b class="tmr" style="font-size:15px">${timerTxt(t)}</b></span>${s.isHost ? `<div class="row"><button class="btn small" data-act="nettimer" data-d="-1" aria-label="Less time" ${!t ? "disabled" : ""}>−</button><button class="btn small" data-act="nettimer" data-d="1" aria-label="More time" ${t >= TIMER_STEPS.at(-1) ? "disabled" : ""}>+</button></div>` : ""}</div>
      ${best != null ? `<div class="muted small" style="text-align:center">Best for this group: ${plural(best, "round")}</div>` : ""}
      ${s.isHost ? `<button class="btn big warm" data-act="netstart" ${n >= 2 ? "" : "disabled"}>Start<span class="sub">${n >= 2 ? plural(n, "player") : "waiting for 1 more"}</span></button>` : `<p class="muted" style="text-align:center">Waiting for the host to start.</p>`}
      <button class="btn small ghost" data-act="netleave">Leave</button>`;
  } else {
    wireFinder();
    body = `<p class="muted small" style="text-align:center">Everyone plays on their own phone, 2 to 4 players.</p>
      <input type="text" class="txt" id="netName" maxlength="12" placeholder="Your name" autocomplete="nickname" value="${esc(nm)}">
      <button class="btn big warm" data-act="netcreate" ${NET.busy ? "disabled" : ""}>Make a room</button>
      <div class="row"><input type="text" class="txt grow" id="netCode" maxlength="5" placeholder="Room code" inputmode="numeric" autocomplete="off" spellcheck="false" style="letter-spacing:.12em">
      <button class="btn primary" data-act="netjoin" ${NET.busy ? "disabled" : ""}>Join</button></div>
      ${NET.busy ? `<p class="muted small" style="text-align:center">Connecting…</p>` : ""}
      ${NET.msg ? `<p class="bad small" style="text-align:center">${esc(NET.msg)}</p>` : ""}
      <button class="btn small ghost" data-act="home">Back</button>`;
  }
  $("#v-play").innerHTML = `<div class="setup">${hero}${body}</div>`;
}

// ------------------------------------------------------------------ the table
// One round's words: clashing answers red ("Same word!"), the rest green when everyone was different.
// anim = the card-by-card reveal in progress ({ el: ms since it began, step }): cards turn one at a time and
// stay neutral until the verdict; null = show them still, coloured.
function groupsHTML(t, names, anim) {
  const gs = groupWords(t.c, t.words), bad = t.clash.length > 0 || t.late >= 0;
  const out = t.words.map((w, i) => (w === "" ? i : -1)).filter((i) => i >= 0);
  const d = (k) => (anim ? ` style="animation-delay:${k * anim.step - anim.el}ms"` : "");
  const tone = (g) => (anim ? "" : g.seats.length > 1 ? " clash" : bad ? "" : " ok");
  return gs.map((g, k) => `<div class="grp${tone(g)}"${d(k)}><span class="w">${esc(g.forms.join(" / "))}</span><span class="who">${g.seats.map((i) => esc(names[i])).join(", ")}</span></div>`).join("")
    + out.map((i, k) => `<div class="grp out"${d(gs.length + k)}><span class="w">sat out</span><span class="who">${esc(names[i])}</span></div>`).join("")
    + (t.late >= 0 ? `<div class="grp clash late"><span class="w">no word</span><span class="who">${esc(names[t.late])}</span></div>` : "");
}
function trailHTML(p, upto) {
  const rows = p.trail.slice(0, upto).map((t, r) => {
    const gs = groupWords(t.c, t.words), bad = t.clash.length || t.late >= 0;
    return `<div class="tr${bad ? " lost" : ""}"><span class="n">R${r + 1}</span><span class="cat">${esc(t.name)}</span><span class="ws">${gs.map((g) => `<span class="${g.seats.length > 1 ? "x" : ""}">${esc(g.forms.join(" / "))}${g.seats.length > 1 ? " ×" + g.seats.length : ""}</span>`).join("")}${t.late >= 0 ? `<span class="x">time's up</span>` : ""}</span></div>`;
  }).reverse().join("");
  return rows || `<div class="empty">The rounds will show here.</div>`;
}
function renderGame(keepInput) {
  const v = view(); if (!v) return renderPlay();
  const p = v.p, names = p.names, nP = p.people.length;
  checkReveal(v); logSync(v);
  const rev = !counting && revealing(v), hold = counting || rev;   // hold = the newest round isn't fully shown yet
  const upto = counting ? p.trail.length - 1 : p.trail.length, last = upto > 0 ? p.trail[upto - 1] : null;
  const over = p.over && !hold;
  const bestN = Math.max(...[bestFor(namesOf(p)), p.best].filter((x) => x != null));
  const bestTxt = Number.isFinite(bestN) && !(hold && p.over) ? `Best: ${plural(bestN, "round")}` : "";
  const popIn = R.key === revKey(v) && Date.now() - R.doneT < 900 ? " pop-in" : "";
  const catName = counting ? (p.trail.at(-1) || {}).name : p.cat && p.cat.name;
  const size = !hold && !over && p.cat ? sizeTag(p.cat.id) : null;
  // ---- the stage
  let stage;
  if (counting) stage = `<div class="cat-lbl">${esc(catName || "")}</div><div class="count" data-c="${counting}">${counting}</div><div class="hint">Don't say the same word…</div>`;
  else if (rev) stage = `<div class="cat-lbl">${esc(last.name)}</div><div class="groups flip">${groupsHTML(last, names, { el: Date.now() - R.t0, step: R.step })}</div><div class="hint">&nbsp;</div>`;
  else if (over) {
    const head = p.end === "time" ? "Time's up!" : p.end === "all" ? "Every category done!" : "Same word!";
    stage = `<div class="cat-lbl">${esc(last ? last.name : "")}</div><div class="groups">${last ? groupsHTML(last, names) : ""}</div>
      <div class="result ${p.end === "all" ? "win" : "lose"}${popIn}">${head}</div>
      <div class="lasted">You lasted <b>${plural(p.score, "round")}</b>${R.newBest === revKey(v) ? ` <span class="newbest${popIn}">New best!</span>` : bestTxt ? ` · ${bestTxt}` : ""}</div>
      ${p.trail.length ? `<button class="btn small" data-act="share">Share</button>` : ""}`;
  } else {
    stage = (last ? `<div class="prev"><span class="ok-tag${popIn}">Different!</span><div class="groups small">${groupsHTML(last, names)}</div></div>` : "")
      + `<div class="cat-lbl">Round ${p.round} category</div><div class="cat" id="catName">${esc(catName || "")}</div>`
      + (size ? `<div class="size lv${size.level}">${size.text}</div>` : "")
      + (last ? "" : `<div class="hint">Everyone types a word in secret. Say a different word from the others to survive.</div>`);
  }
  // ---- who is in
  const lockedSeats = p.people.filter((_, k) => p.locked[k]);
  const who = over ? "" : p.people.map((i, k) => `<span class="pchip${p.locked[k] ? " in" : ""}${i === v.me ? " me" : ""}"><i></i><span>${esc(names[i])}</span></span>`).join("");
  // ---- typing
  let say, phase, turnKey = "";
  const input = (label) => `<div class="say-box">${p.timer ? `<div class="clock" id="clock"><span class="track"><i></i></span><b id="clockN">${p.timer}</b></div>` : ""}<div class="say"><input class="txt grow" id="word" type="text" maxlength="${MAX_LEN}" placeholder="${label}" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" aria-label="Your word"><button class="btn big warm" data-act="lock">Lock in</button></div></div>`;
  if (over) {
    phase = p.end === "all" ? "You did it!" : "Game over";
    say = `<div class="cover"><button class="btn big warm" data-act="again">Play again<span class="sub">same players</span></button><button class="btn big" data-act="${v.mode === "online" ? "netleave" : "quit"}">Done</button></div>`;
  } else if (hold) {
    phase = "Revealing…"; say = `<div class="say"><div class="wait">…</div></div>`;
  } else if (v.mode === "online") {
    const mineLocked = v.myWord != null || (v.me >= 0 && lockedSeats.includes(v.me));
    const waitFor = p.people.filter((i, k) => !p.locked[k] && i !== v.me).map((i) => names[i]);
    if (v.me < 0 || !p.people.includes(v.me)) { phase = "Watching"; say = `<div class="say"><div class="wait">Watching this room</div></div>`; }
    else if (mineLocked) { phase = "Locked in"; say = `<div class="say"><div class="wait"><span>You said <b>${esc(v.myWord || "…")}</b>${waitFor.length ? ` · waiting for ${esc(waitFor.join(", "))}` : ""}</span></div></div>`; }
    else { phase = "Your word"; say = input("A word for this category"); turnKey = v.key + ":" + p.gameNo + ":" + p.round; }
  } else {
    const next = p.people.filter((_, k) => !p.locked[k]);
    if (uncovered >= 0 && next.includes(uncovered)) { phase = names[uncovered] + "'s word"; say = input(esc(names[uncovered]) + ": your word"); turnKey = v.key + ":" + p.gameNo + ":" + p.round + ":" + uncovered; }
    else { uncovered = -1; const nx = next[0]; phase = `${lockedSeats.length} of ${nP} in`; say = `<div class="cover"><button class="btn big primary" data-act="uncover" data-seat="${nx}">Pass to ${esc(names[nx])}<span class="sub">tap when only ${esc(names[nx])} can see${p.timer ? ` · ${p.timer} s clock` : ""}</span></button></div>`; }
  }
  // keep what someone is typing across a redraw
  const old = $("#word"), keep = old ? { v: old.value, f: document.activeElement === old } : null;
  $("#v-play").innerHTML = `<div class="game">
    <div class="topbar"><a class="hub" href="../" aria-label="All games"><img src="icon.svg" alt=""></a><span class="rnd">Round<b>${shownRound(p, hold)}</b></span><span class="phase">${esc(phase)}</span>${v.code ? `<span class="code-tag">${esc(v.code)}</span>` : ""}<span class="need" title="Rounds survived">Score ${shownScore(p, hold)}</span><button class="q" data-act="rules" aria-label="How to play">?</button></div>
    <div class="stage${over && p.end !== "all" ? " lost" : ""}" aria-live="polite">${stage}</div>
    <div class="who-row">${who}</div>
    ${say}
    <div class="say-err" role="alert">${esc(err)}</div>
    <div class="trail-wrap"><div class="row"><span class="label grow">Rounds</span>${bestTxt && !over ? `<span class="muted small">${bestTxt}</span>` : ""}</div><div class="trail">${trailHTML(p, hold ? p.trail.length - 1 : upto)}</div></div>
  </div>`;
  const inp = $("#word");
  if (inp && keep && (keepInput || keep.v)) { inp.value = keep.v; if (keep.f) inp.focus(); }
  else if (inp && v.mode === "local") inp.focus();
  if (turnKey) clockFor(turnKey, p.timer); else clock.key = "";
}
function renderPlay() {
  if (netPlaying() || L) { if (netPlaying()) home = "home"; return renderGame(); }
  clock.key = "";
  logSync(null);
  if (home === "online" || netOn()) renderOnlineHome(); else renderHome();
}

// ------------------------------------------------------------------ settings
function renderSettings() {
  const inGame = netPlaying() || netOn() || L;
  $("#v-settings").innerHTML = `<div class="page settings">
    <span class="label">Sound and motion</span><div id="fxset"></div>
    <span class="label">More</span>
    <div class="row wrap"><button class="btn small" data-act="rules">How to play</button><button class="btn small pf-open" data-act="stats">${Profile ? Profile.avatarSVG(Profile.avatar, 22) : ""}My stats</button><a class="btn small" href="../">All games</a></div>
    ${netOn() ? `<button class="btn danger" data-act="netleave">Leave the room</button>` : inGame ? `<button class="btn danger" data-act="quit">Quit this game</button>` : ""}
    <span class="muted small">Build ${esc(BUILD)}</span>
  </div>`;
  if (FX && FX.renderSettings) FX.renderSettings($("#fxset"));
}

// ------------------------------------------------------------------ sheets, pop-ups, toast
function openSheet(html) {
  closeSheet();
  const b = document.createElement("div"); b.className = "sheet-back"; b.innerHTML = `<div class="bsheet" role="dialog" aria-modal="true">${html}</div>`;
  b.addEventListener("click", (e) => { if (e.target === b) closeSheet(); });
  document.body.appendChild(b);
}
function closeSheet() { const b = $(".sheet-back"); if (b) b.remove(); }
let toastT = null;
function toast(msg) { let t = $(".toast"); if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); } t.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => t.remove(), 3200); }

function openRules() {
  openSheet(`<div class="row"><h3 class="grow">How to play</h3><button class="btn small" data-act="close">Close</button></div>
    <p>Each round shows one category, like <b>Seasons</b> or <b>Card suits</b>. Everyone types one word from it in secret. When all are in, the words show at the same time.</p>
    <p>All different? You survive and get the next category. <b>Any two the same and you all lose.</b> Last as many rounds as you can.</p>
    <h4>Rules</h4><ul><li>The lists start wide and get tighter as you go.</li><li>Capitals, spaces, punctuation, accents and plurals don't matter, and some answers count as the same: 4 and four, fall and autumn.</li><li>A word that isn't in the category still counts, it just has to be different.</li><li>Timer on: no word in time ends the game. Whatever you've typed when it runs out is locked in.</li></ul>
    <h4>Two ways to play</h4><p><b>Online: your own phones.</b> One player makes a room, friends join with Find players or its code. Words are typed and shown on every phone, so it works apart too. <b>Together: one phone.</b> Pass it round; each player types while the others look away.</p>`);
}

// ------------------------------------------------------------------ tabs + events
function setTab(t) {
  tab = t;
  document.querySelectorAll("#tabs [data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === t));
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === "v-" + t));
  if (t === "play") renderPlay(); else { clock.key = ""; renderSettings(); }
}
document.addEventListener("click", (e) => {
  const tb = e.target.closest("#tabs [data-tab]"); if (tb) { setTab(tb.dataset.tab); return; }
  const st = e.target.closest("[data-step]");
  if (st) {
    const d = +st.dataset.d;
    if (st.dataset.step === "players") settings.players = clamp(settings.players + d, MIN_PLAYERS, MAX_PLAYERS, 2);
    else settings.timer = stepTimer(settings.timer, d);
    saveSettings(); renderHome(); return;
  }
  const b = e.target.closest("[data-act]"); if (!b || b.disabled) return;
  const a = b.dataset.act;
  if (a === "rules") openRules();
  else if (a === "close") closeSheet();
  else if (a === "stats") Profile && Profile.openPanel();
  else if (a === "online") { home = "online"; NET.msg = ""; renderPlay(); }
  else if (a === "home") goHome();
  else if (a === "local") startLocal();
  else if (a === "netcreate") netGo("create");
  else if (a === "netjoin") netGo("join");
  else if (a === "netleave") netLeave();
  else if (a === "netstart") { NET.room.start().then((r) => { if (!r.ok) toast(r.message); }); }
  else if (a === "nettimer") {
    const s = NET.snap;
    NET.room.setOptions(Object.assign({}, s.options, { timer: stepTimer((s.options || {}).timer, +b.dataset.d) })).then((r) => { if (!r.ok) toast(r.message); });
  }
  else if (a === "uncover") { uncovered = +b.dataset.seat; err = ""; renderGame(); }
  else if (a === "lock") lockWord();
  else if (a === "again") playAgain();
  else if (a === "share") shareGame();
  else if (a === "quit") quitLocal();
});
document.addEventListener("input", (e) => {
  const n = e.target.closest("[data-name]"); if (n) { settings.names[+n.dataset.name] = n.value.slice(0, 12); saveSettings(); return; }
  if (e.target.id === "word" && err) { err = ""; const el = $(".say-err"); if (el) el.textContent = ""; }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeSheet();
  if (e.key === "Enter" && e.target.id === "word") { e.preventDefault(); lockWord(); }
  if (e.key === "Enter" && e.target.id === "netCode") { e.preventDefault(); netGo("join"); }
});

// ------------------------------------------------------------------ the phone's Back button
function askLeave() {
  if (NET.joining) netLeave();                       // Back while joining: call it off
  else if (netOn()) openSheet(askHTML("Leave the room?", "Leave", "netleave"));
  else if (L.s.over) quitLocal();
  else openSheet(askHTML("Quit this game?", "Quit", "quit"));
}
function wireBack() {
  backButton([
    ...panels({ Profile, closeSheet, tab: () => tab, setTab }),
    [() => L || netOn(), askLeave],
    [() => !L && !netOn() && home !== "home", goHome],
  ]);
}

// ------------------------------------------------------------------ boot
function boot() {
  if (FX) FX.init({ game: "dont-say-it", accent: "#f0b354" });
  if (Profile) {
    Profile.init({
      game: "dont-say-it", log: LOG, elo: false, draws: false,
      modes: { friends: { name: "One phone" }, online: { name: "Online" } },
      achievements: [
        { id: "five", title: "Different minds", desc: "Last 5 rounds", test: (c) => !!c.last && c.last.extra.rounds >= 5 },
        { id: "ten", title: "Worlds apart", desc: "Last 10 rounds", test: (c) => !!c.last && c.last.extra.rounds >= 10 },
        { id: "clock", title: "Beat the clock", desc: "Last 5 rounds with the timer on", test: (c) => !!c.last && c.last.extra.timer > 0 && c.last.extra.rounds >= 5 },
      ],
    });
  }
  const saved = store.get("dontsay:game", null);
  if (saved && saved.s && saved.s.v === 1 && Array.isArray(saved.s.people) && Array.isArray(saved.s.order)) L = saved; else store.del("dontsay:game");
  if (Profile) { try { Profile.settle(!!L, "g"); } catch (e) { /* ignore */ } }
  setTab("play"); wireBack();
  // back into the room after a reload (loads the kit only if this browser was in one)
  try { if (localStorage.getItem("online.dont-say-it")) loadNet().then((o) => o.resume()).catch(() => {}); } catch (e) { /* no storage */ }
  if (window.PWA) PWA.safeToReload = () => !netOn() && !counting && Date.now() > revealEnd() + 1000 && !$(".sheet-back") && (!L || L.s.over) && !(document.activeElement && document.activeElement.closest && document.activeElement.closest("input"));
  window.DontSay = { get L() { return L; }, get snap() { return NET.snap; }, get counting() { return counting; }, settings, clock };
}
boot();
