// The page: menu, lobby (with the camper customizer), the drop map, the 3D
// hunt, the radio map, and results. Solo games run the Room right here; LAN
// and online games talk to a world (see session.ts).

import { cheese, esc } from "@rustybuns/util";
import { getJson, readJson } from "@rustybuns/util/http";
import { UPDATE_TEXT, pv, updateNotice } from "@rustybuns/util/protocol";
import { LanReply, MatchReply, PROTOCOL, ParksReply, STORE_URL } from "../api.ts";
import { allAsks, askBlocked, askText, parseAsk, radioGrid, RADIO, type Ask, type Clue } from "../clues.ts";
import { BODIES, HATS, HUNT, PANTS, SHIRTS, SKINS, circleAt, closed, disguiseFor, dropOk, outside, parseLook, randomLook, type BotLevel, type Look, type Mode, type Msg, type View } from "../hunt/game.ts";
import { wrapAngle as wrap } from "@rustybuns/util/angle";
import { seenFrom, step, type Body } from "../hunt/sim.ts";
import { PARKS, ZONES, loadZoneData, zoneById, zoneLoaded, zonesFor, type Zone } from "../zones/zone.ts";
import { REGIONS } from "@rustybuns/terrain";
import { describe } from "../weather.ts";
import { CALLS, SOUND_PIECES, Score, place, setMix, sounds } from "./audio.ts";
import { REQUESTABLE, type Votes } from "../edge/requests.ts";
import { mountControls } from "@rustybuns/game-controls";
import { PARK_THEME, installKit } from "./kit.ts";
import { type Tod, awardHtml, blazeSvg, chipPatchSvg, paintPoster, permitHead, permitLine, stampHtml, todAt } from "./poster.ts";
import { bind, KEY } from "./bindings.ts";
import { Controls } from "./controls.ts";
import { Preview } from "./preview.ts";
import { fromSearch, roleOf, Scenario, toSearch } from "../scenario.ts";
import { joinParty, makeParty, partyCode, partyLink } from "./lobby.ts";
import { signInToJoin } from "@rustybuns/util/lobby";
import { achieve, achievements, canSignIn, finishSignIn, fresh, login, reportButton, signIn, signInHere, signOut, type Login, type Returned } from "./eqosys.ts";
import { LocalSession, NetSession, playerId, tabPlayerId, type Session } from "./session.ts";
import { World3D } from "./world3d.ts";
import { ZoneMap } from "./zonemap.ts";
import "@fontsource/lacquer/latin-400.css";
import "@fontsource/gloria-hallelujah/latin-400.css";
import { addCommands, howToPlay, wordsOf } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";
import { tutorial } from "@rustybuns/util/tutorial";
// The ranger station's sign is drawn on a canvas: have the lettering ready for it.
void document.fonts?.load("46px Lacquer");
installKit();

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const store = {
  get(k: string) { try { return localStorage.getItem(`phs.${k}`) ?? ""; } catch { return ""; } },
  set(k: string, v: string) { try { localStorage.setItem(`phs.${k}`, v); } catch {} },
};

// ---- state --------------------------------------------------------------------

let session: Session | null = null;
let view: View | null = null;
let hosting: { pass: string; addresses: string[]; port: number } | null = null;
/** The online room this page is in, if any. */
let room: string | null = null;
/** Quick play: when this room starts by itself (the World starts it, see world.ts). */
let quick: { at: number } | null = null;
let info: { app?: string; version?: string } | null = null;
let look = ((): Look => { try { return parseLook(JSON.parse(store.get("look"))) ?? randomLook(); } catch { return randomLook(); } })();

// The first time, the first round you camp in is the tutorial: drop in, look round, walk, crouch in a bush, lie low.
// Play sets you camping for it (`solo`); a jump link or an agent's start never runs it. Each flag is set by the frame
// loop once you have done the thing, and stays set, so doing two at once moves the card on past both.
const learnt = { dropped: false, turned: 0, walked: 0, hid: false, hunted: false };
/** Whether this session may run the tutorial: not one a ?role= link or `parkHideSeek.start` jumped into. */
let coachable = false;
const coach = tutorial({
  prefix: "phs",
  account: { achieve, achievements },
  steps: [
    { title: "Pick where to drop", say: "Click the map: somewhere bushy, well away from the ranger station.", done: () => learnt.dropped },
    { title: "Look around", say: "Click the park, then move the mouse. On a phone, drag the right side.", done: () => learnt.turned > 1.5 },
    { title: "Walk", keys: ["W", "A", "S", "D"], say: "Shift runs, but rangers hear it. On a phone, the left stick.", done: () => learnt.walked > 5 },
    { title: "Crouch in a bush", keys: ["C"], say: "Walk into one and crouch. Hold C to lie flat.", done: () => learnt.hid },
    { title: "Lie low", say: "The rangers are out. Stay still until the clock runs out: moving rustles the bush.", done: () => learnt.hunted },
  ],
});

/** Your own body, moved locally every frame so it never lags. */
let body: (Body & { key: string; pitch: number; speed: number }) | null = null;
let light = true;
let camMode: "first" | "third" = store.get("cam") === "first" ? "first" : "third";
let mapOpen = false;
let radioFor: string | null = null;
let spectate = 0;
let lastSend = 0;
let lastFrame = performance.now();
let hover: [number, number] | null = null;
const heard = new Set<number>();
/** Positions we've sent lately, to tell the host lagging behind us from the host correcting us. */
let sent: [number, number][] = [];
let checkedView: View | null = null;
let flash: { text: string; until: number } | null = null;
/** Were you caught as of the last frame (for the music's hit). */
let wasCaught = false;
/** How close the nearest ranger came last frame, for the stinger. */
let lastThreat = 0;

const world = new World3D($<HTMLCanvasElement>("view"));
world.onContextLost = () => {
  const note = document.createElement("div");
  note.setAttribute("role", "alert");
  note.style.cssText = "position:fixed;inset:auto 16px 16px 16px;padding:12px 16px;background:#1b1b1b;color:#fff;border-radius:8px;z-index:50;text-align:center";
  note.textContent = "The graphics card gave out. Reload to play again, with ?quality=low if it keeps happening.";
  document.body.append(note);
};
const zmap = new ZoneMap($<HTMLCanvasElement>("zonemap"));
const preview = new Preview($<HTMLCanvasElement>("preview"));
const controls = new Controls($<HTMLCanvasElement>("view"));
// The cog, top right in the menu and in play: look speeds, invert Y and the key list. Opening it lets go of the mouse.
mountControls({
  key: KEY, bindings: bind, parent: $("controls-host"),
  skin: "house", theme: PARK_THEME,
  keys: [["Mouse", "Look (click the view first)"], ["Esc", "Let go of the mouse"]],
  show: ["touchAxes", "audio", "view"], sounds: SOUND_PIECES,
  onChange: (s) => {
    controls.look = s; setMix(s); world.viewSettings = { zoom: s.zoom, tilt: s.tilt };
    $<HTMLCanvasElement>("view").style.filter = s.brightness === 1 ? "" : `brightness(${s.brightness})`;
  },
  onToggle: (open) => { if (open) controls.release(); },
});
// The menus are a park poster for the hour on the player's clock: day, dusk, or night with the rangers' torches out.
// Painted after the cog mounts, so the Controls card gets its strip too.
paintPoster(todAt(new Date().getHours()));
// The front card is today's permit: the same typed line as a round's citation, numbered for the day.
$("front-permit").innerHTML = permitLine(new Date().toDateString(), `Good in all ${PARKS.length} parks`);
const serverNow = () => Date.now() + (session?.offset ?? 0);
const send = (m: Msg) => session?.send(m);
const nameOf = (v: View, id: string) => v.players.find((p) => p.id === id)?.name ?? "someone";
const note = (text: string, ms = 2500) => { flash = { text, until: Date.now() + ms }; };
/** The zone whose ground the page is fetching for the round under way, so it's announced once. */
let fetching = "";
const score = new Score();
score.muted = store.get("music") === "off";

