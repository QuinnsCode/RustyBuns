// The page: menu, the over-the-shoulder camera, mouse and keys, and the HUD.
// The game itself is src/sim/game.ts; this only draws it and feeds it input.
// In a battle the game runs in a world (src/net/world.ts) and this draws the page's
// mirror of it (src/net/mirror.ts), sending the same input over the socket.

import "./locale.ts"; // first: the language goes into the content before the sim reads it
import * as THREE from "three";
import { applyQuality, autoQuality, pickQuality, QUALITY } from "@rustybuns/util/quality";
import { loadRepoCached, LoadError, parseSlug } from "../levels/github.ts";
import { LEVELS, placeLevel, type LevelDef } from "../levels/levels.ts";
import { groundAt, parsePlace } from "../levels/place.ts";
import type { Block, RepoSnapshot } from "../sim/codemap.ts";
import { addWin, winKey } from "../sim/heads.ts";
import type { ZoneData } from "@rustybuns/terrain";
import { BATTLE_SECONDS, CHUTE_MIN, FFA_SCORE, Game, LEAN_REACH, scopeSway, SHIELD_DELAY, stanceOf, TEAM_SCORE, type GameEvent, type Input, type Mode, type Waypoint } from "../sim/game.ts";
import { Mirror } from "../net/mirror.ts";
import { cleanZone, levelOf, MODES as MODE_IDS, NEXT_ROUND } from "../net/room.ts";
import { LanReply, type FromWorld, type RosterEntry } from "../net/wire.ts";
import { field as arg, arr, check, oneOf, str, type Guard } from "@rustybuns/util/guard";
import { getJson } from "@rustybuns/util/http";
import { briefing, missionFor, OVERRUN } from "../sim/missions.ts";
import { CAMPAIGN, chapterOf, nextChapter, opened } from "../sim/campaign.ts";
import { Director, type Stage } from "../sim/director.ts";
import { isSetPiece, rollTake, SET_PIECES, stageTake, type SetPieceId, type Take } from "../sim/rewatch.ts";
import { CircleHelp, createElement, Lock, LogIn, LogOut, Play, RotateCcw, Settings, Users } from "lucide";
import { tutorial } from "@rustybuns/util/tutorial";
import { achieve, achievements, canSignIn, finishSignIn, fresh, login, reportButton, signInHere, signOut } from "../eqosys.ts";
import { signInToJoin } from "@rustybuns/util/lobby";
import { KEYS, keyLabel, WEAPONS, type WeaponId } from "../sim/weapons.ts";
import { isRole, nextRole, ROLE_ORDER, ROLES, type RoleId } from "../sim/roles.ts";
import { STREAKS, VEHICLES, vehicleName } from "../sim/vehicles.ts";
import { weaponIcon } from "./icons.ts";
import { FIELD, muffle, place, play, VOICES, type Voice, wake } from "./audio.ts";
import { BUILDS, type BuildId } from "./figure.ts";
import { Battle } from "./net.ts";
import { joinParty, makeParty, partyCode, ROOM } from "./lobby.ts";
import { headById, headCanvas, HEADS, isOpen } from "./heads.ts";
import { blockOf, buildWorld, type World } from "./scene.ts";
import { mountTouch } from "./touch.ts";
import { bind, KEY, pad, PAD_ACTIONS, PAD_BACK } from "./bindings.ts";
import { buttonName, createPadMenu, DEFAULTS, mountControls, type PadState, rumble, volumeOf } from "@rustybuns/game-controls";
import { addCommands, howToPlay, wordsOf } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";
import { drawTally } from "./tally.ts";
import { mountPortrait, mugshots } from "./portrait.ts";
import { Director as Film, mountScenes, playNamed, sceneLink, type Scene } from "@rustybuns/util/director";
import { Memories, type Memory } from "@rustybuns/util/memories";
import { credits, SCENES as FILM, type Setup } from "../sim/credits.ts";
import { aim, footage, frameOuttake, mountCredits, mountNewsreel, photograph, type Lot } from "./credits.ts";
import { AT, opening, rollLanding, stageLanding } from "../sim/opening.ts";
import { buildOpening, hear, landingCam, mountOpening, type OpeningSet } from "./opening.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("view");
// ?quality=low|mid|high, else the remembered tier, else a guess from the GPU; a slow run steps itself down.
const tier = pickQuality().quality;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: QUALITY[tier].antialias, powerPreference: "high-performance" });
const suns: THREE.DirectionalLight[] = []; // each level's sun, once built
const auto = autoQuality(renderer, suns, { quality: tier });
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
canvas.addEventListener("webglcontextlost", (e) => {
  e.preventDefault();
  const note = $("caption");
  note.textContent = "The graphics card gave out. Reload to play again, with ?quality=low if it keeps happening.";
  note.hidden = false, $("hud").hidden = false;
});
// A filmic curve keeps the orange flashes and lit ground from clipping flat.
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 600);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

// On a touch screen the stick and buttons drive the soldier and a drag on the view aims (touch.ts).
const touch = mountTouch(canvas, $("hud"));
/** Captures the mouse (not on touch); a page the browser won't lock (a background tab) just keeps playing without it. */
const lock = () => void (touch.on || Promise.resolve(canvas.requestPointerLock?.()).catch(() => {}));

/* ---------------- menu ---------------- */

/** A battle being played: its socket, the page's mirror of it, and the LAN address and passphrase if this machine hosts it. */
interface Net { battle: Battle; mirror: Mirror; hosting: string | null; roster: RosterEntry[] }
let current: { def: LevelDef; repo: RepoSnapshot; game: Game; world: World; director: Director; started: number; net?: Net; ended?: boolean; take?: Take } | null = null;
/** A repo loaded from GitHub to fight instead of each level's own. */
let chosen: RepoSnapshot | null = null;

/** Kept in the browser; a page that can't keep them just starts over each visit. */
const store = {
  get<T>(key: string, guard: Guard<T>, fallback: T): T {
    try { return check(guard, JSON.parse(localStorage.getItem(`git-recon:${key}`) ?? "null")) ?? fallback; } catch { return fallback; }
  },
  set(key: string, value: unknown) {
    try { localStorage.setItem(`git-recon:${key}`, JSON.stringify(value)); } catch {}
  },
};
let wins = store.get("wins", arr(str(200), 10_000, { drop: true }), []);

// The levels as the campaign's climb (campaign.ts): a chapter opens when the one before it is won.
const list = $("levels");
const levelById = (id: string) => LEVELS.find((l) => l.id === id)!;
function showCampaign() {
  list.innerHTML = "";
  const open = opened(wins);
  CAMPAIGN.forEach((ch, i) => {
    const def = levelById(ch.level), locked = i >= open, b = document.createElement("button");
    b.className = "level";
    b.innerHTML = `<small></small><b></b><code></code><em></em>`;
    b.querySelector("small")!.textContent = `${i + 1} · ${ch.height}`;
    b.querySelector("b")!.textContent = `${ch.title}: ${def.name}`;
    b.querySelector("em")!.textContent = locked ? `Win ${CAMPAIGN[i - 1]!.title} to open` : briefing(missionFor(def.id));
    b.querySelector("code")!.dataset.level = def.id;
    b.title = `${ch.story} ${def.blurb}`;
    if (locked) b.querySelector("code")!.replaceChildren(createElement(Lock));
    b.disabled = locked;
    // Boot camp from the menu is where a first-timer starts: the tutorial runs over it.
    b.onclick = () => launch(def, i === 0 ? () => coach.start() : undefined);
    list.append(b);
  });
  showRepo();
}
function showRepo() {
  for (const code of list.querySelectorAll<HTMLElement>("button:not(:disabled) code[data-level]")) {
    const r = chosen ?? levelById(code.dataset.level!).repo;
    code.textContent = `${r.name}@${r.ref}`;
  }
  $("repo-reset").hidden = !chosen;
}
showCampaign();
for (const b of document.querySelectorAll("button.info")) b.replaceChildren(createElement(CircleHelp)); // each opens its screen's how-to (a popover)

/* ---------------- any repo ---------------- */

$("repo-form").onsubmit = async (e) => {
  e.preventDefault();
  const input = $<HTMLInputElement>("repo-slug"), status = $("repo-status"), go = $<HTMLButtonElement>("repo-load");
  const slug = parseSlug(input.value);
  status.classList.remove("err");
  if (!slug) return (status.textContent = "Type it as owner/repo, like oven-sh/bun"), status.classList.add("err");
  status.textContent = `Checking out ${slug} from GitHub…`, go.disabled = true;
  try {
    chosen = await loadRepoCached(slug);
    const f = chosen.failing?.length ? ` · ${chosen.failing.length} checks failing` : "";
    status.textContent = `${chosen.name}@${chosen.ref}: ${chosen.files.length} files, ${chosen.links?.length ?? 0} roads${f}. Pick a level.`;
    showRepo();
  } catch (err) {
    status.textContent = err instanceof LoadError ? err.message : `Couldn't reach GitHub (${(err as Error).message})`;
    status.classList.add("err");
  } finally {
    go.disabled = false;
  }
};
$("repo-reset").onclick = () => {
  chosen = null, $("repo-status").textContent = "", $<HTMLInputElement>("repo-slug").value = "";
  showRepo();
};


// Any lat/long: the ground is read from AWS Terrain Tiles in the page, then kept
// in this browser so the same place loads instantly (and offline) next time.
const placeKey = (lat: number, lon: number) => `git-recon:ground:${lat.toFixed(4)},${lon.toFixed(4)}`;
async function groundFor(lat: number, lon: number): Promise<ZoneData> {
  try {
    const hit = localStorage.getItem(placeKey(lat, lon));
    const zone = hit ? cleanZone(JSON.parse(hit)) : null;
    if (zone) return zone;
  } catch {}
  const zone = await groundAt(lat, lon);
  try {
    localStorage.setItem(placeKey(lat, lon), JSON.stringify(zone));
  } catch {}
  return zone;
}

$("place").onsubmit = async (e) => {
  e.preventDefault();
  const status = $("place-status"), go = $<HTMLButtonElement>("place-go");
  const at = parsePlace($<HTMLInputElement>("place-at").value);
  status.classList.remove("bad");
  if (!at) {
    status.textContent = "Two numbers, like 36.0566, -112.1251.";
    status.classList.add("bad");
    return;
  }
  go.disabled = true, status.textContent = "Reading the ground (a few seconds the first time)…";
  try {
    const def = placeLevel(await groundFor(at.lat, at.lon));
    status.textContent = "";
    launch(def);
  } catch (err) {
    status.textContent = err instanceof Error ? err.message : String(err);
    status.classList.add("bad");
  } finally {
    go.disabled = false;
  }
};

/* ---------------- your soldier ---------------- */

// Remembered in this browser; a blocked storage just means the defaults every time.
const saved = (k: string) => { try { return localStorage.getItem(`git-recon:${k}`); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(`git-recon:${k}`, v); } catch {} };
const savedBuild = saved("build"), savedRole = saved("role");
const me = {
  build: (savedBuild && savedBuild in BUILDS ? savedBuild : "average") as BuildId,
  head: headById(saved("head") ?? "ball"),
  /** What you'll carry next round: set on the menu, the results screen, or with N mid-fight for your next life. */
  role: (isRole(savedRole) ? savedRole : "committer") as RoleId,
};
const pickRole = (r: RoleId) => {
  me.role = r, save("role", r);
  if (current && current.game.status === "playing") current.game.nextRole = r === current.game.role ? null : r;
  drawRoles();
};
if (!isOpen(me.head, wins.length)) me.head = HEADS[0]!;

function radios<T>(box: HTMLElement, items: T[], label: (t: T) => string, fill: (b: HTMLButtonElement, t: T) => void, on: (t: T) => boolean, pick: (t: T) => void) {
  const draw = () => box.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-checked", String(on(items[i]!))));
  for (const t of items) {
    const b = document.createElement("button");
    b.setAttribute("role", "radio");
    b.title = label(t);
    fill(b, t);
    b.onclick = () => (pick(t), draw());
    box.append(b);
  }
  draw();
}
/** Your soldier on the menu, in the build and head you've picked. */
const portrait = mountPortrait($("portrait") as HTMLCanvasElement, () => !$("menu").hidden);
portrait.show(me.build, me.head);
radios($("builds"), Object.keys(BUILDS) as BuildId[], (id) => BUILDS[id].name, (b, id) => (b.textContent = BUILDS[id].name), (id) => id === me.build, (id) => (me.build = id, save("build", id), portrait.show(me.build, me.head)));
/** Each open head as a mugshot of your soldier wearing it; drawn once per head, the first time it's open. */
const shots = new Map<string, HTMLCanvasElement>();
const tileOf = (h: (typeof HEADS)[number]) => {
  if (!isOpen(h, wins.length)) return headCanvas(h);
  if (!shots.has(h.id)) for (const [id, c] of mugshots(HEADS.filter((x) => isOpen(x, wins.length) && !shots.has(x.id)))) shots.set(id, c);
  return shots.get(h.id) ?? headCanvas(h);
};
/** The heads, toy ones greyed out until you've won enough levels; redrawn after a win. */
function showHeads() {
  const box = $("heads");
  box.innerHTML = "";
  radios(box, HEADS, (h) => isOpen(h, wins.length) ? (h.nod ? `${h.name}: a nod to ${h.nod}` : h.name) : `Locked: win ${h.wins! - wins.length} more ${h.wins! - wins.length === 1 ? "level" : "levels"}`,
    (b, h) => (b.append(tileOf(h)), (b.disabled = !isOpen(h, wins.length)), b.disabled && (b.dataset.need = `${h.wins! - wins.length} ${h.wins! - wins.length === 1 ? "WIN" : "WINS"}`)), (h) => h.id === me.head.id, (h) => (me.head = h, save("head", h.id), portrait.show(me.build, me.head)));
  // Only the next head to open shows; the rest fold into one sealed strip behind it.
  const sealed = HEADS.filter((h) => !isOpen(h, wins.length)).length - 1;
  if (sealed > 0) box.append(Object.assign(document.createElement("span"), { className: "sealed", textContent: `+${sealed} sealed` }));
}
showHeads();