// ---- menu -----------------------------------------------------------------------

const nameInput = $<HTMLInputElement>("name");
// First visit: a trail name, so nobody has to type before they play.
const TRAIL_NAMES = ["Scout", "Switchback", "Trail Mix", "Pinecone", "Firefly", "Kindling", "S'more", "Bear Bait", "Wanderer", "Lookout"];
const typedName = () => store.get("name") || TRAIL_NAMES[Math.floor(Math.random() * TRAIL_NAMES.length)];
nameInput.value = typedName();
$<HTMLInputElement>("addr").value = store.get("addr");
const myName = () => (nameInput.value.trim() || "Camper").slice(0, 24);
const menuError = (s: string) => { $("menu-error").textContent = s; };

// ---- eqosys: signed in, the name is the account's and the Worker learns who you are from its token ----

let me: Login | null = login();
/** The typed name is remembered for next time, unless the eqosys name is standing in for it. */
const keepName = () => { if (!me) store.set("name", myName()); };
function showLogin() {
  nameInput.disabled = !!me;
  nameInput.value = me ? me.name : typedName();
  $("who").hidden = !me;
  $("who-name").textContent = me?.name ?? "";
  $("signin").hidden = !!me || !canSignIn() || info?.app === "park-hide-seek";
}
/** Sign in through eqosys in a small window beside the game, then carry on with `then` (the page never reloads). */
const signInBeside = (then = "") => { keepName(); void signInHere(then).then(carryOn); };
$("signin").onclick = () => signInBeside(inParty ? `party:${inParty}` : "");
$("signout").onclick = () => { signOut(); me = null; showLogin(); };
/**
 * Who this tab is, for /api/match, /api/parks and /ws: the eqosys token when signed in, else `uid`. A token
 * about to run out means a trip through eqosys first (one click there when still signed in), carrying on
 * with `then` when they're back; null says the trip has started.
 */
function identity(then: string, uid: string): Record<string, string> | null {
  if (!me) return { uid, name: myName() };
  if (fresh(me)) return { token: me.token };
  void signIn(then);
  return null;
}

// The ? popover (index.html) carries the rules, which read the hunt's own numbers; the lobby's ? reuses the menu's icon.
const HELP = document.querySelector("button.info")?.innerHTML ?? "?";
$("about-rules").textContent = `One ranger a round (two once there are five players); everyone else camps. Campers score a point per second hidden, plus ${HUNT.survivalBonus} for camping out. Rangers score ${HUNT.catchPoints} per catch.`;
$("about-bigfoot").innerHTML = `<strong>Bigfoot</strong> is hiding where the search area closes in. Whoever reaches him first ends the round and scores ${HUNT.bigfootPoints}. If a camper finds him, every camper still out has camped out. If a ranger does, they haven't. Listen for his howl.`;

/** The party this page was opened for or made (`?party=CODE`), and the way out of it. */
let inParty: string | null = partyCode(location.search);
let leaveParty: (() => void) | null = null;

(async () => {
  info = await fetch("/__rb/info").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const desktop = info?.app === "park-hide-seek";
  for (const el of document.querySelectorAll<HTMLElement>("[data-desktop]")) el.hidden = !desktop;
  for (const el of document.querySelectorAll<HTMLElement>("[data-online]")) el.hidden = desktop;
  if (!desktop) $("play").title = "Jump into a game with whoever's on. AI fills the empty spots.";
  // Back from eqosys: keep the login, then carry on with what they were doing.
  const back = await finishSignIn();
  if (!desktop && canSignIn()) reportButton();
  if (carryOn(back)) return;
  // A party link signed out: "Sign in to join Ada's party", eqosys beside the game, then the lobby.
  const code = inParty;
  if (!desktop && code) { if (me) openParty(code); else signInToJoin({ box: $("party"), code, game: "Park Hide & Seek", account: { canSignIn, signInHere }, joined: () => { me = login(); showLogin(); openParty(code); } }); }
})();

/** Back from eqosys (the whole page, or its window beside the game): keep the login, then carry on with what they were doing. */
function carryOn(back: Returned | null): boolean {
  if (back?.error) menuError(back.error);
  if (back?.login) me = back.login;
  showLogin();
  if (!back?.login) return false;
  if (back.then === "play") $("play").click();
  else if (back.then === "party") $("online").click();
  else if (back.then.startsWith("party:")) openParty(back.then.slice(6));
  else if (back.then.startsWith("room:")) goOnline(back.then.slice(5));
  else return false;
  return true;
}

// ---- request a park ---------------------------------------------------------------

$<HTMLSelectElement>("park-pick").innerHTML = REQUESTABLE.map((p) => `<option value="${p.code}">${esc(p.name)}</option>`).join("");
const voted = new Set(store.get("voted").split(",").filter(Boolean));
function showVotes(votes: Votes) {
  const top = Object.entries(votes).sort((a, b) => b[1] - a[1]).slice(0, 5);
  $("park-votes").innerHTML = top.length
    ? top.map(([code, n]) => `<li><span>${esc(REQUESTABLE.find((p) => p.code === code)?.name ?? code)}</span><b>${n}</b></li>`).join("")
    : `<li class="note">No requests yet. Be the first.</li>`;
}
$("show-parks").onclick = async () => {
  const f = $("park-request");
  f.hidden = !f.hidden;
  if (f.hidden) return;
  showVotes((await getJson(`/api/parks?${new URLSearchParams(pv(PROTOCOL))}`, ParksReply))?.votes ?? {});
};
$<HTMLFormElement>("park-request").onsubmit = async (e) => {
  e.preventDefault();
  const code = $<HTMLSelectElement>("park-pick").value;
  const name = REQUESTABLE.find((p) => p.code === code)?.name ?? code;
  const who = identity("", playerId());
  if (!who) return;
  const res = await fetch(`/api/parks?${new URLSearchParams({ code, ...who, ...pv(PROTOCOL) })}`, { method: "POST" }).catch(() => null);
  if (!res?.ok) { $("park-said").textContent = res?.status === 426 ? UPDATE_TEXT : res?.status === 429 ? "That's a lot of requests. Try again in a minute." : res?.status === 401 ? "Your sign-in ran out. Sign in again." : "Couldn't send that. Try again later."; return; }
  voted.add(code);
  store.set("voted", [...voted].join(","));
  $("park-said").textContent = `Thanks! ${name} is on the list.`;
  showVotes((await readJson(res, ParksReply))?.votes ?? {});
};

/** Against AI, here in the page. Quick play skips the lobby: a random zone, the live weather, three AI players. */
function solo(go: boolean, sc?: Scenario) {
  keepName(); sounds.unlock(); menuError("");
  // The first Play camps, so the round is the tutorial's.
  const s = new LocalSession(myName(), look, sc ? { role: roleOf(sc), bots: sc.bots, level: sc.level, zone: sc.zone, tod: sc.tod } : coach.learned() ? {} : { role: "camper" });
  start(s, !sc);
  if (go) s.send({ t: "start" });
}

// Play: online, the room filling up right now (the Matchmaker, src/edge/match.ts).
// On the desktop, or when there's no matchmaker to ask, straight into a game against AI.
$("play").onclick = async () => {
  if (info?.app === "park-hide-seek") { solo(true); return; }
  const who = identity("play", tabPlayerId());
  if (!who) return;
  const btn = $<HTMLButtonElement>("play");
  btn.disabled = true;
  try {
    const res = await fetch(`/api/match?${new URLSearchParams({ ...who, ...pv(PROTOCOL) })}`).catch(() => null);
    if (res?.status === 426) { menuError(updateNotice(STORE_URL)); return; }
    const m = res && (await readJson(res, MatchReply));
    if (m) {
      goOnline(m.room);
      quick = { at: Date.now() + m.startsIn };
    } else solo(true);
  } catch { solo(true); } finally { btn.disabled = false; }
};
$("custom").onclick = () => solo(false);

// Jump to a round: ?role=hider|seeker (&bots=&level=) starts a solo room right away, and the same setter is
// there for an agent as window.parkHideSeek and the phs_start WebMCP tool.
const jump = (o: unknown) => {
  const sc = Scenario(o ?? {});
  if (session) void leave();
  solo(true, sc);
  return toSearch(sc);
};
const linked = fromSearch(location.search);
if (linked) queueMicrotask(() => jump(linked));
Reflect.set(window, "parkHideSeek", { start: jump, state: () => view && { phase: view.phase, role: view.round?.you?.role ?? null, players: view.players.length, zone: view.zone,
    you: body && { x: body.x, y: body.y, yaw: body.yaw, crouch: body.crouch }, tutorial: coach.state() },
  /** Turn the view by `rad` (clockwise), as dragging the mouse or a finger does. */
  turn: (rad: number) => { controls.yaw += rad; },
  /** Drop in at (x, y), in metres from the zone's middle, as clicking the drop map does. */
  drop: (x: number, y: number) => send({ t: "drop", x, y }),
  /** A solo round only: end this phase now (drop → hide → hunt → results), to reach a later one without waiting. */
  skip: () => { if (session instanceof LocalSession) session.hunt.endsAt = Date.now(); },
  /** Hand the world to a film (trailer/stage.ts): the page stops drawing it, for good. */
  film: () => { filming = true; return world; },
  /** A film's shot from a player's own eyes: the round's real HUD for this view and body, or null to put it away. */
  filmHud: (v: View | null, you: typeof body = null) => { $("hud").hidden = !v; body = you; if (v) hud(v, zoneById(v.zone), v.now); },
  /** Forget the tutorial was done in this browser, so the next Play runs it again. */
  forgetTutorial: coach.forget,
  poster: (t: Tod) => paintPoster(t) });
// The "?" panel's words, the Play button and the coach card's steps (their "On a phone" lines are the touch controls).
const howTo = () => {
  const at = (sel: string) => wordsOf(document.querySelector(`#about ${sel}`)), play = document.getElementById("play"), steps = coach.steps();
  const phone = steps.flatMap((s) => { const m = s.say?.match(/On a phone, ([^.]*)\./); return m ? [`${s.title}: ${m[1]}.`] : []; });
  return { goal: [at(".lede"), at("#about-rules"), at("#about-bigfoot")].filter(Boolean).join("\n"), desktop: at("dl.keys"), phone: phone.join(" "),
    first: `Press ${play?.textContent?.trim()}: ${play?.title ?? ""} Then ${steps[0]?.title.toLowerCase()}: ${steps[0]?.say ?? ""}`, steps };
};
addCommands([howToPlay("phs", howTo), { name: "phs_start", title: "Start a solo round", group: "Play", ask: "hider or seeker", description: "Start a solo room as the hider or the seeker against bots. Returns the link that lands in the same state.",
  inputSchema: { type: "object", properties: { role: { type: "string", enum: ["hider", "seeker"] }, bots: { type: "integer" }, level: { type: "string", enum: ["easy", "normal", "hard"] } } }, execute: (a) => ({ link: jump(a) }) }]);
mountPalette();

const WORDS = ["marmot", "canyon", "sequoia", "geyser", "ranger", "bison", "summit", "meadow", "falls", "juniper", "osprey", "granite", "mesa", "elk", "pika", "aspen"];
const passphrase = () => { const r = crypto.getRandomValues(new Uint32Array(2)); return `${WORDS[r[0] % WORDS.length]}-${WORDS[r[1] % WORDS.length]}`; };

$("host").onclick = async () => {
  keepName(); sounds.unlock(); menuError("");
  try {
    const pass = passphrase();
    const res = await fetch("/__rb/host", { method: "POST", body: JSON.stringify({ listen: { hostname: "0.0.0.0" }, join: pass }) });
    if (!res.ok) throw new Error(`host said ${res.status}`);
    const lan = await getJson("/api/lan", LanReply);
    if (!lan) throw new Error("the host didn't say its address");
    hosting = { pass, addresses: lan.addresses, port: lan.port };
    const s = new NetSession("host", "/ws");
    start(s);
    s.send({ t: "name", name: myName() });
    s.send({ t: "look", look });
  } catch (err) { menuError(`Couldn't open a LAN game: ${(err as Error).message}`); }
};