/** The role pickers, on the menu and the results screen: one button per role, its kit as the tooltip. */
function drawRoles() {
  for (const box of [$("roles"), $("results-roles")]) {
    box.innerHTML = "";
    radios(box, ROLE_ORDER, (r) => `${ROLES[r].name}: ${ROLES[r].blurb}`, (b, r) => (b.textContent = ROLES[r].name), (r) => r === me.role, pickRole);
  }
}
drawRoles();

function start(def: LevelDef) {
  const mission = missionFor(def.id), repo = chosen ?? def.repo;
  const game = Game.fromRepo(def.ground(), repo, def.seed, mission, undefined, me.role);
  const ch = CAMPAIGN[chapterOf(def.id)];
  begin(def, repo, game, ch ? `${ch.title}: ${briefing(mission)}` : briefing(mission));
  if (ch) feed(ch.story);
}

/** A screen gives way to the next under one short fade of paper (styles in console.css; none under reduced motion). */
function turn() {
  const v = $("veil");
  v.classList.remove("on");
  void v.offsetWidth;
  v.classList.add("on");
}
/** Puts focus on the button a screen is there for, so Enter, the arrows and a pad all start from it. */
const land = (el: HTMLElement | null | undefined) => { el?.focus({ preventScroll: true }), el?.scrollIntoView({ block: "nearest" }); };

/** A level from a menu: the skeleton goes up and is painted, the level is built behind it, and it lifts on the first frame. */
let loading = false;
function launch(def: LevelDef, then?: () => void) {
  if (loading) return;
  loading = true;
  $("loading-name").textContent = def.name;
  $("menu").hidden = $("results").hidden = true, $("loading").hidden = false;
  turn();
  const soon = (f: () => void) => requestAnimationFrame(() => requestAnimationFrame(f));
  soon(() => {
    try { start(def), then?.(); }
    catch (err) { toMenu(); throw err; }
    finally { soon(() => { loading = false, $("loading").hidden = true, turn(); }); }
  });
}

/** Paused, on your own the level stands still; a battle goes on without you. The mouse is let go, so Esc lands here too. */
let paused = false, pausedAt = 0;
function pause(on: boolean) {
  if (on === paused || (on && (loading || !current || current.take || film.beat || current.game.status !== "playing"))) return;
  paused = on, pausedAt = performance.now();
  $("paused").hidden = !on;
  document.documentElement.toggleAttribute("data-paused", on);
  turn();
  if (!on) return void (current && !onPad() && lock());
  keys.clear(), fire = zoom = false, touch.fire = false;
  document.exitPointerLock?.();
  $("restart").hidden = !!current!.net;
  $("quit").lastChild!.textContent = current!.net ? "Leave the battle" : "Quit to levels";
  $("paused-body").textContent = current!.net ? "The battle goes on without you." : `${current!.def.name}, ${clock(current!.game.time)} in. ${briefing(missionFor(current!.def.id))}.`;
  land($("resume"));
}

/** Into a level: the scene, the camera behind you, the HUD. On your own or in a battle (net). */
function begin(def: LevelDef, repo: RepoSnapshot, game: Game, brief: string, net?: Net, take?: Take) {
  if (!take) void achieve("played"), void achieve("alpha");
  pause(false), missAt = Infinity;
  current?.world.dispose();
  const world = buildWorld(game.map, { head: me.head, build: me.build }, repo.text, auto.quality);
  suns.splice(0, suns.length, world.sun);
  applyQuality(auto.quality, renderer, suns);
  world.warm(renderer, camera), wake();
  // The chapter's set pieces, on your own; a battle has none.
  const director = take?.director ?? new Director(game, net ? undefined : CAMPAIGN[chapterOf(def.id)]);
  current = { def, repo, game, world, director, started: performance.now(), net, take };
  undaze();
  if (net) showLooks(net);
  const you = game.you();
  look.yaw = you.yaw, look.pitch = -0.05, prone = false, shake = 0, cam.ready = false;
  did.yaw = you.yaw, did.weapon = you.weapon;
  $("menu").hidden = true, $("results").hidden = true, $("hud").hidden = false;
  $("level-name").textContent = def.name;
  $("repo").textContent = `${repo.name}@${repo.ref}`;
  $("hosting").hidden = !net?.hosting;
  $("hosting").textContent = net?.hosting ? `join: ${net.hosting}` : "";
  $("again").hidden = !!net, $("next").hidden = true;
  $("clickme").textContent = take ? "Any key · back to the menu" : net ? "Click to aim · Q to leave the battle" : "Click to aim · Esc to let go of the mouse";
  $("feed").innerHTML = "";
  feed(`checked out ${repo.name}. ${game.map.compounds.length} folders in conflict.`);
  const burning = game.map.compounds.filter((c) => c.burning);
  if (burning.length) feed(`checks failing: ${burning.map((c) => c.folder).join(", ")} on fire`, true);
  banner(brief);
  if (!take) lock();
}

/** The first-time tutorial (@rustybuns/util/tutorial) over Boot camp: look, move, scope, fire and swap, each ticked once
 *  the player has done it (`did`, from their own input each frame; `yaw` and `weapon` are where the level started). */
/** Whether the pad was the last thing touched, so the page names its buttons and not the keys. */
const onPad = () => "pad" in document.documentElement.dataset;
/** The pad's button for an action, by the name on it. */
const btn = (id: string) => buttonName(pad.binds.get(id));
/** A tutorial step's keys and words for whoever is playing: read as the card is drawn. */
const step = (title: string, keys: string[], say: string, padKeys: string[] | (() => string[]), padSay: string | (() => string), done: () => boolean) => ({
  title, done,
  get keys() { return !onPad() ? keys : typeof padKeys === "function" ? padKeys() : padKeys; },
  get say() { return !onPad() ? say : typeof padSay === "function" ? padSay() : padSay; },
});
const did = { yaw: 0, weapon: "", look: false, move: false, scope: false, fire: false, swap: false };
const coach = tutorial({
  prefix: "git-recon",
  account: { achieve, achievements },
  steps: [
    step("Look around", ["Mouse"], "Click the field first to take the mouse. On a phone, drag away from the stick.", ["Right stick"], "Start pauses.", () => did.look),
    step("Move", ["W", "A", "S", "D"], "Or the left stick. Space jumps, Shift dive-rolls.", ["Left stick"], () => `${btn("jump")} jumps, ${btn("roll")} dive-rolls.`, () => did.move),
    step("Scope in", ["Right click"], "With rebase in hand: again steps in further, a third time out.", () => [btn("scope")], "With rebase in hand: again steps in further, a third time out.", () => did.scope || !current?.game.you().kit.includes("rebase")),
    step("Fire", ["Click"], "At whatever the crosshair is on. R reloads.", () => [btn("fire")], () => `At whatever the crosshair is on. ${btn("reload")} reloads.`, () => did.fire),
    step("Swap guns", ["Wheel"], "Or the number keys: each gun is a git command.", () => [btn("prevGun"), btn("nextGun")], "Each gun is a git command.", () => did.swap),
  ],
});

function toMenu() {
  const net = current?.net;
  pause(false);
  current?.world.dispose();
  current = null;
  undaze();
  if (net) leaveBattle(net);
  document.exitPointerLock?.();
  $("menu").hidden = false, $("hud").hidden = true, $("results").hidden = true, $("board").hidden = true;
  showHeads();
  turn(), landMenu();
}
/** The menu starts on the furthest chapter open to you: the one to play next. */
const nextLevel = () => [...list.querySelectorAll<HTMLElement>("button.level:not(:disabled)")].at(-1);
const landMenu = () => land(nextLevel());
$("again").onclick = () => current && launch(current.def);
$("back").onclick = toMenu;
for (const [id, icon, act] of [
  ["resume", Play, () => pause(false)],
  ["restart", RotateCcw, () => current && launch(current.def)],
  ["settings", Settings, () => document.querySelector<HTMLButtonElement>(".gc-cog")?.click()],
  ["quit", LogOut, toMenu],
] as const) $(id).prepend(createElement(icon)), ($(id).onclick = () => void act());

/* ---------------- battles ---------------- */

/** What the host this page runs on says about itself: the desktop app is "git-recon", a plain web page has none, online (src/edge/worker.ts) says so. */
let info: { app?: string; version?: string; online?: boolean } | null = null;
const infoIn = fetch("/__rb/info").then((r) => (r.ok ? r.json() : null)).then((i) => (info = i)).catch(() => null);

// No 0/O or 1/I, so a code read out loud comes out right.
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const roomCode = () => Array.from(crypto.getRandomValues(new Uint32Array(6)), (n) => CODE_CHARS[n % CODE_CHARS.length]).join("");

/** Online, a battle is a room code: Host makes one, Join takes one (or ?room= from a friend's link). */
function goOnline() {
  $("battle-label").title = "Many players in one repo, online";
  $("battle-host").title = "Open a battle on this level and repo, with a code to send friends";
  $("battle-join").title = "Join a friend's battle by its code";
  const code = $<HTMLInputElement>("battle-addr");
  code.placeholder = "Room code", code.setAttribute("aria-label", "The battle's room code");
  code.value = new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "";
  $("battle-pass").hidden = true;
  partyButton.hidden = !canSignIn();
}

// Online and signed in, Party opens a Qollab lobby (./lobby.ts): friends see who's in and ready, and the host's Start
// sends everyone into one room, the host's page picking the level, mode and repo as Host does.
const partyButton = $<HTMLButtonElement>("battle-party");
partyButton.replaceChildren(createElement(Users, { width: 16, height: 16 }));
let leaveParty: (() => void) | null = null;
function enterParty(code: string) {
  const l = login();
  // Signed out at a party link: "Sign in to join Ada's party", eqosys beside the game, then this lobby with no reload.
  if (!l || !fresh(l)) return signInToJoin({ box: $("battle-lobby"), code, game: "Git Recon", account: { canSignIn, signInHere }, joined: () => { showAccount(); enterParty(code); } });
  leaveParty?.();
  history.replaceState(null, "", `?party=${code}`);
  battleStatus("The host picks the level and mode, then Start.");
  leaveParty = joinParty(code, $("battle-lobby"), (room, seat) => {
    const leave = leaveParty;
    leaveParty = null, leave?.();
    battleStatus("");
    if (seat === 0) void host(room);
    else joinRoom(room);
  }, (note) => battleStatus(note));
}
partyButton.onclick = async () => {
  const l = login();
  if (!l || !fresh(l)) return void signInHere("party").then((r) => { showAccount(r.error); if (r.login) partyButton.click(); });
  battleStatus("Opening a party…");
  const code = await makeParty();
  if (!code) return battleStatus("eqosys couldn't open a party just now. Host with a room code instead.", true);
  enterParty(code);
};
/** A room by its code: the battle there, or a wait for its host to pick one. */
function joinRoom(room: string) {
  history.replaceState(null, "", `?room=${room}`);
  connect(new Battle("guest", "/ws", { ...who(), room }), null);
}
const roomLink = (room: string) => `${location.origin}${location.pathname}?room=${room}`;