$("show-join").onclick = () => { $("join").hidden = !$("join").hidden; $<HTMLInputElement>("addr").focus(); };
$<HTMLFormElement>("join").onsubmit = (e) => {
  e.preventDefault();
  keepName(); sounds.unlock(); menuError("");
  const addr = $<HTMLInputElement>("addr").value.trim().replace(/^\w+:\/\//, "").replace(/\/.*$/, "");
  if (!/^[\w.-]+:\d+$/.test(addr)) { menuError("Use the host's address and port, like 192.168.1.20:41234."); return; }
  store.set("addr", addr);
  const s = new NetSession("guest", `http://${addr}/ws`, { join: $<HTMLInputElement>("pass").value.trim(), uid: playerId(), name: myName(), v: info?.version });
  start(s);
  s.send({ t: "look", look });
};

// ---- online rooms ---------------------------------------------------------------

function goOnline(code: string, friends = false) {
  const who = identity(`room:${code}`, tabPlayerId());
  if (!who) return;
  keepName(); sounds.unlock(); menuError("");
  room = code;
  quick = null;
  // A party's room keeps its link, so a friend who arrives late is handed the same room.
  history.replaceState(null, "", friends ? partyLink(code) : location.pathname);
  const s = new NetSession("online", "/ws", { room: code, ...who, ...pv(PROTOCOL) });
  start(s);
  s.send({ t: "look", look });
}

// Play with friends: a Qollab party (src/ui/lobby.ts). The lobby, ready flags and the start are its; the hunt's own settings come after.
function openParty(code: string) {
  leaveParty?.();
  inParty = code;
  history.replaceState(null, "", partyLink(code));
  leaveParty = joinParty(code, $("party"), (r) => { leaveParty = null; goOnline(r, true); }, note);
}
$("online").onclick = async () => {
  if (!me) { if (canSignIn()) signInBeside("party"); else menuError("Playing with friends needs an eqosys account."); return; }
  const code = await makeParty();
  if (code) openParty(code); else menuError("Couldn't start a party just now. Sign in again, or try in a minute.");
};

function start(s: Session, tutorial = true) {
  session = s;
  coachable = tutorial;
  view = null;
  body = null;
  s.onView = (v) => {
    const prev = view;
    view = v;
    if (prev?.round?.id !== v.round?.id) { radioFor = null; spectate = 0; mapOpen = false; }
    // Flashlight on after dark, again when the live weather turns out to be night.
    if (v.round && (prev?.round?.id !== v.round.id || prev.round.sky.tod !== v.round.sky.tod)) light = v.round.sky.tod !== "day";
    if (prev?.phase !== v.phase) onPhase(v);
    $("menu").hidden = true;
    renderPanels();
  };
  s.onStatus = (st) => { if (st.state === "closed" && st.error) { void leave(); menuError(st.error); } };
}

async function leave() {
  session?.close();
  session = null; view = null; body = null;
  controls.release();
  leaveParty?.(); leaveParty = null; inParty = null;
  if (room) { room = null; history.replaceState(null, "", location.pathname); }
  quick = null;
  if (hosting) {
    hosting = null;
    await fetch("/__rb/host", { method: "POST", body: JSON.stringify({ join: null, listen: { hostname: "127.0.0.1" } }) }).catch(() => {});
  }
  for (const id of ["lobby", "hud", "mapview", "results"]) $(id).hidden = true;
  $("menu").hidden = false;
}

function onPhase(v: View) {
  const you = v.round?.you;
  if (coachable && you?.role === "camper" && (v.phase === "drop" || v.phase === "hide")) coach.start();
  if (v.phase === "drop") note(you?.role === "ranger" ? "You're a ranger this round. Campers are picking where to drop." : "Pick where to drop in: click the map.", 4000);
  // A ranger's count is the cabin card's alone.
  if (v.phase === "hide") { controls.clearPresses(); if (you?.role === "camper") note(v.mode === "props" ? "Find somewhere to hide! E next to a bush, boulder or log turns you into one." : "Find somewhere to hide! C to crouch in a bush.", 3500); }
  if (v.phase === "hunt") note(you?.role === "ranger" ? "Go find them! Q to call out, M for the radio." : "Here come the rangers. Stay still, stay quiet.", 3500);
  if (v.phase !== "hide" && v.phase !== "hunt") controls.release();
  // Once a quick match is under way it's an ordinary room, with settings back in the lobby.
  if (v.phase !== "lobby") quick = null;
}

// ---- lobby ------------------------------------------------------------------------

let lastLobby = "";
function renderLobby(v: View) {
  if (quick) { renderQuickLobby(v); return; }
  const host = v.hostId === v.me;
  const dis = host ? "" : "disabled";
  // The park picked, if any: "random" roams every park.
  const park = v.zonePick === "random" ? undefined : PARKS.find((p) => p.code === zonesFor(v.zonePick)[0]?.park);
  // Every national park, grouped by region; a park's zones show once it's picked.
  const parkBtn = (p: (typeof PARKS)[number]) => `<button data-zone="random:${p.code}" aria-pressed="${park === p}" ${dis}>${chipPatchSvg(p.name)}${esc(p.name)}</button>`;
  const parks = `<div class="row-btns"><button data-zone="random" aria-pressed="${!park}" ${dis} title="A random drop zone in a random park every round.">Any park<small>All ${PARKS.length}</small></button></div>`
    + REGIONS.map((r, i) => `<h3 class="trail">${blazeSvg(i)}<span>${r}</span><small>${PARKS.filter((p) => p.region === r).length} parks</small></h3><div class="row-btns">${PARKS.filter((p) => p.region === r).map(parkBtn).join("")}</div>`).join("");
  const zones = park ? [`<button data-zone="random:${park.code}" aria-pressed="${v.zonePick === `random:${park.code}`}" ${dis} title="A new ${esc(park.name)} attraction every round">Random</button>`,
    ...zonesFor(`random:${park.code}`).map((z) => `<button data-zone="${z.id}" aria-pressed="${v.zonePick === z.id}" ${dis} title="${esc(z.blurb)}">${esc(z.name)}</button>`)].join("") : "";
  const modes: [Mode, string, string][] = [["classic", "Hide and seek", "Crouch in the bushes"], ["props", "Prop hunt", "Campers turn into bushes, boulders and logs"]];
  const html = `
    <section><h2>Game <button class="info" popovertarget="about" title="How to play" aria-label="How to play">${HELP}</button></h2><div class="row-btns">${modes.map(([m, label, sub]) => `<button data-mode="${m}" aria-pressed="${v.mode === m}" ${dis} title="${sub}">${label}</button>`).join("")}</div></section>
    <section><h2>${park ? `${esc(park.name)} National Park` : "National park"}</h2>${parks}${park ? `<div class="zones">${zones}</div>` : ""}</section>
    <section><h2>Weather</h2><div class="row-btns"><button data-live="1" aria-pressed="${v.live}" ${dis} title="The park right now: real weather and time of day. Rain hides footsteps, fog cuts how far anyone sees, wind makes rustles hard to place. If the weather can't be reached, it's ${v.tod}.">Live</button>${(["day", "dusk", "night"] as const).map((t) => `<button data-tod="${t}" aria-pressed="${!v.live && v.tod === t}" ${dis}>${t === "day" ? "Day" : t === "dusk" ? "Dusk" : "Night"}</button>`).join("")}</div></section>
    ${host ? `<section><h2>Rounds</h2><div class="row-btns"><button data-laps="1" aria-pressed="${v.laps === 1}" title="Everyone's a ranger once">Once</button><button data-laps="2" aria-pressed="${v.laps === 2}" title="Everyone's a ranger twice">Twice</button></div></section>
    <section><h2>Add AI</h2><div class="row-btns"><button data-bot="easy">Easy</button><button data-bot="normal">Normal</button><button data-bot="hard">Hard</button></div></section>` : ""}
    ${room && inParty === room ? `<section><h2>Friends join with</h2><div class="lan">Party code: <code>${room}</code><br>Or send them this link: <code>${esc(partyLink(room))}</code> <button data-action="copy">Copy link</button></div></section>` : ""}
    ${hosting ? `<section><h2>Friends join with</h2><div class="lan">Address: ${hosting.addresses.length ? hosting.addresses.map((a) => `<code>${a}:${hosting!.port}</code>`).join(" or ") : "<em>no network found</em>"}<br>Passphrase: <code>${esc(hosting.pass)}</code></div></section>` : ""}
    <section><h2>Players</h2><ul class="players">${v.players.map((p) => `<li><span class="who">${esc(p.name)}${p.id === v.me ? " (you)" : ""}</span>${p.bot ? `<span class="badge">${p.bot} AI</span>` : ""}${p.id === v.hostId ? `<span class="badge">host</span>` : ""}${host && p.id !== v.me ? `<button data-kick="${esc(p.id)}" title="Remove">✕</button>` : ""}<span class="pts">${p.score}</span></li>`).join("")}</ul></section>
    <section class="row-btns">${host ? `<button class="primary" data-action="start" ${v.players.filter((p) => p.online).length < 2 ? "disabled" : ""}>Start the hunt</button>` : `<em>Waiting for ${esc(nameOf(v, v.hostId ?? ""))} to start…</em>`}<button data-action="leave">${session?.kind === "host" ? "Stop hosting" : "Leave"}</button></section>`;
  if (html !== lastLobby) { lastLobby = html; $("lobby-main").innerHTML = html; }
}

/** Quick play: no settings, just who's here and the countdown. */
function renderQuickLobby(v: View) {
  const left = Math.max(0, Math.ceil((quick!.at - Date.now()) / 1000));
  const people = v.players.filter((p) => !p.bot);
  const html = `
    <section><h2>Quick play</h2><p class="countdown" title="Anyone who presses Play now joins you. AI fills the empty spots. Random zone, the park's live weather.">${left ? `Starting in ${left} s` : "Starting…"}</p></section>
    <section><h2>Here so far</h2><ul class="players">${people.map((p) => `<li><span class="who">${esc(p.name)}${p.id === v.me ? " (you)" : ""}</span></li>`).join("")}</ul></section>
    <section class="row-btns"><button data-action="leave">Leave</button></section>`;
  if (html !== lastLobby) { lastLobby = html; $("lobby-main").innerHTML = html; }
}

let lastLook = "";
function renderLook() {
  const sw = (key: "shirt" | "pants" | "skin", colors: string[]) => `<div class="look-row">${key === "shirt" ? "Jacket" : key === "pants" ? "Pants" : "Skin"}</div><div class="swatches">${colors.map((c, i) => `<button data-look="${key}" data-i="${i}" aria-pressed="${look[key] === i}" style="background:${c}" title="${c}"></button>`).join("")}</div>`;
  const html = `${sw("shirt", SHIRTS)}${sw("pants", PANTS)}${sw("skin", SKINS)}
    <div class="look-row">Hat</div><div class="row-btns" style="margin:4px 0 10px">${HATS.map((h) => `<button data-look="hat" data-v="${h}" aria-pressed="${look.hat === h}">${h === "none" ? "None" : h[0].toUpperCase() + h.slice(1)}</button>`).join("")}</div>
    <div class="look-row">Build</div><div class="row-btns" style="margin:4px 0 10px">${BODIES.map((b, i) => `<button data-look="body" data-i="${i}" aria-pressed="${look.body === i}">${b[0]!.toUpperCase() + b.slice(1)}</button>`).join("")}</div>
    <div class="row-btns"><button data-look="pack" aria-pressed="${look.pack}">Backpack</button><button data-look="random">Surprise me</button></div>`;
  if (html !== lastLook) { lastLook = html; $("look").innerHTML = html; }
}

$("look").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (!b) return;
  const k = b.dataset.look;
  if (k === "shirt" || k === "pants" || k === "skin" || k === "body") look = { ...look, [k]: Number(b.dataset.i) };
  else if (k === "hat") look = { ...look, hat: b.dataset.v as Look["hat"] };
  else if (k === "pack") look = { ...look, pack: !look.pack };
  else if (k === "random") look = randomLook();
  store.set("look", JSON.stringify(look));
  send({ t: "look", look });
  renderLook();
});

document.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>("#lobby-main button, #results button, #radio button");
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.zone) send({ t: "settings", zone: d.zone });
  else if (d.mode) send({ t: "settings", mode: d.mode as Mode });
  else if (d.live) send({ t: "settings", live: true });
  else if (d.tod) send({ t: "settings", tod: d.tod as View["tod"], live: false });
  else if (d.laps) send({ t: "settings", laps: Number(d.laps) });
  else if (d.bot) send({ t: "bot", level: d.bot as BotLevel });
  else if (d.kick) send({ t: "kick", id: d.kick });
  else if (d.ask) { const ask = parseAsk(JSON.parse(d.ask)); if (ask) send({ t: "ask", ask }); }
  else if (d.radio) radioFor = d.radio;
  else if (d.action === "start") send({ t: "start" });
  else if (d.action === "lobby") send({ t: "lobby" });
  else if (d.action === "leave") void leave();
  else if (d.action === "copy" && room) void navigator.clipboard?.writeText(partyLink(room)).then(() => note("Link copied"), () => {});
  else if (d.action === "close-map") mapOpen = false;
});

// ---- panels that follow the phase --------------------------------------------------

function renderPanels() {
  const v = view;
  if (!v) return;
  $("lobby").hidden = v.phase !== "lobby";
  $("hud").hidden = v.phase === "lobby" || v.phase === "over" || v.phase === "drop";
  $("mapview").hidden = !(v.phase === "drop" || (mapOpen && (v.phase === "hide" || v.phase === "hunt")));
  $("results").hidden = !(v.phase === "results" || v.phase === "over");
  if (v.phase === "lobby") { renderLobby(v); renderLook(); }
  if (v.phase === "hide" || v.phase === "hunt") { void achieve("played"); void achieve("alpha"); }
  if (v.phase === "results" || v.phase === "over") renderResults(v);
}

let lastResults = "";
function renderResults(v: View) {
  const r = v.round;
  let html = "";
  if (v.phase === "results" && r?.results) {
    const z = zoneById(v.zone);
    const mine = r.results.find((x) => x.id === v.me);
    if (mine) {
      if (mine.role !== "ranger" && mine.caughtAt === null) void achieve("camped-out");
      if (mine.role === "ranger" && mine.points - (mine.bigfoot ? HUNT.bigfootPoints : 0) >= HUNT.catchPoints) void achieve("first-catch");
      if (mine.bigfoot) void achieve("bigfoot");
    }
    const rows = [...r.results].sort((a, b) => b.points - a.points).map((x) => {
      const catches = (x.points - (x.bigfoot ? HUNT.bigfootPoints : 0)) / HUNT.catchPoints;
      const what = (x.bigfoot ? "found Bigfoot! · " : "") + (x.role === "ranger" ? `ranger · ${catches} caught` : x.caughtAt === null ? "camped out!" : `caught after ${Math.round((x.caughtAt - r.huntStartedAt) / 1000)} s`);
      const total = v.players.find((p) => p.id === x.id)?.score ?? x.points;
      return `<tr><td>${esc(nameOf(v, x.id))}${x.id === v.me ? " (you)" : ""}</td><td>${what}</td><td>+${x.points}</td><td class="total">${total}</td></tr>`;
    }).join("");
    // Who took the round, in one line: Bigfoot decides it, else whether any camper lasted.
    const campers = r.results.filter((x) => x.role !== "ranger"), free = campers.filter((x) => x.caughtAt === null).length;
    const finder = r.results.find((x) => x.bigfoot);
    const verdict = finder ? `${finder.role === "ranger" ? "Rangers" : "Campers"} win: ${esc(nameOf(v, finder.id))} found Bigfoot`
      : free > 0 ? `Campers win: ${free} of ${campers.length} camped out` : "Rangers win: every camper caught";
    const secs = Math.max(0, Math.ceil((v.endsAt - serverNow()) / 1000));
    const next = r.n + 1 < r.total ? `Round ${r.n + 2} of ${r.total} in ${secs} s` : `Final standings in ${secs} s`;
    // The card is a ranger's citation: a permit number for the zone and round, and your outcome stamped across its foot.
    const stamp = !mine ? "Round closed" : mine.bigfoot ? "Found Bigfoot" : mine.role === "ranger" ? "On patrol" : mine.caughtAt === null ? "Camped out" : "Caught";
    html = `${awardHtml(z.data.name, stamp)}${permitHead(`${v.zone}:${r.n}`)}<h3>Round ${r.n + 1}: ${esc(z.data.name)}</h3><p class="verdict">${verdict}</p><table><tr class="head"><th></th><th></th><th>Round</th><th>Match</th></tr>${rows}</table><p class="note">${next}</p>${stampHtml(stamp)}`;
  } else if (v.phase === "over") {
    const rank = [...v.players].sort((a, b) => b.score - a.score);
    html = `${awardHtml(zoneById(v.zone).data.name, "Park closed")}${permitHead(`${v.zone}:final`)}<h3>${esc(rank[0]?.name ?? "")} wins!</h3><table>${rank.map((p, i) => `<tr><td>${i + 1}. ${esc(p.name)}${p.id === v.me ? " (you)" : ""}</td><td></td><td>${p.score}</td></tr>`).join("")}</table>
      <div class="row-btns" style="margin-top:12px">${v.hostId === v.me ? `<button class="primary" data-action="start">Play again</button><button data-action="lobby">Back to the lobby</button>` : "<em>Waiting for the host…</em>"}<button data-action="leave">Leave</button></div>${stampHtml("Park closed")}`;
  }
  if (html !== lastResults) { lastResults = html; $("results-body").innerHTML = html; }
}

// ---- the map and the radio ---------------------------------------------------------