const MODES: { id: Mode; name: string; tip: string }[] = [
  { id: "coop", name: "Side by side", tip: "Everyone against the guards, on the level's mission" },
  { id: "ffa", name: "Free-for-all", tip: `Every player for themselves; first to ${FFA_SCORE} downs` },
  { id: "teams", name: "Teams", tip: `Ours against theirs, with the guards against both; first side to ${TEAM_SCORE} downs` },
];
let mode: Mode = store.get("mode", oneOf(MODE_IDS), "ffa");
radios($("battle-mode"), MODES, (m) => m.tip, (b, m) => (b.textContent = m.name), (m) => m.id === mode, (m) => (mode = m.id, store.set("mode", m.id)));
const levelPick = $<HTMLSelectElement>("battle-level");
for (const l of LEVELS) levelPick.add(new Option(l.name, l.id));
// Anywhere: the lat/long in the box above, its ground read here and sent with the setup.
levelPick.add(new Option("Anywhere (the lat/long above)", "place"));
levelPick.value = store.get("battle-level", str(), LEVELS[0]!.id);
levelPick.onchange = () => store.set("battle-level", levelPick.value);
const nameBox = $<HTMLInputElement>("battle-name");
nameBox.value = store.get("name", str(), "");
const myName = () => (store.set("name", nameBox.value.trim()), nameBox.value.trim() || "soldier");
$<HTMLInputElement>("battle-addr").value = store.get("addr", str(), "");

function battleStatus(text: string, bad = false) {
  $("battle-status").textContent = text;
  $("battle-status").classList.toggle("bad", bad);
}

// The host wants a passphrase of 12 characters or more off this machine: three git words.
const WORDS = ["commit", "rebase", "cherry", "stash", "merge", "branch", "fetch", "blame", "squash", "revert", "tag", "remote", "origin", "reflog", "bisect", "worktree"];
const passphrase = () => Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) => WORDS[n % WORDS.length]).join("-");

/** One player id per tab, kept across a reload so it rejoins as the same player: two tabs are two players. */
function tabId(): string {
  try {
    const have = sessionStorage.getItem("git-recon:uid");
    if (have) return have;
    const id = crypto.randomUUID().replace(/-/g, "");
    sessionStorage.setItem("git-recon:uid", id);
    return id;
  } catch { return crypto.randomUUID().replace(/-/g, ""); }
}

// Signed in through eqosys, the account's name stands in for the typed one, and online its token for the tab's uid.
const account = $<HTMLButtonElement>("battle-account");
function showAccount(note = "") {
  const l = login();
  nameBox.disabled = !!l;
  if (l) nameBox.value = l.name;
  account.hidden = !l && !canSignIn();
  account.replaceChildren(createElement(l ? LogOut : LogIn, { width: 16, height: 16 }));
  account.title = l ? `Signed in as ${l.name}. Sign out` : "Sign in to play under your Q account";
  account.setAttribute("aria-label", account.title);
  if (note) battleStatus(note, true);
}
account.onclick = () => { if (login()) { signOut(); nameBox.value = store.get("name", str(), ""); showAccount(); } else void signInHere().then((r) => showAccount(r.error)); };
showAccount();
reportButton();
// Online, a ?party= link (or coming back from signing in to join one) opens that party's lobby.
void Promise.all([finishSignIn(), infoIn]).then(([back]) => {
  if (back) showAccount(back.error);
  if (!info?.online) return;
  goOnline();
  const code = back?.login && back.then.startsWith("party:") ? back.then.slice(6) : partyCode(location.search);
  if (code) enterParty(code);
  else if (back?.login && back.then === "party") partyButton.click();
});

/** Your look and name for the world, on the socket's query. */
const who = () => {
  const l = login();
  const id = l && fresh(l) && info?.online ? { token: l.token } : { uid: tabId() };
  return { ...id, name: l ? l.name : myName(), head: me.head.id, build: me.build };
};

/** The level picked for a battle, and a lat/long one's ground; throws with what to fix. */
async function battleLevel(): Promise<{ def: LevelDef; zone?: ZoneData }> {
  const def = LEVELS.find((l) => l.id === levelPick.value);
  if (def) return { def };
  const at = parsePlace($<HTMLInputElement>("place-at").value);
  if (!at) throw new Error("Put a latitude, longitude in the box above, like 36.0566, -112.1251.");
  battleStatus("Reading the ground (a few seconds the first time)…");
  const zone = await groundFor(at.lat, at.lon);
  return { def: placeLevel(zone), zone };
}

/** Open a battle and send the setup: online in `room` (a fresh code unless a party named one), else on this machine. */
async function host(room?: string) {
  battleStatus("");
  let picked: Awaited<ReturnType<typeof battleLevel>>;
  try {
    picked = await battleLevel();
  } catch (err) {
    return battleStatus(err instanceof Error ? err.message : String(err), true);
  }
  const { def, zone } = picked;
  let hosting: string | null = null;
  if (info?.online) {
    room ??= roomCode();
    history.replaceState(null, "", `?room=${room}`);
    const b = new Battle("host", "/ws", { ...who(), room });
    b.setup({ level: def.id, mode, repo: chosen ?? def.repo });
    return connect(b, `${room} · ${roomLink(room)}`);
  }
  try {
    // The desktop app opens its world to the LAN; a dev page (scripts/battle.ts behind Vite) just uses it.
    if (info?.app === "git-recon") {
      const pass = passphrase();
      const res = await fetch("/__rb/host", { method: "POST", body: JSON.stringify({ listen: { hostname: "0.0.0.0" }, join: pass }) });
      if (!res.ok) throw new Error(`the host said ${res.status}`);
      const lan = await getJson("/api/lan", LanReply);
      if (!lan) throw new Error("the host didn't say its LAN address");
      hosting = `${lan.addresses[0] ?? "this machine"}:${lan.port} · ${pass}`;
    }
  } catch (err) {
    return battleStatus(`Couldn't open a battle to the LAN: ${(err as Error).message}`, true);
  }
  const b = new Battle("host", "/ws", who());
  b.setup({ level: def.id, mode, repo: chosen ?? def.repo, ...(zone ? { zone } : {}) });
  connect(b, hosting);
}
$("battle-host").onclick = () => void host();

$("battle").onsubmit = (e) => {
  e.preventDefault();
  battleStatus("");
  const addr = $<HTMLInputElement>("battle-addr").value.trim().replace(/^\w+:\/\//, "").replace(/\/.*$/, "");
  if (info?.online) {
    const room = addr.toUpperCase();
    if (!ROOM.test(room)) return battleStatus("Type the room code your friend sent, like K7QX2M.", true);
    return joinRoom(room);
  }
  store.set("addr", addr);
  // No address: this machine's own battle (a second tab, or back into the one you host).
  if (!addr) return connect(new Battle("host", "/ws", who()), null);
  if (!/^[\w.-]+:\d+$/.test(addr)) return battleStatus("Use the host's address and port, like 192.168.1.20:41234.", true);
  connect(new Battle("guest", `http://${addr}/ws`, { ...who(), join: $<HTMLInputElement>("battle-pass").value.trim(), v: info?.version }), null);
};

function connect(b: Battle, hosting: string | null) {
  battleStatus("Connecting…");
  b.onMessage = (m: FromWorld) => {
    if (m.t === "wait") return battleStatus("In. Waiting for the host to pick the battle…");
    if (m.t === "welcome") {
      // A new round is a new welcome: a fresh mirror and scene, the same socket.
      const def = levelOf(m.setup), mirror = new Mirror(m);
      const brief = m.setup.mode === "coop" ? briefing(missionFor(def.id)) : MODES.find((x) => x.id === m.setup.mode)!.tip;
      battleStatus("");
      return begin(def, m.setup.repo, mirror.game, brief, { battle: b, mirror, hosting, roster: mirror.roster });
    }
    if (current?.net?.battle === b) current.net.mirror.apply(m);
  };
  b.onClose = (err) => {
    if (current?.net?.battle === b) toMenu();
    else leaveBattle({ battle: b, hosting } as Net);
    battleStatus(err ?? "", !!err);
  };
}

function leaveBattle(net: Net) {
  net.battle.close();
  if (net.hosting && !info?.online) void fetch("/__rb/host", { method: "POST", body: JSON.stringify({ join: null, listen: { hostname: "127.0.0.1" } }) }).catch(() => {});
}

/** Each player's head and build on their soldier. */
function showLooks(net: Net) {
  if (!current) return;
  current.world.looks.clear();
  for (const r of net.mirror.roster) current.world.looks.set(r.id, { head: headById(r.look.head), build: (r.look.build in BUILDS ? r.look.build : "average") as BuildId });
  net.roster = net.mirror.roster;
}

/** The scoreboard, while Tab is down. */
function board(game: Game, net: Net) {
  const rows = [...net.mirror.roster].sort((a, b) => b.score - a.score || a.deaths - b.deaths);
  const t = $("board");
  // Past 32 a board at full size runs off the screen.
  t.classList.toggle("long", rows.length > 32);
  t.innerHTML = "<tr><th>soldier</th><th></th><th>downed</th><th>went down</th></tr>";
  for (const r of rows) {
    const tr = document.createElement("tr");
    tr.className = `${r.team}${r.id === game.me ? " me" : ""}`;
    for (const v of [r.name, r.team === "you" ? "" : r.team, r.score, r.deaths]) tr.insertCell().textContent = String(v);
    t.append(tr);
  }
}

/* ---------------- input ---------------- */

const keys = new Set<string>();
const look = { yaw: 0, pitch: 0 };
let fire = false, zoom = false, jump = false, roll = false, prone = false, reload = false, use = false, pick: WeaponId | undefined;
/** One shot asked for by a command (recon_fire), for the next frame: no pointer lock needed. */
let shoot = false;
/**
 * The rebase scope works like a console shooter's: a press of the scope button steps in to the first
 * magnification, another to the second, another back out. A hit, a dive-roll or a change of gun knocks you
 * out of it. Right click is still held for a helicopter's rockets.
 */
export const SCOPE_LEVELS = [3.5, 9];
let scopeLevel = 0;
/** Steps the scope in, then out again. */
function stepScope() {
  if (!current || current.game.you().weapon !== "rebase" || current.game.you().vehicle >= 0) return;
  scopeLevel = (scopeLevel + 1) % (SCOPE_LEVELS.length + 1);
}
/** How far the crosshair's point is from you this frame, in metres, for the scope's readout. */
let aimRange = 0;
/** How hard the camera's shaking: blasts near you and heavy guns going off. */
let shake = 0;

window.addEventListener("keydown", (e) => {
  if (film.beat) { filmSkip = true; return; }
  if (!current) return;
  if (current.take) { if (!e.repeat) toMenu(); return; }
  if (loading) return;
  // Esc pauses and goes on again; captured, the browser takes that Esc to let go of the mouse (pointerlockchange pauses).
  if (e.code === "Escape" && !e.repeat && current.game.status === "playing" && performance.now() - pausedAt > 250) return pause(!paused);
  if (paused) return;
  // A key you moved arrives as the code the game knows the action by.
  const code = e.code === "Escape" ? e.code : bind.canon(e.code);
  keys.add(code);
  // On the debrief, Space presses the button it's on.
  if (code === "Space" && current.game.status === "playing") jump = true, prone = false, e.preventDefault();
  // Z drops you prone and gets you up again; crouching or jumping gets you up too.
  if (code === "KeyZ" && !e.repeat) prone = !prone;
  if (code === "KeyC" || code === "ControlLeft") prone = false;
  if (code === "ShiftLeft" || code === "ShiftRight") roll = true, scopeLevel = 0;
  // The number keys pick from what your role carries, in its order.
  const slot = KEYS.indexOf(code), kit = current.game.you().kit;
  if (slot >= 0 && slot < kit.length) pick = kit[slot], scopeLevel = 0;
  if (code === "KeyR" && !e.repeat) reload = true;
  if (code === "KeyF" && !e.repeat) use = true;
  if (code === "KeyN" && !e.repeat && !current.net && current.game.status === "playing") pickRole(nextRole(current.game.nextRole ?? current.game.role ?? me.role));
  if (e.code === "Escape" && current.game.status !== "playing") toMenu();
  // Out of a battle: Q, once the mouse is let go (captured, Q and E lean).
  if (code === "KeyQ" && current.net && document.pointerLockElement !== canvas) toMenu();
  if (code === "Tab" && current.net) e.preventDefault(), ($("board").hidden = false);
});
window.addEventListener("keyup", (e) => {
  const code = bind.canon(e.code);
  keys.delete(code);
  if (code === "Tab") $("board").hidden = true;
});
window.addEventListener("blur", () => (keys.clear(), (fire = false)));
canvas.addEventListener("click", () => current && !touch.on && document.pointerLockElement !== canvas && lock());
// The vehicle and parachute prompt can be tapped as well as keyed.
$("prompt").addEventListener("pointerdown", () => (use = true));
canvas.addEventListener("mousedown", (e) => {
  if (document.pointerLockElement !== canvas) return;
  if (e.button === 0) fire = true;
  if (e.button === 2) zoom = true, stepScope();
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 0) fire = false;
  if (e.button === 2) zoom = false;
});
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
window.addEventListener("mousemove", (e) => {
  if (document.pointerLockElement !== canvas) return;
  // Down the scope the mouse slows with the view, so a degree of screen is a degree of screen whatever the magnification.
  const k = 0.0022 * Math.min(1, cam.fov / 64);
  look.yaw -= e.movementX * k * ctl.lookX;
  look.pitch = Math.max(-1.2, Math.min(1.0, look.pitch - e.movementY * k * ctl.lookY * (ctl.invertY ? -1 : 1)));
});
/** The cog in the corner: look speeds, invert and the key list, saved for next time. Opening it lets go of the mouse. */
let ctl = { ...DEFAULTS };
let dazed = 0; // how knocked silly the view is, 0..1 (cinema)
mountControls({
  key: KEY, bindings: bind, pad, parent: $("controls-host"), title: "Controls",
  skin: "house",
  show: ["touchAxes", "audio", "view"], hide: ["music", "musicOn"], enable: ["rumble"],
  sounds: [["guns", "Gunfire"], ["blasts", "Blasts and falling files"], ["hits", "Hits and kills"], ["shield", "Shield"], ["pickups", "Pickups"], ["setpieces", "Set-piece cues"]],
  keys: [["Mouse / right stick", "Aim"], ["Left stick", "Move"], ["Click / Right click", "Fire / Scope (rebase: a press steps in, again further, again out)"], ["Wheel", "Swap gun"], ["Esc / Start", "Pause"]],
  onChange: (s) => { ctl = s; paint(); },
  // Mid-level, the settings are a page of the pause menu: they open over it and close back onto it.
  onToggle: (open) => { if (open) pause(true); else if (paused) land($("settings")); else if (!current) landMenu(); },
});
// The field manual's way out is pinned in a footer at the foot of the page (styles.css, round 14): the same close
// button, moved, so the list scrolls between the stamped head and it.
{
  const card = document.querySelector(".gc-dialog .gc-card"), close = card?.querySelector(".gc-close");
  if (card && close) {
    const foot = Object.assign(document.createElement("div"), { className: "gr-foot" });
    close.append(Object.assign(document.createElement("span"), { textContent: "Close file" }));
    foot.append(close);
    card.append(foot);
  }
}
/* ---------------- the pad in the menus ---------------- */

/** The screen on top, the one focus may be in; null while you're playing or watching. */
function screen(): HTMLElement | null {
  if (film.beat || loading || current?.take) return null;
  const about = $("about");
  if (about.matches(":popover-open")) return about;
  for (const el of [document.querySelector<HTMLElement>(".gc-dialog"), $("paused"), $("results"), $("menu")]) if (el && !el.hidden) return el;
  return null;
}
const more = document.querySelector<HTMLDetailsElement>(".more")!;
/** B: out of whatever is on top, one step. */
function backOut() {
  const at = screen();
  if (at === $("about")) at.hidePopover();
  else if (at?.matches(".gc-dialog")) at.querySelector<HTMLButtonElement>(".gc-close")?.click();
  else if (at === $("paused")) pause(false);
  else if (at === $("results")) toMenu();
  else if (more.open) more.open = false, landMenu();
}
const padMenu = createPadMenu({
  scope: screen,
  // A row waiting for its new button has the pad to itself; so does the command palette, which is typed into.
  enabled: () => !document.querySelector(".gc-key.on, .rb-pal:not([hidden])"),
  first: (root) => root === $("menu") ? nextLevel() ?? null : root === $("results") ? ($("next").hidden ? $("again").hidden ? $("back") : $("again") : $("next")) : root === $("paused") ? $("resume") : root.querySelector(".gc-tab, .gc-profiles button"),
  // The role pickers are drawn again on every pick: the same role keeps the focus.
  key: (el) => el.id || (el.parentElement?.id ? `${el.parentElement.id}/${el.textContent}` : null),
  onB: backOut,
  onStart: () => (screen()?.matches(".gc-dialog") ? backOut() : screen() === $("results") ? $("back").click() : current ? pause(!paused) : document.activeElement?.closest<HTMLElement>("button.level")?.click()),
  // The settings are long: the shoulders jump a section.
  onShoulder: (dir) => {
    const heads = [...document.querySelectorAll<HTMLElement>(".gc-dialog:not([hidden]) .gc-sec-h")], y = document.activeElement?.getBoundingClientRect().y ?? 0;
    land(dir > 0 ? heads.find((h) => h.getBoundingClientRect().y > y + 1) : heads.findLast((h) => h.getBoundingClientRect().y < y - 1));
  },
});
// The how-to's pad half, by the buttons as they are bound now.
$("about").addEventListener("beforetoggle", () => {
  const rows = [["Left stick", "move"], ["Right stick", "aim"], ...PAD_ACTIONS.map((a) => [btn(a.id), a.label.toLowerCase()]), ["Start", "pause"], ["Back", "the scoreboard, in a battle"]];
  $("pad-keys").replaceChildren(...rows.flatMap(([k, does]) => [Object.assign(document.createElement("dt"), { textContent: k }), Object.assign(document.createElement("dd"), { textContent: does })]));
});
/** Shakes the pad, if it is the pad you're playing on and the cog's Rumble is on. */
const buzz = (strong: number, weak: number, ms: number) => { if (onPad() && ctl.more.rumble !== false) rumble(strong, weak, ms); };
/** When the shots in the air have had their time to land: past it with no hit, the burst missed. */
let missAt = Infinity;

/** The next (or previous) gun of yours with rounds left. */
function cycle(dir: 1 | -1) {
  if (!current) return;
  const you = current.game.you(), have = you.kit.filter((w) => you.ammo[w] !== 0);
  const i = have.indexOf(you.weapon);
  pick = have[(i + dir + have.length) % have.length];
  scopeLevel = 0;
}
window.addEventListener("wheel", (e) => cycle(e.deltaY > 0 ? 1 : -1));
let captured = false;
document.addEventListener("pointerlockchange", () => {
  // The mouse let go mid-level (Esc, or a switch to another window) is a pause.
  if (captured && document.pointerLockElement !== canvas) pause(true);
  captured = document.pointerLockElement === canvas;
  $("clickme").hidden = document.pointerLockElement === canvas || !current || touch.on;
  $("clickme").textContent = current?.net ? "Click to aim · Q to leave the battle" : "Click to aim · Esc to let go of the mouse";
});

/* ---------------- camera and aim ---------------- */

const ray = new THREE.Raycaster();
const tmp = new THREE.Vector3(), dir = new THREE.Vector3();

/** What the crosshair is on: the first block or ground along the camera's line. */
function aimPoint(game: Game, world: World): { point: THREE.Vector3; block: Block | null } {
  camera.getWorldDirection(dir);
  ray.set(camera.position, dir);
  ray.far = 300;
  const hits = ray.intersectObjects(world.solids.slice(1), false);
  let best = hits[0] ? hits[0].distance : 300, block: Block | null = hits[0] ? blockOf(hits[0]) : null;
  // The ground is a heightfield: march it rather than raycast its 100k triangles.
  for (let t = 1; t < best; t += 0.75) {
    tmp.copy(camera.position).addScaledVector(dir, t);
    if (tmp.y < game.terrain.height(tmp.x, tmp.z)) {
      best = t, block = null;
      break;
    }
  }
  return { point: camera.position.clone().addScaledVector(dir, best), block };
}

/**
 * The camera rides over your right shoulder. Aim turns it at once (a shooter's aim can't lag),
 * but where it sits eases after you: the body's height through a crouch or going prone, how
 * far back it pulls, and a dip when you land. The view widens in a dive-roll and while running,
 * and closes in down the scope.
 */
const cam = { ready: false, x: 0, y: 0, z: 0, height: 1.75, back: 5.2, fov: 64, dip: 0, reach: 1 };
const head = new THREE.Vector3(), want = new THREE.Vector3();
function placeCamera(game: Game, dt: number) {
  const you = game.you();

  const sniping = scopeLevel > 0 && you.weapon === "rebase" && you.vehicle < 0;
  if (scopeLevel > 0 && !sniping) scopeLevel = 0;
  // Down the scope the sight wanders: less crouched, least lying down.
  const sw = sniping ? scopeSway(game.time, stanceOf(you)) : { yaw: 0, pitch: 0 };
  const yaw = look.yaw + sw.yaw, pitch = look.pitch + sw.pitch;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const ease = (rate: number) => (cam.ready ? 1 - Math.exp(-rate * dt) : 1);
  const follow = ease(18);
  cam.x += (you.x - cam.x) * follow, cam.y += (you.y - cam.y) * ease(12), cam.z += (you.z - cam.z) * follow;
  // In a vehicle the camera sits higher and further back, so you see it and round it.
  const ride = game.vehicles.find((v) => v.id === you.vehicle);
  cam.height += ((ride ? (ride.kind === "heli" ? 3.2 : 2.2) : you.prone ? 0.75 : you.crouch ? 1.3 : 1.7) - cam.height) * ease(9);
  // A tall screen (a phone held upright) sees less to the sides, so the camera sits further back and out.
  const tall = Math.max(1, Math.sqrt(1 / camera.aspect));
  cam.back += ((ride ? (ride.kind === "heli" ? 13 : 8.5) : sniping ? 0.4 : you.prone ? 4 : 5.2) * tall - cam.back) * ease(sniping ? 30 : 8);
  if (cam.ready && !you.grounded && you.vy < -6) cam.dip = Math.min(0.35, cam.dip + dt * 0.8);
  cam.dip *= Math.exp(-dt * (you.grounded ? 6 : 0.5));
  const run = Math.min(1, Math.hypot(you.vx, you.vz) / 7.5);
  cam.fov += ((sniping ? 64 / SCOPE_LEVELS[scopeLevel - 1]! : 64 + (you.roll > 0 ? 8 : 0) + run * 4) - cam.fov) * ease(sniping ? 30 : 7);
  cam.ready = true;
  // Leaning out round a corner takes the camera with the head, so you see round it.
  const side = (sniping ? 0.35 : 1.1) * tall + you.lean * LEAN_REACH;
  const pivot = new THREE.Vector3(cam.x - fz * side, cam.y + cam.height - (you.grounded ? cam.dip : 0), cam.z + fx * side);
  // The camera never goes through a wall or a file to show you what's behind it: the shoulder offset stops
  // short of one beside you, and the camera comes in along its line to this side of one behind you. It snaps
  // in (so a wall never flashes through) and eases back out.
  head.set(cam.x, pivot.y, cam.z);
  pivot.lerpVectors(head, pivot, game.cameraReach(head, pivot, 0.3));
  want.set(pivot.x - fx * cp * cam.back, pivot.y - sp * cam.back + 0.55, pivot.z - fz * cp * cam.back);
  const reach = game.cameraReach(pivot, want, 0.35);
  cam.reach = reach < cam.reach || !cam.ready ? reach : cam.reach + (reach - cam.reach) * ease(5);
  const j = () => (Math.random() - 0.5) * shake;
  camera.position.lerpVectors(pivot, want, cam.reach);
  camera.position.x += j(), camera.position.y += j(), camera.position.z += j();
  // Never under the ground.
  const floor = game.terrain.height(camera.position.x, camera.position.z) + 0.4;
  if (camera.position.y < floor) camera.position.y = floor;
  camera.lookAt(pivot.x + fx * cp * 50, pivot.y + sp * 50, pivot.z + fz * cp * 50);
  // The cog's zoom narrows or widens the view; its tilt rolls it about the line of sight, so aim is unchanged.
  const fov = cam.fov / ctl.zoom;
  if (Math.abs(camera.fov - fov) > 0.01) camera.fov = fov, camera.updateProjectionMatrix();
  if (ctl.tilt) camera.rotateZ(ctl.tilt * Math.PI / 180);
  $("crosshair").classList.toggle("scope", sniping);
  $("scope").hidden = !sniping;
  if (sniping) {
    $("scope-zoom").textContent = `${SCOPE_LEVELS[scopeLevel - 1]}×`;
    // The range to what's under the cross; nothing when it's on the sky (the aim ray gives up at 300 m).
    $("scope-range").textContent = aimRange > 0 && aimRange < 299 ? `${Math.round(aimRange)} m` : "";
    // The sway shows: the reticle drifts with the sight.
    $("scope").style.transform = `translate(${(sw.yaw * -900).toFixed(1)}px, ${(sw.pitch * 900).toFixed(1)}px)`;
  }
}

/* ---------------- the film: the newsreel, the credits and the outtakes (src/sim/credits.ts) ---------------- */

/** The page's own scenes on the shared director: the newsreel, the credits, and each outtake held. Any key or a tap skips. */
const film = new Film(0.6);
const creditsEl = mountCredits(), reelEl = mountNewsreel(), openingEl = mountOpening();
for (const el of [creditsEl.root, reelEl.root, openingEl.root]) el.addEventListener("pointerdown", () => { filmSkip = true; });
let filmSkip = false, pics = new Map<string, string>(), held: Setup | null = null, lot: Lot | null = null, reel: ReturnType<typeof footage> | null = null;
/**
 * The film's scenes you've seen to their end, to watch again from the menu (@rustybuns/util/memories). Only the ones
 * the climb earns you are kept: the newsreel and the credits roll once you've won the top. A `?scene=` link plays any
 * of them but keeps none.
 */