zmap.onClick = (x, y) => {
  const v = view, you = v?.round?.you;
  if (!v || v.phase !== "drop" || you?.role !== "camper") return;
  if (!dropOk(zoneById(v.zone), x, y)) { note("Not there: inside the zone, on walkable ground, away from the ranger station."); return; }
  send({ t: "drop", x, y });
};
$("zonemap").addEventListener("mousemove", (e) => {
  const c = e.currentTarget as HTMLCanvasElement, r = c.getBoundingClientRect();
  const s = (Math.min(c.clientWidth, c.clientHeight) * 0.46) / zoneById(view?.zone ?? ZONES[0].id).R;
  hover = [(e.clientX - r.left - c.clientWidth / 2) / s, -(e.clientY - r.top - c.clientHeight / 2) / s];
});
$("zonemap").addEventListener("mouseleave", () => { hover = null; });

function askLabel(a: Ask): string {
  switch (a.kind) {
    case "radar": return `Within ${Math.round(a.r * 1000)} m?`;
    case "compass": return a.axis === "ns" ? "North / south?" : "East / west?";
    case "thermo": return "Hotter or colder?";
    case "match": return a.cat === "peak" ? "Same nearest peak?" : "Same nearest signpost?";
    default: return askText(a);
  }
}

let lastRadio = "";
function renderRadio(v: View, z: Zone, now: number) {
  const r = v.round!, you = r.you;
  let html = "";
  if (v.phase === "drop") {
    html = you?.role === "camper"
      ? `<h2>${esc(z.data.name)}</h2><p>${esc(z.data.blurb)}.</p><p><b>${you.drop ? "Dropping at the flag. Click again to move it." : "Click the map to choose where you drop in."}</b> If you don't, you're dropped somewhere at random.</p><p class="note">Bushes are the green dots: crouch in one and you're very hard to see. The rangers start at the cabin.</p>`
      : `<h2>${esc(z.data.name)}</h2><p>You're a <b>park ranger</b> this round. Campers are choosing where to drop; you start at the ranger station once they've had time to hide.</p>`;
  } else if (you?.role === "ranger" && r.radio && v.phase === "hunt") {
    const g = radioGrid(z), s = r.radio;
    const groups: [string, Ask["kind"]][] = [["Radar", "radar"], ["Compass", "compass"], ["Thermometer", "thermo"], ["Matching", "match"]];
    const asks = allAsks(g);
    const qs = groups.map(([label, kind]) => {
      const btns = asks.filter((a) => a.kind === kind).map((a) => {
        const why = askBlocked(g, s, a, now);
        if (why?.startsWith("too few")) return "";
        return `<button data-ask='${esc(JSON.stringify(a))}' ${why ? `disabled title="${esc(why)}"` : `title="${esc(askText(a))}"`}>${askLabel(a)}</button>`;
      }).join("");
      return btns ? `<div class="qgroup"><div class="label">${label}<em>${RADIO.limits[kind] - s.used[kind]} left</em></div><div class="btns">${btns}</div></div>` : "";
    }).join("");
    const campers = [...new Set(r.asks.flatMap((l) => l.answers.map((a) => a.id)))];
    if (!radioFor || !campers.includes(radioFor)) radioFor = campers[0] ?? null;
    const tabs = campers.length > 1 ? `<h2 style="margin-top:12px">Shading for</h2><div class="row-btns">${campers.map((id) => `<button data-radio="${esc(id)}" aria-pressed="${id === radioFor}">${esc(nameOf(v, id))}</button>`).join("")}</div>` : "";
    const cool = now < s.cooldownUntil ? `Radio busy: ${Math.ceil((s.cooldownUntil - now) / 1000)} s` : "Every camper's radio answers truthfully, for where they are right now.";
    html = `<h2>Radio</h2><div>${qs}</div><div class="why">${cool}</div>${tabs}${askLog(v)}<p class="note">Shaded: where the radio says they can't be (when you asked; they may have moved since). Orange: the search area. It closes in on Bigfoot, purple rings are his howls.</p><button data-action="close-map">Back to the park (M)</button>`;
  } else {
    html = `<h2>${esc(z.data.name)}</h2><p class="note">Orange: the search area, closing in on wherever Bigfoot is hiding. Get inside before it reaches you, or the rangers will see you from anywhere. Purple rings are his howls.</p>${askLog(v)}<button data-action="close-map">Back to the park (M)</button>`;
  }
  if (html !== lastRadio) { lastRadio = html; $("radio").innerHTML = html; }
}

function askLog(v: View): string {
  const r = v.round!;
  if (!r.asks.length) return "";
  return `<h2 style="margin-top:12px">Radio log</h2><ul class="asks">${[...r.asks].reverse().map((l) => `<li><div class="q">${esc(nameOf(v, l.by))}: ${esc(askText(l.ask))}</div>${l.answers.map((a) => `<div class="a"><span>${esc(nameOf(v, a.id))}:</span> ${esc(a.text)}</div>`).join("")}</li>`).join("")}</ul>`;
}

function radioClues(v: View): { clues: Clue[] | null; key: string } {
  const r = v.round;
  if (!r || r.you?.role !== "ranger" || !radioFor) return { clues: null, key: "" };
  const clues = r.asks.flatMap((l) => l.answers.filter((a) => a.id === radioFor).map((a) => a.clue));
  return { clues, key: `${r.id}:${radioFor}:${clues.length}` };
}

// ---- the frame loop ------------------------------------------------------------------

function loop() {
  requestAnimationFrame(loop);
  frame();
}

/** The narrator over the backdrop sweep: a new line every 15 s, shown only while the camera is sweeping. */
const narrator = $("narrator");
function narrate(on: boolean, t: number) {
  narrator.hidden = !on;
  const line = cheese("hide", Math.floor(t / 15000)), p = narrator.querySelector("p")!;
  if (on && p.textContent !== line) p.textContent = line;
}

/** Set once a film has the world (`parkHideSeek.film()`): the page stops drawing, and the film draws each frame. */
let filming = false;

function frame() {
  if (filming) return;
  const t = performance.now();
  const dt = Math.min(0.1, (t - lastFrame) / 1000);
  lastFrame = t;
  world.resize();
  const v = view;
  score.update(mood(v, serverNow()));
  if (!v) {
    controls.active = false;
    // Behind the menu: the valley under Yosemite Falls, at dusk.
    world.setZone(ZONES[2].id); world.setTime("dusk"); world.orbit(t);
    narrate(true, t);
    return;
  }
  const now = serverNow();
  if (v.phase !== "lobby" && v.phase !== "over" && !zoneLoaded(v.zone)) {
    // The round landed on ground the page hasn't got yet (a park outside the bundled seven): a few seconds of the drop.
    if (fetching !== v.zone) { fetching = v.zone; note(`Fetching the ground round ${ZONES.find((z) => z.id === v.zone)?.name ?? v.zone}…`, 4000); }
    void loadZoneData(v.zone);
    return;
  }
  renderPanels();
  narrate(false, t);
  controls.active = v.phase !== "lobby" && v.phase !== "over";
  if (v.phase === "lobby" || v.phase === "over") {
    // The backdrop roams the pick's zones; ground that isn't here yet is fetched, and shows next time round.
    const pool = zonesFor(v.zonePick);
    const next = pool[Math.floor(t / 15000) % pool.length];
    if (zoneLoaded(next.id)) world.setZone(next.id); else void loadZoneData(next.id);
    world.setTime(v.tod);
    world.orbit(t);
    narrate(true, t);
    if (v.phase === "lobby") preview.render(look, t);
    return;
  }
  world.setZone(v.zone);
  world.setSky(v.round!.sky);
  const z = zoneById(v.zone);
  const r = v.round!;
  const you = r.you;

  if (controls.take("KeyM") && (v.phase === "hide" || v.phase === "hunt")) { mapOpen = !mapOpen; if (mapOpen) controls.release(); }
  if (controls.take("KeyV")) { camMode = camMode === "first" ? "third" : "first"; store.set("cam", camMode); }
  if (controls.take("Tab")) spectate++;
  // Taken every frame, so a press while counting in the cabin doesn't fire once the hunt starts.
  const lightKey = controls.take("KeyF"), callKey = controls.take("KeyQ"), propKey = controls.take("KeyE");
  if (controls.take("KeyN")) { score.setMuted(!score.muted); store.set("music", score.muted ? "off" : "on"); note(score.muted ? "Music off" : "Music on", 1200); }
  if (you?.caughtAt != null && !wasCaught) score.boom();
  wasCaught = you?.caughtAt != null;

  // Your body: move it here, tell the host where it went.
  const ranger = you?.role === "ranger";
  if (you?.role === "camper") {
    if (you.drop || v.phase !== "drop") learnt.dropped = true;
    if (v.phase === "hunt" || v.phase === "results") learnt.hunted = true;
  }
  const playing = !!you && you.caughtAt === null && (v.phase === "hunt" || (v.phase === "hide" && !ranger));
  // A phone's buttons: only the ones you can use, and none over the drop map, the radio map or the results card.
  controls.padFor = !playing || mapOpen ? "none" : ranger ? "ranger" : v.mode === "props" ? "props" : "camper";
  if (playing) {
    const key = `${r.id}:${ranger && v.phase === "hunt" ? "out" : "in"}`;
    // The host echoes where it last accepted us. If that's nowhere we've been
    // lately, it moved us (a new round, out of a tree, a speed check): follow it.
    let corrected = false;
    if (checkedView !== v) {
      checkedView = v;
      corrected = !!body && sent.length > 0 && Math.min(...sent.map(([x, y]) => Math.hypot(x - you!.x, y - you!.y))) > 2;
    }
    if (!body || body.key !== key || corrected) {
      body = { x: you!.x, y: you!.y, yaw: you!.yaw, stamina: you!.stamina, crouch: false, run: false, key, pitch: 0, speed: 0 };
      if (!corrected) { controls.yaw = you!.yaw; controls.pitch = 0; controls.crouchToggle = false; }
      sent = [];
    }
    const inp = mapOpen ? { fwd: 0, right: 0, run: false, crouch: body.crouch, prone: false, climb: false } : controls.move();
    // Up a tree you hold on: the host won't move you, so don't walk off in the meantime.
    if (you!.climbAt != null) { inp.fwd = 0; inp.right = 0; }
    // A prop shuffles: crouch speed, never a run.
    if (you!.disguise) { inp.crouch = true; inp.run = false; }
    if (propKey && v.mode === "props" && !ranger) {
      if (you!.disguise || disguiseFor(z, body.x, body.y)) send({ t: "disguise" });
      else note("Get next to a bush, boulder or log first.", 1800);
    }
    if (!ranger) learnt.turned += Math.abs(controls.yaw - body.yaw);
    body.yaw = controls.yaw; body.pitch = controls.pitch;
    const ox = body.x, oy = body.y;
    step(z, body, you!.role, inp, dt);
    body.speed = Math.hypot(body.x - ox, body.y - oy) / Math.max(dt, 1e-3);
    if (!ranger) {
      learnt.walked += Math.hypot(body.x - ox, body.y - oy);
      if ((body.crouch && z.bushAt(body.x, body.y)) || you!.disguise) learnt.hid = true;
    }
    if (ranger && lightKey) light = !light;
    if (ranger && callKey && v.phase === "hunt") { send({ t: "call" }); sounds.call(0.8, CALLS[Math.floor(Math.random() * CALLS.length)]); }
    if (t - lastSend > 50) {
      lastSend = t;
      send({ t: "pos", x: body.x, y: body.y, yaw: body.yaw, pitch: body.pitch, crouch: body.crouch, prone: !!body.prone, climb: inp.climb, run: body.run, light: ranger && light });
      sent.push([body.x, body.y]);
      if (sent.length > 60) sent.shift();
    }
  } else body = null;

  // Spectating (caught, or a ranger counting in the cabin): follow someone.
  let follow: { x: number; y: number; yaw: number } | null = null;
  if (!body) {
    if (ranger && v.phase === "hide") {
      const st = z.station;
      follow = { x: st.x + Math.cos(st.yaw) * 9, y: st.y + Math.sin(st.yaw) * 9, yaw: Math.atan2(-Math.cos(st.yaw), -Math.sin(st.yaw)) };
    } else {
      const pool = [...r.others].filter((o) => o.caughtAt === null).sort((a, b) => (a.role === b.role ? 0 : a.role === "ranger" ? -1 : 1));
      const o = pool.length ? pool[spectate % pool.length] : null;
      follow = (o && world.drawnAt(o.id)) ?? (you ? { x: you.x, y: you.y, yaw: you.yaw } : { x: 0, y: 0, yaw: 0 });
    }
  }
  world.frame(v, body && { x: body.x, y: body.y, yaw: body.yaw, pitch: body.pitch, crouch: body.crouch, prone: !!body.prone, climb: you!.climbAt != null, speed: body.speed, light: ranger && light }, look, { mode: camMode, dist: 4.2 }, now, follow);

  // Sounds for new cues.
  for (const c of r.cues) {
    if (heard.has(c.id)) continue;
    heard.add(c.id);
    const me = body ?? (you ? { x: you.x, y: you.y, yaw: you.yaw } : null);
    if (!me) continue;
    const p = place(c.x - me.x, c.y - me.y, me.yaw, c.kind === "call" ? 120 : c.kind === "howl" ? 400 : 60);
    if (c.kind === "rustle") sounds.rustle(p.vol, p.pan);
    else if (c.kind === "step") sounds.step(p.vol, p.pan);
    else if (c.kind === "thud") sounds.thud(p.vol, p.pan);
    else if (c.kind === "call" && c.by !== v.me) sounds.call(p.vol, CALLS[c.id % CALLS.length]);
    else if (c.kind === "caught") sounds.caught();
    else if (c.kind === "howl") sounds.howl(Math.max(0.25, p.vol), p.pan);
  }

  // The map overlay: the drop screen, or M.
  if (!$("mapview").hidden) {
    const { clues, key } = radioClues(v);
    zmap.render(v, z, { me: body ? { x: body.x, y: body.y, yaw: body.yaw } : null, grid: clues ? radioGrid(z) : null, clues, cluesKey: key, now, drop: you?.drop ?? null, canDrop: (x, y) => dropOk(z, x, y), hover });
    $("map-title").textContent = v.phase === "drop" ? `Drop zone: ${z.data.name} · ${Math.max(0, Math.ceil((v.endsAt - now) / 1000))} s` : ranger ? "Radio map" : "Park map";
    renderRadio(v, z, now);
  }
  hud(v, z, now);
}