const memories = new Memories("git-recon:memories");
const KEPT: Record<string, Memory> = {
  newsreel: { id: "newsreel", scene: "newsreel", title: "Newsreel" },
  credits: { id: "credits", scene: "credits", title: "Credits" },
};
function drawMemories() {
  const box = $("memories"), row = box.querySelector(".chips")!;
  row.replaceChildren(...memories.list().map((m) => {
    const b = document.createElement("button");
    b.type = "button", b.title = `Watch the ${m.title.toLowerCase()} again`;
    b.append(createElement(Play), m.title);
    b.onclick = () => playFilm(m.scene);
    return b;
  }));
  box.hidden = !memories.list().length;
}
drawMemories();
/** The film set: the level you're in (the last chapter, after a win), or the last chapter's level built for the take. */
function lotFor(): Lot {
  if (current && !current.net) return (lot = { game: current.game, world: current.world });
  if (lot) return lot;
  const def = levelById(CAMPAIGN.at(-1)!.level), repo = chosen ?? def.repo;
  const game = Game.fromRepo(def.ground(), repo, def.seed, missionFor(def.id), undefined, me.role);
  const world = buildWorld(game.map, { head: me.head, build: me.build }, repo.text, auto.quality);
  suns.splice(0, suns.length, world.sun);
  applyQuality(auto.quality, renderer, suns);
  return (lot = { game, world });
}
/**
 * Plays one of the film's scenes by name (FILM), over everything; a second `t` holds that frame. Then the menu. The
 * newsreel rolls into the credits, so their outtakes are photographed before it starts.
 */
function playFilm(name: string, t: number | null = null, keep = false): boolean {
  if (isSetPiece(name)) return rewatch(name), true;
  if (name === "opening") return playOpening(t);
  if (!Object.hasOwn(FILM, name)) return false;
  const set = lotFor();
  if (name === "credits" || name === "newsreel") pics = photograph(set, renderer, camera), resize();
  reel = name === "newsreel" ? footage(set) : null;
  document.exitPointerLock?.();
  $("menu").hidden = true, $("results").hidden = true, $("hud").hidden = true;
  const ok = playNamed(film, FILM, name, { setup: (id) => (held = frameOuttake(set, id, camera)) }, t);
  // Earned (`keep`), each scene is filed as a memory once it plays to its end.
  const mark = <S extends Scene>(s: S): S => { const m = keep ? KEPT[s.id] : undefined; return m ? memories.mark(s, m) : s; };
  if (ok && film.scene) mark(film.scene);
  if (ok && name === "newsreel") film.play(mark(credits()));
  return ok;
}
/**
 * The opening film (src/sim/opening.ts), into Boot camp: the level is built before it starts, its last shot is you
 * landing there, and it leaves you standing in it with the controls.
 */
let opener: { set: OpeningSet; landed: number } | null = null;
function playOpening(t: number | null): boolean {
  const def = levelById(CAMPAIGN[0]!.level), repo = chosen ?? def.repo;
  // Never picked a head: you get the logo, so the film can say which one is you.
  if (!saved("head")) me.head = headById("rustybuns");
  start(def);
  const { game, world } = current!;
  // You came in by the film, so the level doesn't fly you in again.
  current!.director = new Director(game, { ...CAMPAIGN[0]!, beats: (CAMPAIGN[0]!.beats ?? []).filter((b) => b !== "insertion") });
  $("hud").hidden = true;
  const set = buildOpening(game.map, repo.text, { head: me.head, build: me.build }, auto.quality);
  suns.push(set.sun);
  applyQuality(auto.quality, renderer, suns);
  // Every set drawn once before it starts, so no cut waits for a shader or a texture: the level last, with the tower in it.
  for (const at of [9, 15, 18, 25, 31, 38]) set.draw(at, camera), renderer.render(set.scene, camera);
  set.lend(world.scene, game.map.spawn), world.sync(game, 0.25), renderer.render(world.scene, camera), set.reclaim();
  opener = { set, landed: -1 };
  return playNamed(film, { opening }, "opening", null, t);
}
function openingFrame(o: NonNullable<typeof opener>, t: number, dt: number) {
  hear(t - dt, dt ? t : t - dt);
  const s = t - AT.land, { game, world, director } = current!;
  if (s < 0 && o.landed >= 0) o.landed = -1, o.set.reclaim();
  if (s < 0) { o.set.draw(t, camera), renderer.render(o.set.scene, camera); return; }
  if (o.landed < 0 || s < o.landed - 0.05) stageLanding(game), o.landed = 0, o.set.lend(world.scene, game.map.spawn), look.yaw = game.map.spawn.yaw, look.pitch = -0.05, cam.ready = false;
  const before = o.landed, you = game.you();
  o.landed = rollLanding(game, before, s);
  // A jump ahead settles the figures into their poses; otherwise they move with the film.
  if (o.landed - before > 0.2) for (let i = 0; i < 8; i++) world.sync(game, 0.25);
  else world.sync(game, o.landed - before);
  o.set.touch([game.map.spawn.x, game.ground(you.x, you.z, Infinity) + 0.05, game.map.spawn.z], s - 0.45);
  world.stage(director.stage, game.time, dt);
  placeCamera(game, dt);
  const shot = landingCam(game, s), mine = camera.fov;
  frameShot({ from: { x: shot.from[0], y: shot.from[1], z: shot.from[2] }, at: { x: shot.at[0], y: shot.at[1], z: shot.at[2] }, mix: 1 - shot.mine });
  camera.fov = shot.fov + (mine - shot.fov) * shot.mine, camera.updateProjectionMatrix();
  renderer.render(world.scene, camera);
}
/** The film is over and you're standing in it: the HUD, and Boot camp goes on. */
function openingOver(o: NonNullable<typeof opener>) {
  o.set.strike(), opener = null, openingEl.root.hidden = true, $("hud").hidden = false;
  suns.splice(0, suns.length, current!.world.sun);
  current!.started = performance.now(), last = performance.now();
  coach.start();
}
function filmFrame(dt: number) {
  const f = film.step(dt, filmSkip);
  if (opener) {
    filmSkip = false, openingEl.draw(f);
    if (f.scene?.id === "opening") openingFrame(opener, f.t, f.dt);
    if (!film.beat) openingOver(opener);
    return;
  }
  if (memories.step(f)) drawMemories();
  filmSkip = false;
  reelEl.draw(f);
  creditsEl.draw(f, pics);
  // The newsreel's footage, rolling in slow motion; or an outtake held: the take's frame, live.
  if (f.scene?.id === "newsreel" && reel && lot) reel(f.t, f.dt, camera), renderer.render(lot.world.scene, camera);
  else if (f.scene && f.scene.id !== "credits" && held && lot) aim(camera, held), renderer.render(lot.world.scene, camera);
  if (!film.beat) { creditsEl.hide(); reelEl.hide(); held = null; reel = null; toMenu(); }
}
mountScenes({ list: () => ["opening", ...Object.keys(FILM), ...Object.keys(SET_PIECES)], play: (name, t) => playFilm(name, t ?? null),
  state: () => ({ beat: film.beat ?? current?.take?.director.beat ?? null, take: current?.take ? { id: current.take.id, done: current.take.done } : null, paused: film.paused, line: film.frame.line?.text ?? null, cards: film.frame.cards.map((c) => c.card.text), photos: film.frame.photos.map((p) => ({ id: p.photo.id, drop: +p.drop.toFixed(2), shot: !!pics.get(p.photo.id) })) }) });

/**
 * Watch a set piece again (src/sim/rewatch.ts): its level built fresh, the beat staged on it and played live under the
 * take's own input, then the menu. Any key goes back sooner.
 */
function rewatch(id: SetPieceId) {
  const def = levelById(SET_PIECES[id].level), repo = chosen ?? def.repo;
  const take = stageTake(id, def, repo, me.role);
  begin(def, repo, take.game, SET_PIECES[id].title, undefined, take);
}
/** A set piece seen to its end in a level, filed to watch again from the menu. */
function seen(director: Director) {
  const id = director.finished;
  if (isSetPiece(id) && memories.remember({ id, scene: id, title: SET_PIECES[id].title })) drawMemories();
}

/** A set piece's camera (director.ts) over yours, by how much of the view it has. */
const shotAt = new THREE.Vector3(), shotTo = new THREE.Vector3(), shotQ = new THREE.Quaternion(), shotM = new THREE.Matrix4();
function frameShot(shot: Stage["shot"]) {
  if (!shot || shot.mix <= 0) return;
  shotAt.set(shot.from.x, shot.from.y, shot.from.z);
  shotM.lookAt(shotAt, shotTo.set(shot.at.x, shot.at.y, shot.at.z), camera.up);
  shotQ.setFromRotationMatrix(shotM);
  camera.position.lerp(shotAt, shot.mix);
  camera.quaternion.slerp(shotQ, shot.mix);
}

/** A set piece's overlay: letterbox bars, the radio's line, a title card, and being knocked silly (blurred, washed out, deaf). */
/** The canvas filter: the cog's brightness, then being knocked silly (blurred, washed out) on top. */
function paint() {
  const parts = [ctl.brightness !== 1 ? `brightness(${ctl.brightness})` : "", dazed > 0 ? `blur(${(dazed * 4).toFixed(1)}px) saturate(${(1 - dazed * 0.8).toFixed(2)}) contrast(${(1 + dazed * 0.15).toFixed(2)})` : ""];
  canvas.style.filter = parts.filter(Boolean).join(" ");
}
function cinema(st: Stage) {
  $("hud").style.setProperty("--bars", st.bars.toFixed(3));
  // With the bars in, the shot is the beat's: the HUD's lists and markers step aside.
  $("hud").classList.toggle("cine-on", st.bars > 0.5);
  $("caption").hidden = !st.caption;
  $("caption").textContent = st.caption ?? "";
  $("title-card").hidden = !st.title;
  if (st.title) $("title-card").querySelector("b")!.textContent = st.title.text, ($("title-card").querySelector("small")!.textContent = st.title.sub);
  if (Math.abs(st.daze - dazed) < 0.01 && (st.daze > 0 || dazed === 0)) return;
  dazed = st.daze;
  paint();
  muffle(dazed);
}
function undaze() {
  dazed = 0, paint(), muffle(0);
  $("hud").style.setProperty("--bars", "0");
  $("caption").hidden = $("title-card").hidden = true;
}

/** An orange arc round the crosshair, pointing at whoever just hit you. */
function hitFrom(game: Game, by: number) {
  const you = game.you(), s = game.soldiers[by];
  if (!s || by === game.me) return;
  // The bearing to them against where you look: 0 straight ahead, clockwise positive.
  const dx = s.x - you.x, dz = s.z - you.z;
  const a = Math.atan2(dx * Math.cos(look.yaw) - dz * Math.sin(look.yaw), -dx * Math.sin(look.yaw) - dz * Math.cos(look.yaw));
  const arc = document.createElement("i");
  arc.style.transform = `rotate(${a}rad)`;
  $("hits").append(arc);
  setTimeout(() => arc.remove(), 900);
}

/* ---------------- HUD ---------------- */

/** The crosshair flashes when you hit something, harder when it goes down, and an orange double ring on a headshot. */
let markT = 0;
const MARKS = ["hit", "kill", "head"] as const;
function mark(kind: (typeof MARKS)[number]) {
  const c = $("crosshair");
  if (kind === "hit" && (c.classList.contains("kill") || c.classList.contains("head"))) return;
  c.classList.remove(...MARKS);
  c.classList.add(kind);
  clearTimeout(markT);
  markT = window.setTimeout(() => c.classList.remove(...MARKS), kind === "hit" ? 90 : 260);
}

/**
 * The waypoint marker: where to go next, projected onto the screen each frame. Off the screen or
 * behind the camera it's pinned to the edge with an arrow turned toward the point. One element, reused.
 */
const wp = new THREE.Vector3();
/** The marker tags: #waypoint, and copies of it when a set piece offers more than one place to go. */
const tags: HTMLElement[] = [];
/** A tag's size, measured when its words or the window change: reading it back every frame made the browser lay the page out again. */
const tagSize = new WeakMap<HTMLElement, { of: string; w: number; h: number }>();
/** Writes a line of the HUD, only when it says something new: most frames change none of them. */
const said = new Map<string, string>();
function put(id: string, text: string, html = false) {
  if (said.get(id) === text) return;
  said.set(id, text);
  if (html) $(id).innerHTML = text;
  else $(id).textContent = text;
}
function waypoints(game: Game, offered: Waypoint[]) {
  const list = offered.length ? offered : [game.waypoint()];
  while (tags.length < list.length) {
    const el = tags.length ? ($("waypoint").cloneNode(true) as HTMLElement) : $("waypoint");
    if (tags.length) el.removeAttribute("id"), $("hud").append(el);
    tags.push(el);
  }
  tags.forEach((el, i) => waypoint(game, el, list[i] ?? null));
}
function waypoint(game: Game, el: HTMLElement, to: Waypoint | null) {
  if (!to) return void (el.hidden = true);
  const you = game.you();
  const dist = Math.hypot(to.x - you.x, to.z - you.z);
  // Close in, the tag would sit on the entrance you're looking for: you've arrived, so drop it.
  if (dist < 14) return void (el.hidden = true);
  el.hidden = false;
  const far = `${Math.round(dist)} m`, of = `${to.label} ${far.length} ${innerWidth}`;
  const name = el.querySelector("b")!, small = el.querySelector("small")!;
  if (name.textContent !== to.label) name.textContent = to.label;
  if (small.textContent !== far) small.textContent = far;
  let size = tagSize.get(el);
  if (size?.of !== of) tagSize.set(el, (size = { of, w: el.offsetWidth, h: el.offsetHeight }));
  // Held well above the gate, its bottom edge on the point, so the opening stays clear.
  wp.set(to.x, to.y + 9, to.z).project(camera);
  // Behind the camera, project() mirrors the point: flip it so the arrow points the right way.
  const behind = wp.z > 1;
  let x = (behind ? -wp.x : wp.x) * 0.5 + 0.5, y = (behind ? wp.y : -wp.y) * 0.5 + 0.5;
  // The margin keeps the whole tag on the screen, whatever its width.
  const w = innerWidth, h = innerHeight, mx = Math.max(16, w * 0.05) + size.w / 2, my = Math.max(16, h * 0.05) + size.h / 2;
  let px = x * w, py = y * h;
  const edge = behind || px < mx || px > w - mx || py < my || py > h - my;
  if (edge) {
    // Push the point out along its line from the middle until it sits on the margin.
    const dx = px - w / 2, dy = py - h / 2, s = Math.min((w / 2 - mx) / Math.max(1e-6, Math.abs(dx)), (h / 2 - my) / Math.max(1e-6, Math.abs(dy)));
    px = w / 2 + dx * s, py = h / 2 + dy * s;
    el.style.setProperty("--arrow", `${Math.atan2(dy, dx)}rad`);
  }
  el.classList.toggle("edge", edge);
  el.style.transform = `translate(${Math.round(px)}px, ${Math.round(py)}px) translate(-50%, ${edge ? "-50%" : "-100%"})`;
}

function feed(text: string, hot = false) {
  const li = document.createElement("li");
  li.textContent = text;
  if (hot) li.className = "hot";
  const ul = $("feed");
  ul.prepend(li);
  while (ul.children.length > 5) ul.lastChild!.remove();
  setTimeout(() => li.classList.add("old"), 5000);
}