function hud(v: View, z: Zone, now: number) {
  if ($("hud").hidden) return;
  const r = v.round!, you = r.you;
  const ranger = you?.role === "ranger";
  const left = Math.max(0, v.endsAt - now);
  $("zone-name").textContent = z.data.name;
  const sky = r.weather ? describe(r.weather) : r.sky.tod[0].toUpperCase() + r.sky.tod.slice(1);
  if ($("sky").textContent !== sky) $("sky").textContent = sky;
  // A ranger in the cabin reads the count on the cabin card, so the bar keeps only the zone and the weather (#8147).
  const inCabin = ranger && v.phase === "hide";
  $("phase").hidden = inCabin;
  $("phase").textContent = v.phase === "hide" ? "Hiding" : v.phase === "hunt" ? "The hunt" : v.phase === "results" ? "Round over" : "";
  const clock = $("clock");
  clock.hidden = inCabin;
  clock.textContent = `${Math.floor(left / 60000)}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`;
  clock.classList.toggle("low", v.phase === "hunt" && left < 20000);

  // The banner: flashes first, then warnings.
  let text = "", warn = false;
  if (flash && Date.now() < flash.until) text = flash.text;
  else if (r.bigfoot?.foundBy) text = r.bigfoot.foundBy === v.me ? "You found Bigfoot!" : `${nameOf(v, r.bigfoot.foundBy)} found Bigfoot!`;
  else if (r.bigfoot && body && v.phase === "hunt") text = "Bigfoot! Get to him!";
  else if (you?.caughtAt != null) text = `${you.caughtBy ? "Caught" : "Left the search area"} after ${Math.round((you.caughtAt - r.huntStartedAt) / 1000)} s. Spectating: Tab to switch.`;
  else if (body && r.circle && v.phase === "hunt" && !ranger) {
    const k = circleAt(r.circle, now);
    const edge = k.r - Math.hypot(body.x - k.x, body.y - k.y);
    if (you?.outsideAt != null) {
      const s = Math.max(0, Math.ceil((HUNT.outsideSecs * 1000 - (now - you.outsideAt)) / 1000));
      text = `Outside the search area! Get back in or you're out: 0:${String(s).padStart(2, "0")}`; warn = true;
    } else if (outside(r.circle, now, body.x, body.y)) { text = "Outside the search area: the rangers can see you! Get back in."; warn = true; }
    else if (edge < 15 && closed(r.huntStartedAt, now) < 1) { text = `The search area is closing in: ${Math.round(edge)} m to the edge`; warn = true; }
  }
  const b = $("banner");
  if (b.textContent !== text) b.textContent = text;
  b.classList.toggle("warn", warn);

  let call = "";
  if (ranger && v.phase === "hunt") {
    const last = [...r.cues].reverse().find((c) => c.kind === "call" && c.by === v.me);
    const cd = last ? HUNT.callCooldownSecs * 1000 - (now - last.at) : 0;
    call = cd > 0 ? ` · call ready in ${Math.ceil(cd / 1000)} s` : ` · call ready${controls.touch ? "" : " (Q)"}`;
  }
  // A ranger counts who's still hiding; a camper reads how far off they could be spotted, by the host's own rule.
  const campers = v.players.length - r.rangers.length;
  const count = v.phase === "hunt" ? ` · ${campers - r.out.length} of ${campers} campers hiding` : "";
  let seen = "";
  if (you?.role === "camper" && you.caughtAt == null && body && !you.disguise) {
    const s = seenFrom(z, r.sky, { x: body.x, y: body.y, crouch: body.crouch, prone: body.prone, climb: you.climbAt != null });
    seen = ` · seen from ${Math.round(s.open)} m${s.torch != null && s.torch > s.open + 1 ? `, ${Math.round(s.torch)} m in a flashlight` : ""}`;
  }
  const how = you?.climbAt != null ? "up a tree" : body?.prone ? (z.bushAt(body.x, body.y) ? "flat in a bush" : "lying flat") : body?.crouch ? (z.bushAt(body.x, body.y) ? "hidden in a bush" : "crouching") : "";
  $("role").textContent = !you ? "Watching" : ranger ? `Park ranger${count}${call}` : you.caughtAt != null ? "Caught" : you.disguise ? `Camper · a ${you.disguise.kind}` : `Camper${how ? ` · ${how}` : ""}${seen}`;
  $("stamina").style.width = `${Math.round((body?.stamina ?? 1) * 100)}%`;
  const hints = ranger
    ? "<kbd>Q</kbd> call · <kbd>F</kbd> light · <kbd>M</kbd> radio"
    : v.mode === "props"
      ? `<kbd>E</kbd> ${you?.disguise ? "drop" : "disguise"} · <kbd>M</kbd> map`
      : "<kbd>C</kbd> crouch · <kbd>X</kbd> climb · <kbd>M</kbd> map";
  if ($("hints").innerHTML !== hints) $("hints").innerHTML = hints;
  $("crosshair").hidden = !body;
  $("clickme").hidden = !body || controls.locked || mapOpen;
  const cabin = $("cabin");
  cabin.hidden = !inCabin;
  if (!cabin.hidden) {
    const html = `Counting to ${HUNT.hideSecs}… ${Math.ceil(left / 1000)}<small>Campers are hiding round ${esc(z.data.name)}.</small>`;
    if (cabin.innerHTML !== html) cabin.innerHTML = html;
  }
  const feed = v.log.slice(-4).map((l) => `<li>${esc(l)}</li>`).join("");
  if ($("feed").innerHTML !== feed) $("feed").innerHTML = feed;
  const scores = [...v.players].sort((a, b) => b.score - a.score).map((p) => {
    return `<li class="${r.out.includes(p.id) ? "out" : ""}"><span>${r.rangers.includes(p.id) ? "★ " : ""}${esc(p.name)}</span><b>${p.score}</b></li>`;
  }).join("");
  if ($("scores").innerHTML !== scores) $("scores").innerHTML = scores;
}

/**
 * What the music should feel like. A camper's threat is the nearest ranger they can
 * see, worse if he's looking their way; a ranger's is the hunt closing in. Quiet in menus.
 */
function mood(v: View | null, now: number): { on: boolean; threat: number; night: boolean; heart: boolean } {
  const r = v?.round, you = r?.you;
  if (!v || !r || (v.phase !== "hide" && v.phase !== "hunt")) return { on: false, threat: 0, night: false, heart: false };
  const night = r.sky.tod !== "day";
  const late = v.phase === "hunt" ? closed(r.huntStartedAt, now) : 0;
  if (!you || you.role === "ranger" || you.caughtAt !== null) return { on: true, threat: 0.1 + 0.3 * late, night, heart: false };
  const me = body ?? you;
  let threat = 0.1 + 0.25 * late;
  for (const o of r.others) {
    if (o.role !== "ranger") continue;
    const d = Math.hypot(o.x - me.x, o.y - me.y);
    const facing = Math.abs(wrap(Math.atan2(me.x - o.x, me.y - o.y) - o.yaw)) < 0.5;
    threat = Math.max(threat, (70 - d) / 60 + (facing && d < 40 ? 0.2 : 0));
  }
  threat = Math.min(1, threat);
  if (threat > 0.75 && lastThreat <= 0.75) score.stinger();
  lastThreat = threat;
  return { on: true, threat, night, heart: true };
}

requestAnimationFrame(loop);

// Dev only: drive frames by hand, for automated checks in a tab the browser
// considers hidden (where requestAnimationFrame never fires).
if (import.meta.env.DEV) {
  (window as any).__phs = {
    run(ms: number, keys: string[] = []) {
      for (const k of keys) window.dispatchEvent(new KeyboardEvent("keydown", { code: k }));
      const steps = Math.ceil(ms / 16);
      for (let i = 0; i < steps; i++) { lastFrame -= 16; frame(); }
      for (const k of keys) window.dispatchEvent(new KeyboardEvent("keyup", { code: k }));
      return body && { x: body.x, y: body.y, stamina: body.stamina };
    },
    look(dyaw: number, dpitch = 0) { controls.yaw += dyaw; controls.pitch += dpitch; },
    state: () => ({ phase: view?.phase, you: view?.round?.you, others: view?.round?.others.length, body }),
  };
}