function banner(text: string) {
  const b = $("banner");
  b.textContent = text;
  b.classList.remove("show");
  void b.offsetWidth;
  b.classList.add("show");
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The mission's line in the top bar, and its tooltip. */
function objective(game: Game): [string, string] {
  if (game.mode === "ffa") {
    const top = Math.max(0, ...game.players().map((p) => p.score));
    return [`you ${game.you().score} · top ${top} · to ${FFA_SCORE}`, `Every player for themselves. First to ${FFA_SCORE} downs, or the most when the clock runs out.`];
  }
  if (game.mode === "teams") {
    return [`ours ${game.teamScore("ours")} · theirs ${game.teamScore("theirs")} · to ${TEAM_SCORE}`, `You're ${game.you().team}. First side to ${TEAM_SCORE} downs, or the most when the clock runs out. The guards fight both.`];
  }
  const o = game.objective, merged = `${game.cleared.filter(Boolean).length} / ${game.cleared.length} merged`;
  if (o.kind === "carry") {
    // Carrying it: how far to HEAD. Not yet: how far to the commit.
    const you = game.you(), to = o.carried && o.by === you.id ? game.map.spawn : o, d = Math.round(Math.hypot(to.x - you.x, to.z - you.z));
    return [o.carried && o.by === you.id ? `carrying the commit · ${d} m to HEAD` : o.carried ? `${game.soldiers[o.by]?.name ?? "someone"} has the commit` : `the commit is ${d} m off`, "Bring the commit (the orange diamond) back to HEAD, the dashed ring where you started. Go down and you drop it."];
  }
  if (o.kind === "defend") {
    return [`main ${clock(Math.max(0, o.seconds - o.held))} · overrun ${Math.round((o.overrun / OVERRUN) * 100)}%`, "Hold main, the dashed ring where you started, until the clock runs down. Guards standing in it overwrite it."];
  }
  return [merged, "Down every guard in a compound to merge its folder. Merge them all to win."];
}

/** A prompt's key, or the pad's button for it. */
const key = (k: string, action: string) => (onPad() ? btn(action) : k);
/** A set piece's prompt ("Space · jump") names its key; on a pad it names the button. */
const promptFor = (p: string) => p.replace(/^(Space|Shift|F)(?= ·)/, (k) => key(k, k === "Space" ? "jump" : k === "Shift" ? "roll" : "use"));
function hud(game: Game, aimingAt: Block | null, asked: string | null) {
  const you = game.you();
  $("hp").style.width = `${(you.hp / you.maxHp) * 100}%`;
  $("hp").classList.toggle("low", you.hp < 35);
  $("shield").style.width = `${(you.shield / Math.max(1, you.maxShield)) * 100}%`;
  $("shield-bar").classList.toggle("down", you.shield <= 0);
  $("shield-bar").classList.toggle("charging", you.shield > 0 && you.shield < you.maxShield && you.shieldT >= SHIELD_DELAY);
  if (game.mode) {
    // A battle has no reflog to spend: what you've downed, and how often you've gone down.
    put("lives", `${you.score} · ${you.deaths}`);
    $("lives").title = "Players you've downed · times you went down";
  } else put("lives", "●".repeat(game.lives) + "○".repeat(Math.max(0, 3 - game.lives)));
  const [line, tip] = objective(game);
  put("progress", line);
  $("progress").title = tip;
  // A battle won on downs counts down.
  put("clock", clock(game.mode && game.mode !== "coop" ? Math.max(0, BATTLE_SECONDS - game.time) : game.time));
  const ride = game.vehicles.find((v) => v.id === you.vehicle), near = !ride && you.alive ? game.boardable(you) : null;
  put("stance", game.mode && !you.alive ? "down: back in a moment" : ride ? `${vehicleName(ride.kind)} ${Math.ceil((ride.hp / ride.maxHp) * 100)}%${ride.kind === "roadster" ? ` · thrust ${Math.round(ride.fuel * 100)}%` : ""}` : you.burn > 0 ? "on fire: roll!" : you.chute ? "parachute" : you.reload > 0 ? "reloading" : you.prone ? "prone" : you.crouch ? "crouched" : "");
  $("stance").classList.toggle("hot", you.burn > 0 || (!!ride && ride.hp < ride.maxHp * 0.3));
  // High enough up with nothing under you, Space opens the parachute (and cuts it again).
  const high = !ride && you.alive && !you.grounded && you.y - game.ground(you.x, you.z, Infinity) > CHUTE_MIN;
  const useKey = key("F", "use"), up = key("Space", "jump");
  put("prompt", asked ? promptFor(asked) : near ? `${useKey} · get in the ${vehicleName(near.kind)}` : ride ? `${useKey} · get out${ride.kind === "heli" ? ` · ${up} up · ${key("C", "crouch")} down · ${key("right click", "scope")} rockets` : ` · hold ${up} for thrusters`}` : high ? `${up} · ${you.chute ? "cut away" : "parachute"}` : "");
  // Kills, and what the next streak brings.
  const next = STREAKS.find((st) => st.kills > game.kills);
  put("kills", next ? `${game.kills}/${next.kills} kills` : `${game.kills} kills`);
  $("kills").title = next ? `A ${vehicleName(next.kind)} at ${next.kills} kills` : "";
  const role = game.role ? ROLES[game.role].name : "", after = game.nextRole ? ROLES[game.nextRole].name : "";
  put("role", after ? `${role} · next life: ${after}` : role);
  $("role").title = "N picks your role for your next life";
  // What you carry: the magazine and what's left in all. In a vehicle, its guns. Every one is
  // git, so a row is its drawing and the command without "git".
  const row = (w: WeaponId) => `${weaponIcon(w)}<code>${WEAPONS[w].cmd.replace(/^git /, "")}</code>`;
  if (ride) {
    const spec = VEHICLES[ride.kind];
    put("weapons", `<li class="on"><kbd title="click">L</kbd>${row(spec.gun)}<span>∞</span></li>` +
      (spec.rockets ? `<li class="on"><kbd title="right click">R</kbd>${row(spec.rockets)}<span>∞</span></li>` : ""), true);
  } else {
    put("weapons", you.kit.map((w, i) => {
      const a = you.ammo[w], l = you.loaded[w];
      return `<li class="${w === you.weapon ? "on" : ""}${a === 0 ? " out" : ""}" title="${WEAPONS[w].cmd}"><kbd>${KEYS[i] ? keyLabel(KEYS[i]) : ""}</kbd>${row(w)}<span>${l}<small>/${a < 0 ? "∞" : a}</small></span></li>`;
    }).join(""), true);
  }
  // The crosshair rings round while a magazine goes in.
  const c = $("crosshair");
  c.classList.toggle("reloading", you.reload > 0);
  c.style.setProperty("--reload", `${you.reload > 0 ? 1 - you.reload / WEAPONS[you.weapon].reload : 0}`);
  // What's under the crosshair, and how much of it is left.
  put("target", aimingAt ? `${aimingAt.path} · ${aimingAt.lines.toLocaleString()} lines` : "");
}

function results(game: Game) {
  pause(false);
  document.exitPointerLock?.();
  turn();
  // Its buttons are ready once this has filled the form in.
  queueMicrotask(() => land($("next").hidden ? $("again").hidden ? $("back") : $("again") : $("next")));
  if (game.mode && game.mode !== "coop") {
    const you = game.you(), mine = game.mode === "teams" ? game.winner === you.team : game.winner === you.name;
    $("results-title").textContent = !game.winner ? "A draw." : mine ? "Merged." : `${game.winner} merged.`;
    $("results").dataset.mood = mine ? "won" : "lost";
    $("results-body").textContent = `${game.mode === "teams" ? `Ours ${game.teamScore("ours")}, theirs ${game.teamScore("theirs")}. ` : ""}You downed ${you.score} and went down ${you.deaths}. The next round starts in ${NEXT_ROUND} seconds.`;
    drawTally($("results-tally"), [["Downed", you.score], ["Went down", you.deaths], ...(game.mode === "teams" ? [["Ours : theirs", `${game.teamScore("ours")} : ${game.teamScore("theirs")}`] as [string, string]] : [])]);
    $("results").hidden = false;
    return;
  }
  const won = game.status === "won";
  const o = game.objective, spare = game.mode ? "side by side" : `${game.lives} reflog ${game.lives === 1 ? "entry" : "entries"} to spare`;
  $("results-title").textContent = won ? "Merged." : "Merge failed.";
  $("results").dataset.mood = won ? "won" : "lost";
  $("results-body").textContent = won
    ? o.kind === "carry" ? `The commit made it to HEAD in ${clock(game.time)}, with ${spare}.`
      : o.kind === "defend" && o.held >= o.seconds ? `main held for ${clock(o.held)}, with ${spare}.`
      : `Every conflict in ${current!.repo.name} resolved in ${clock(game.time)}, with ${spare}.`
    : o.kind === "defend" && o.overrun >= OVERRUN ? `main was overwritten after ${clock(o.held)}.`
    : `Out of reflog. ${game.cleared.filter(Boolean).length} of ${game.cleared.length} folders merged in ${clock(game.time)}.`;
  if (game.mode) $("results-body").textContent += ` The next round starts in ${NEXT_ROUND} seconds.`;
  const you = game.you();
  drawTally($("results-tally"), [["Downed", you.score], ["Went down", you.deaths], ["Folders merged", `${game.cleared.filter(Boolean).length} of ${game.cleared.length}`], ["Time", clock(game.time)]]);
  // Command's last word on the chapter.
  const ch = game.mode ? null : CAMPAIGN[chapterOf(current!.def.id)];
  if (ch) $("results-body").textContent += ` ${won ? ch.debrief.won : ch.debrief.lost}`;
  if (won && !game.mode) {
    const got = addWin(wins, winKey(current!.def.id, current!.repo.name));
    wins = got.wins, store.set("wins", wins);
    void achieve("first-win");
    if (got.head) void achieve("new-head");
    if (got.head) $("results-body").textContent += ` Unlocked a head: ${got.head.name.toLowerCase()}.`;
    showCampaign();
  }
  // On the climb, a win leads on to the next chapter.
  const next = won && !game.mode ? nextChapter(current!.def.id) : null;
  $("next").hidden = !next;
  if (next) $("next").textContent = `Next: ${next.title}`, $("next").onclick = () => launch(levelById(next.level));
  else if (won && !game.mode && chapterOf(current!.def.id) === CAMPAIGN.length - 1) {
    $("results-body").textContent += " That's the top of the climb.";
    // The end of the campaign: Command's newsreel, then the credits roll, with the outtakes.
    $("next").hidden = false, $("next").textContent = "Roll the newsreel", $("next").onclick = () => playFilm("newsreel", null, true);
  }
  drawRoles();
  $("results").hidden = false;
}

/* ---------------- sound ---------------- */

/** A sound through the cog's effects settings: loudness, effects on or off, and the piece switched off. */
const sfx = (piece: string, v: Voice, vol = 1, pan = 0, inHead = false) => play(v, vol * volumeOf(ctl, "sfx", piece), pan, inHead);

function sound(game: Game, e: GameEvent) {
  const you = game.you(), me = game.me;
  const at = (x: number, z: number) => place(x - you.x, z - you.z, look.yaw);
  if (e.kind === "fire") {
    const s = game.soldiers[e.id]!, { vol, pan } = at(s.x, s.z);
    sfx("guns", VOICES[e.weapon], vol, pan);
  } else if (e.kind === "boom") {
    const { vol, pan } = at(e.x, e.z);
    sfx("blasts", FIELD.boom, vol, pan);
  } else if (e.kind === "razed") {
    const { vol, pan } = at(e.x, e.z);
    sfx("blasts", FIELD.raze, vol, pan);
  } else if (e.kind === "pickup") e.id === me && sfx("pickups", FIELD.pickup);
  else if (e.kind === "hit" && e.target === me) sfx(e.shield ? "shield" : "hits", e.shield ? FIELD.shieldHit : FIELD.hurt);
  else if (e.kind === "shield" && e.id === me) sfx("shield", e.state === "broke" ? FIELD.shieldBroke : e.state === "charging" ? FIELD.shieldCharge : FIELD.shieldFull);
  else if (e.kind === "hit" && e.by === me) sfx("hits", FIELD.hitmark);
  else if (e.kind === "down") {
    if (e.by === me && e.id !== me) sfx("hits", FIELD.kill);
    const s = game.soldiers[e.id]!, { vol, pan } = at(s.x, s.z);
    sfx("hits", FIELD.down, vol, pan);
  }
}

/* ---------------- loop ---------------- */

let last = performance.now();
/** The pad's scope button was down last frame, so letting go ends the zoom (the mouse owns it otherwise). */
let padScoping = false, padBoard = false;
/** What the pad gives the game while a menu has it: nothing. */
const IDLE: PadState = { connected: false, left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, held: new Set(), pressed: new Set(), raw: [] };
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  // The menus read the pad first. It is polled for the game either way, so the press that shut a menu isn't also a jump.
  const inMenu = padMenu.step(now), polled = pad.poll();
  if (film.beat) { if (polled.raw.length && !inMenu) filmSkip = true; return filmFrame(dt); }
  if (!current) return;
  const { game, world, director, net, take } = current;
  if (take && polled.raw.length && !inMenu) return toMenu();
  // On your own a pause holds the level where it is, under the menu.
  if (paused && !net) return void auto.tick(performance.now());
  const you = game.you(), me = game.me;
  // A set piece watched again: the camera behind you looks where the take has you looking.
  if (take) look.yaw = you.yaw, look.pitch = -0.05;
  // A finger's drag on the view turns the camera; its taps are the keys' one-shots.
  const turn = touch.look();
  look.yaw += turn.yaw * ctl.touch * ctl.touchX, look.pitch = Math.max(-1.2, Math.min(1.0, look.pitch + turn.pitch * ctl.touch * ctl.touchY * ctl.lookY * (ctl.invertY ? -1 : 1)));
  if (touch.tap.delete("jump")) jump = true, prone = false;
  if (touch.tap.delete("roll")) roll = true;
  if (touch.tap.delete("reload")) reload = true;
  if (touch.tap.delete("next")) cycle(1);
  if (touch.tap.delete("scope")) stepScope();
  if (touch.tap.delete("leave")) return toMenu();
  // A pad: the right stick turns the view (slower down the scope, as the mouse is), its buttons are the keys' one-shots.
  const gp = inMenu || loading ? IDLE : polled;
  if (gp.connected) {
    const k = 2.6 * dt * Math.min(1, cam.fov / 64);
    look.yaw -= gp.right.x * k * ctl.lookX;
    look.pitch = Math.max(-1.2, Math.min(1.0, look.pitch - gp.right.y * k * ctl.lookY * (ctl.invertY ? -1 : 1)));
    if (gp.pressed.has("jump")) jump = true, prone = false;
    if (gp.pressed.has("roll")) roll = true, scopeLevel = 0;
    if (gp.pressed.has("reload")) reload = true;
    if (gp.pressed.has("use")) use = true;
    if (gp.pressed.has("prone")) prone = !prone;
    if (gp.pressed.has("crouch")) prone = false;
    if (gp.pressed.has("nextGun")) cycle(1);
    if (gp.pressed.has("prevGun")) cycle(-1);
    if (gp.pressed.has("scope")) zoom = true, stepScope();
    else if (padScoping && !gp.held.has("scope")) zoom = false;
  }
  padScoping = gp.held.has("scope");
  // Back holds up a battle's scoreboard, as Tab does.
  const showing = !!net && gp.connected && pad.down().includes(PAD_BACK);
  if (showing !== padBoard) $("board").hidden = !(padBoard = showing);
  placeCamera(game, dt);
  frameShot(director.stage.shot);
  const aim = aimPoint(game, world);
  aimRange = Math.hypot(aim.point.x - you.x, aim.point.y - (you.y + 1.4), aim.point.z - you.z);
  const crouch = keys.has("KeyC") || keys.has("ControlLeft") || touch.crouch || gp.held.has("crouch");
  // A pad's trigger holds an automatic gun and clicks anything else.
  const padFire = WEAPONS[you.weapon].auto ? gp.held.has("fire") : gp.pressed.has("fire");
  const firing = (fire && document.pointerLockElement === canvas) || touch.fire || padFire || shoot;
  const input: Input = {
    forward: (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0) || touch.forward || -gp.left.y,
    right: (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0) || touch.right || gp.left.x,
    yaw: look.yaw,
    pitch: look.pitch,
    jump, roll, crouch, prone,
    reload, use, up: keys.has("Space") || touch.up || gp.held.has("jump"), down: crouch,
    // Q and E lean out while held (both at once cancel); let go of the mouse and Q leaves a battle instead.
    lean: document.pointerLockElement === canvas ? (keys.has("KeyE") ? 1 : 0) - (keys.has("KeyQ") ? 1 : 0) : (gp.held.has("leanRight") ? 1 : 0) - (gp.held.has("leanLeft") ? 1 : 0),
    // Right click held works a helicopter's rockets; on foot the scope is a toggle that steps in and out.
    scope: you.vehicle >= 0 ? zoom : scopeLevel > 0,
    fire: firing,
    aim: { x: aim.point.x, y: aim.point.y, z: aim.point.z },
    weapon: pick,
  };
  // What the player has done so far, for the tutorial: each flag stays true once it is.
  did.look ||= Math.abs(look.yaw - did.yaw) > 0.35; did.move ||= !!(input.forward || input.right);
  did.scope ||= scopeLevel > 0; did.fire ||= firing; did.swap ||= you.weapon !== did.weapon;
  // Automatic guns fire while held; everything else once per click or tap.
  if (!WEAPONS[you.weapon].auto && firing && you.vehicle < 0) fire = touch.fire = false;
  jump = roll = reload = use = shoot = false, pick = undefined;
  shake *= Math.exp(-dt * 9);
  let events: GameEvent[];
  if (net) {
    // A battle: your soldier moves now, the world says what happened; a roster change re-dresses everyone.
    net.battle.input(net.mirror.frame(dt, input), now, net.mirror.acked);
    events = net.mirror.take();
    if (net.roster !== net.mirror.roster) showLooks(net);
    if (!$("board").hidden) board(game, net);
  } else if (take) events = rollTake(take, dt);
  else {
    // A set piece can hold some of your input and slow the game down.
    events = game.step(dt * director.scale, director.steer(input));
    director.step(dt, events);
    seen(director);
  }
  if (!net) for (const cue of director.cues) sfx("setpieces", FIELD[cue], 1, 0, cue === "ring");
  for (const e of events) {
    sound(game, e);
    world.event(game, e);
    if (e.kind === "fire" && e.id === me) {
      // Recoil: the aim kicks up (less crouched, least prone) and a heavy gun shakes the view.
      const w = WEAPONS[e.weapon], k = you.prone ? 0.35 : you.crouch ? 0.65 : 1;
      look.pitch = Math.min(1.0, look.pitch + w.kick * k * (0.7 + Math.random() * 0.6));
      look.yaw += (Math.random() - 0.5) * w.kick * k * 0.5;
      shake = Math.max(shake, w.kick * 2.5);
      if (missAt === Infinity && w.damage > 0) missAt = game.time + Math.min(1, w.life) + 0.1;
    } else if (e.kind === "boom") {
      shake = Math.max(shake, Math.min(0.6, e.r * 0.1) * Math.max(0, 1 - Math.hypot(e.x - you.x, e.z - you.z) / 40));
    } else if (e.kind === "razed") {
      if (e.by === me) feed(`deleted ${e.path} (${e.lines.toLocaleString()} lines)`);
    } else if (e.kind === "hit" && e.by === me && e.target !== me) {
      mark(e.head ? "head" : "hit"), buzz(0.35, 0.6, 60);
      if (e.head) feed("headshot");
    }
    if (e.kind === "down" && e.by === me && e.id !== me) mark("kill"), buzz(0.8, 0.5, 140);
    if (e.kind === "boom" || e.kind === "razed" || e.kind === "fire" || (e.kind === "hit" && e.by === me && e.target !== me)) continue;
    const name = (id: number) => game.soldiers[id]?.name ?? "someone";
    if (e.kind === "down" && e.id === me) feed(e.by !== me && !game.soldiers[e.by]?.brain && game.mode ? `${name(e.by)} resolved you` : "you went down", true);
    else if (e.kind === "down") feed(e.by === me || !game.mode ? `resolved ${name(e.id)}` : `${name(e.by)} resolved ${name(e.id)}`);
    else if (e.kind === "respawn") e.id === me && banner(game.mode ? "git reflog: back in" : `git reflog · ${e.lives} left`);
    else if (e.kind === "joined" || e.kind === "left") feed(`${name(e.id)} ${e.kind === "joined" ? "joined" : "left"}`);
    else if (e.kind === "cleared") {
      const c = game.map.compounds[e.compound]!;
      banner(`${c.folder} merged`);
      feed(`merged ${c.folder}: crates in the yard`);
    } else if (e.kind === "pickup") e.id === me && feed(e.item === "health" ? "health crate: +40 hp" : e.item === "ammo" ? "ammo crate" : `found git reset --hard (${keyLabel(KEYS[game.you().kit.indexOf("reset")] ?? "")})`, e.item === "reset");
    else if (e.kind === "blamed") feed(`blamed ${game.soldiers[e.id]!.name}`);
    else if (e.kind === "reverted") feed(`reverted ${game.soldiers[e.id]!.name}`);
    else if (e.kind === "objective") banner(e.text), feed(e.text, true);
    else if (e.kind === "streak") banner(`${e.kills} kills: ${vehicleName(e.vehicle)} inbound`), feed(`${vehicleName(e.vehicle)} dropping in beside you · ${key("F", "use")} to get in`, true);
    else if (e.kind === "chute") e.id === me && feed(e.open ? "parachute open" : "cut away");
    else if (e.kind === "wrecked") feed(`${vehicleName(e.vehicle)} wrecked`, true);
    else if (e.kind === "hit" && e.target === me) {
      hitFrom(game, e.by), buzz(0.9, 0.3, 160);
      // A hit knocks you out of the scope.
      scopeLevel = 0;
      if (!e.shield) $("hud").classList.add("hurt"), setTimeout(() => $("hud").classList.remove("hurt"), 120);
    } else if (e.kind === "shield" && e.id === me && e.state === "broke") feed("shield down", true);
  }
  if (events.some((e) => e.kind === "hit" && e.by === me && e.target !== me)) missAt = Infinity;
  else if (game.time > missAt) buzz(0, 0.25, 40), missAt = Infinity;
  world.sync(game, dt * director.scale);
  world.stage(director.stage, game.time, dt);
  hud(game, aim.block, director.stage.prompt);
  cinema(director.stage);
  waypoints(game, director.markers);
  renderer.render(world.scene, camera);
  auto.tick(performance.now());
  // A set piece watched again goes back to the menu once it has played (the extraction's win is only the take's).
  if (take?.done) return toMenu();
  // Once per ending: a battle's can arrive between frames, with a snapshot.
  if (game.status !== "playing" && !director.holding && !current.ended) current.ended = true, results(game);
}
requestAnimationFrame(frame);

// In dev, the running game is on the page for poking at from the console: `__recon.current.game`.
if (import.meta.env.DEV) Object.assign(window, { __recon: { get current() { return current; }, get paused() { return paused; }, look, cam, stepScope, renderer, film, filmFrame } });

// The page's commands (@rustybuns/util/commands): WebMCP tools for an agent in the browser, window.__commands for a
// harness, and the Cmd/Ctrl+K palette for a person. Unlike __recon they ship in every build. No corner button: the
// gun list and the touch fire button hold the bottom-right.
const numArg = (a: unknown, k: string) => { const v = arg(a, k); return typeof v === "number" && Number.isFinite(v) ? v : undefined; };
const playing = () => {
  if (!current) throw new Error("not in a level: recon_start one first (recon_levels lists them)");
  return current;
};
const reconState = () => {
  if (!current) return { menu: true, role: me.role, wins: wins.length, tutorial: coach.state() };
  const { game, def, net } = current, you = game.you();
  return {
    tutorial: coach.state(), level: def.id, repo: `${current.repo.name}@${current.repo.ref}`, status: game.status, time: Math.round(game.time), lives: game.lives, battle: net ? game.mode : null,
    objective: game.objective, scope: scopeLevel, look: { yaw: +look.yaw.toFixed(3), pitch: +look.pitch.toFixed(3) },
    you: { hp: Math.round(you.hp), shield: Math.round(you.shield), alive: you.alive, weapon: you.weapon, loaded: you.loaded[you.weapon], ammo: you.ammo[you.weapon], kit: you.kit,
      pos: { x: +you.x.toFixed(2), y: +you.y.toFixed(2), z: +you.z.toFixed(2) }, vehicle: you.vehicle, prone: you.prone, role: game.role },
  };
};
/** A one-frame press, as the keys make one: the next frame reads it and lets go. */
const press = (fn: () => void) => () => { playing(); pause(false); fn(); };
/**
 * A level timed under a stress scene: running, turning and a blast every half second for five seconds, the frames counted
 * from when it starts to draw. Over budget is a 95th percentile past 18 ms (a missed beat at 60 a second), a single frame
 * past 45 ms (a hitch you feel), or the picture dropping a quality tier to keep up.
 */
const FRAME_MS = 18, HITCH_MS = 45;
async function timeLevel(def: LevelDef) {
  const tier = auto.quality, gaps: number[] = [];
  start(def);
  const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
  for (let i = 0; i < 20; i++) await frame();
  let was = await frame(), blast = was;
  const end = was + 5000;
  keys.add("KeyW");
  while (was < end && current) {
    const now = await frame();
    gaps.push(now - was), was = now, look.yaw += 0.02;
    if (now > blast) blast = now + 500, current.world.event(current.game, { kind: "boom", x: current.game.you().x + Math.sin(look.yaw) * -12, y: current.game.you().y + 1, z: current.game.you().z - Math.cos(look.yaw) * 12, r: 3 });
  }
  keys.delete("KeyW");
  gaps.sort((a, b) => a - b);
  const at = (q: number) => +(gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * q))] ?? Infinity).toFixed(1);
  const row = { level: def.id, frames: gaps.length, median: at(0.5), p95: at(0.95), worst: at(1), tier: auto.quality };
  return { ...row, over: row.p95 > FRAME_MS || row.worst > HITCH_MS || row.tier !== tier };
}
addCommands([
  // The "?" panel's words (the lede, the touch line, the key list) and the coach card's steps.
  howToPlay("recon", () => {
    const at = (sel: string) => wordsOf(document.querySelector(`#about ${sel}`)), steps = coach.steps();
    return { goal: at(".lede"), desktop: at("dl.keys:not(.pad-keys)"), phone: at(".touch-hint"), first: `Pick the first open level on the menu. Then ${steps[0]?.title.toLowerCase()}: ${steps[0]?.say ?? ""}`, steps };
  }),
  { name: "recon_state", title: "Look at the fight", group: "Level", description: "The level, status, lives, objective, scope step, look angles and your soldier (hp, shield, gun, rounds, kit, position); on the menu, your role and wins.",
    annotations: { readOnlyHint: true }, execute: reconState },
  { name: "recon_levels", title: "List the levels", group: "Level", description: "The campaign's chapters in order: level id, title, and whether it is open yet.",
    annotations: { readOnlyHint: true }, execute: () => { const open = opened(wins); return CAMPAIGN.map((ch, i) => ({ level: ch.level, title: ch.title, name: levelById(ch.level).name, open: i < open })); } },
  { name: "recon_start", title: "Start a level", group: "Level", ask: "level id", description: "Start an open chapter's level on your own by its id (recon_levels). Answers with the new state.",
    inputSchema: { type: "object", properties: { level: { type: "string" } }, required: ["level"] },
    execute: (a) => {
      const id = arg(a, "level"), open = opened(wins), at = CAMPAIGN.findIndex((ch) => ch.level === id);
      if (at < 0) throw new Error(`no level "${String(id)}": ${CAMPAIGN.map((ch) => ch.level).join(", ")}`);
      if (at >= open) throw new Error(`${CAMPAIGN[at]!.title} is locked: win ${CAMPAIGN[at - 1]!.title} first`);
      if (current?.net) throw new Error("in a battle: recon_menu leaves it first");
      start(levelById(CAMPAIGN[at]!.level));
      return reconState();
    } },
  { name: "recon_restart", title: "Restart the level", group: "Level", description: "Start this level again from the top; the fight so far is lost.",
    annotations: { destructiveHint: true }, execute: () => { const c = playing(); if (c.net) throw new Error("a battle can't be restarted"); start(c.def); return reconState(); } },
  { name: "recon_pause", title: "Pause or go on", group: "Level", keys: "Esc", description: "Hold the level under the pause menu (resume, restart, settings, quit), or go on. A battle goes on without you.",
    execute: () => { playing(); pause(!paused); return { paused }; } },
  { name: "recon_budget", title: "Time the frames", group: "Level", palette: false, description: `Plays a level (or, with none named, all of them, locked ones too) under a stress scene for five seconds each and times its frames. Fails when one is over budget: a 95th percentile past ${FRAME_MS} ms, a frame past ${HITCH_MS} ms, or a dropped quality tier.`,
    inputSchema: { type: "object", properties: { level: { type: "string", enum: LEVELS.map((l) => l.id) } } },
    execute: async (a) => {
      const id = arg(a, "level"), rows = [];
      if (current?.net) throw new Error("in a battle: recon_menu leaves it first");
      const defs = CAMPAIGN.map((ch) => levelById(ch.level)).filter((l) => id === undefined || l.id === id);
      if (!defs.length) throw new Error(`no level "${String(id)}"`);
      for (const def of defs) rows.push(await timeLevel(def));
      toMenu();
      const over = rows.filter((r) => r.over);
      if (over.length) throw new Error(`over the frame budget: ${over.map((r) => `${r.level} (p95 ${r.p95} ms, worst ${r.worst} ms, ${r.tier})`).join(", ")}`);
      return rows;
    } },
  { name: "recon_menu", title: "Back to the menu", group: "Level", description: "Leave the level (or the battle) for the menu; the fight so far is lost.",
    annotations: { destructiveHint: true }, execute: () => { playing(); toMenu(); } },
  { name: "recon_role", title: "Pick a role", group: "Level", ask: "role", description: `Your role for the next level or respawn: ${ROLE_ORDER.join(", ")}.`,
    inputSchema: { type: "object", properties: { role: { type: "string", enum: [...ROLE_ORDER] } }, required: ["role"] },
    execute: (a) => { const r = arg(a, "role"); if (!isRole(r)) throw new Error(`no role "${String(r)}": ${ROLE_ORDER.join(", ")}`); pickRole(r); return { role: me.role }; } },
  { name: "recon_look", palette: false, title: "Turn to look", group: "Aim", description: "Set the view's yaw and pitch in radians (pitch -1.2 down to 1.0 up); either can be left out. Answers with the look and the camera.",
    inputSchema: { type: "object", properties: { yaw: { type: "number" }, pitch: { type: "number" } } },
    execute: (a) => {
      const yaw = numArg(a, "yaw"), pitch = numArg(a, "pitch");
      if (yaw !== undefined) look.yaw = yaw;
      if (pitch !== undefined) look.pitch = Math.max(-1.2, Math.min(1.0, pitch));
      return { look: { ...look }, cam: { ...cam } };
    } },
  { name: "recon_camera", title: "Where the camera is", group: "Aim", description: "The camera over your shoulder: position, height, how far back, field of view.", palette: false,
    annotations: { readOnlyHint: true }, execute: () => ({ ...cam }) },
  { name: "recon_scope", title: "Step the scope", group: "Aim", keys: "Right click", description: "With rebase in hand, step the scope in, further, then out again. Answers with the step (0 is out).",
    execute: () => { playing(); stepScope(); return { scope: scopeLevel }; } },
  { name: "recon_fire", title: "Fire once", group: "Act", keys: "Click", description: "One shot (or one round of an automatic) at whatever the crosshair is on, next frame.", execute: press(() => (shoot = true)) },
  { name: "recon_weapon", title: "Pick a gun", group: "Act", ask: "weapon", description: "Take one of your kit's guns in hand by id (recon_state's you.kit).",
    inputSchema: { type: "object", properties: { weapon: { type: "string" } }, required: ["weapon"] },
    execute: (a) => {
      const w = arg(a, "weapon"), kit = playing().game.you().kit, got = kit.find((k) => k === w);
      if (!got) throw new Error(`not in your kit: ${kit.join(", ")}`);
      pick = got, scopeLevel = 0;
      return { weapon: got, cmd: WEAPONS[got].cmd };
    } },
  { name: "recon_next_gun", title: "Next gun", group: "Act", keys: "Wheel", description: "Swap to your next gun with rounds left.", execute: press(() => cycle(1)) },
  { name: "recon_reload", title: "Reload", group: "Act", keys: "R", description: "Put a fresh magazine in.", execute: press(() => (reload = true)) },
  { name: "recon_use", title: "Use", group: "Act", keys: "F", description: "Get in or out of a vehicle beside you, or open or cut away a parachute.", execute: press(() => (use = true)) },
  { name: "recon_jump", title: "Jump", group: "Move", keys: "Space", description: "Jump (and get up off the ground).", execute: press(() => (jump = true, prone = false)) },
  { name: "recon_roll", title: "Dive-roll", group: "Move", keys: "Shift", description: "Dive-roll the way you are moving, out of the scope.", execute: press(() => (roll = true, scopeLevel = 0)) },
  { name: "recon_prone", title: "Go prone or get up", group: "Move", keys: "Z", description: "Drop flat, or get up again.", execute: () => { playing(); prone = !prone; return { prone }; } },
]);
mountPalette();
landMenu();

// `?scene=<name>&t=<seconds>` (@rustybuns/util/director) plays one of the film's scenes, held at second t: the credits,
// the newsreel's footage, or an outtake's frame (`bun run probe git-recon "/?scene=credits&t=18" --shot out.png`).
{
  const link = sceneLink(location.search);
  if (link) playFilm(link.name, link.t);
}

// `?menu=a | b | c` picks how a changed key's reset tag sits on the Controls sheet (styles.css, round 24 of #6407):
// a tab on the key's bottom edge, a stub in a lane under it, or tape inside it (c, the default).
{
  const take = new URLSearchParams(location.search).get("menu");
  document.documentElement.dataset.menu = take === "a" || take === "b" || take === "c" ? take : "c";
}

// `?screen=loadout | settings | won | lost` opens that menu screen straight away (a won or lost one with a sample
// round's numbers), so the menus can be looked at without playing a round: `bun run manual` and the menus climb's
// shots (#3575) use it.
{
  const screen = new URLSearchParams(location.search).get("screen");
  if (screen === "loadout") {
    document.querySelector<HTMLDetailsElement>(".more")?.setAttribute("open", "");
    $("builds").scrollIntoView({ block: "center" });
  } else if (screen === "settings") document.querySelector<HTMLButtonElement>(".gc-cog")?.click();
  else if (screen === "won" || screen === "lost") {
    const won = screen === "won";
    $("menu").hidden = true;
    $("results-title").textContent = won ? "Merged." : "Merge failed.";
    $("results-body").textContent = won ? "Every conflict in rustybuns resolved in 6:42, with 2 reflog entries to spare." : "Out of reflog. 5 of 9 folders merged in 4:10.";
    $("results").dataset.mood = won ? "won" : "lost";
    drawTally($("results-tally"), [["Downed", won ? 14 : 6], ["Went down", won ? 2 : 4], ["Folders merged", won ? "9 of 9" : "5 of 9"], ["Time", won ? "6:42" : "4:10"]]);
    drawRoles();
    $("results").hidden = false;
  }
}
