// The page: draws the world (game.ts), reads the pointer and arrow keys, and holds the menu with the eqosys account chip
// and the Qollab party. `window.starterGame` is the harness: `state()` says what is on screen, so an agent (bun run probe)
// asks the game instead of reading screenshots. Keep it in step when the game grows.
import { H, W, advance, basketAt, better, newClock, newWorld, start, type World } from "./game.ts";
import { APP, accountChip, canSignIn, finishSignIn, loadProgress, login, party, saveProgress, type PartyMember, type Progress } from "./eqosys.ts";
import { addCommands, howToPlay } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";
import { bool, check, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { drawScene, type Scene } from "./scene.ts";
import copy from "../content/first-screen.json";
import place from "../content/world.json";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("stage"), ctx = canvas.getContext("2d")!;
canvas.width = W; canvas.height = H;

const world: World = newWorld(Date.now() >>> 0), clock = newClock();
const scene: Scene = place;
let aim = W / 2;
const keys = new Set<string>();

/** What the party says: its code, who is in, and the room and seat once the host starts. `host` is this page having made it;
 *  `ready` is this player's Ready, which the host's Start waits on (eqosys's party rule: everyone ready). */
const crew = { code: "", members: [] as PartyMember[], room: "", seat: -1, note: "", host: false, ready: false, invite: "" };

/** The invite link (Invite copies it): this page's address (its canonical one, when the page names it) with the party's code, and the invite key eqosys gave this member
 *  (`invite`, when the party's rules let them hand one out), the party link eqosys's door checks. No account token is in it. */
function inviteLink(): string {
  const u = new URL(document.querySelector<HTMLLinkElement>("link[rel=canonical]")?.href ?? location.origin + location.pathname);
  u.searchParams.set("party", crew.code);
  if (crew.invite) u.searchParams.set("invite", crew.invite);
  return u.toString();
}
/** The party an invite link carries (`?party=`, `?invite=`), read off the page's address. Sign-in brings the address back with the player. */
function invitedTo(): { code: string; key?: string } | null {
  const q = new URLSearchParams(location.search), code = q.get("party")?.trim().toUpperCase().match(/^[A-Z0-9]{4,12}$/)?.[0];
  const key = q.get("invite")?.match(/^[\w-]{1,64}$/)?.[0];
  return code ? { code, ...(key && { key }) } : null;
}
/** The party an invite link in the address asks this page into (read once sign-in has put the address back): until they
 *  sign in, signing in is its only next step. */
let invited: ReturnType<typeof invitedTo> = null;

/** The party this browser is in, kept so that leaving and coming back (a closed tab, the Library's Play) sits the player in it
 *  again: its code, the invite key and whether this page made it. Forgotten once the party is gone or turns them away. */
const KEPT = `${APP}.party`;
const Kept = obj({ code: str(12), key: opt(str(64)), host: bool(false) });
function keptParty(): Of<typeof Kept> | null {
  try { return check(Kept, JSON.parse(localStorage.getItem(KEPT) ?? "null")) ?? null; } catch { return null; }
}
function keepParty() {
  try {
    if (crew.code) localStorage.setItem(KEPT, JSON.stringify({ code: crew.code, ...(crew.invite && { key: crew.invite }), host: crew.host }));
    else localStorage.removeItem(KEPT);
  } catch { /* private window: this visit only */ }
}

/** The player's progress, kept on their eqosys account once signed in (eqosys.ts `saveProgress`), so it follows them to
 *  another device. `saved` is when eqosys last took it (0: not this visit). */
const progress: Progress & { saved: number } = { best: 0, rounds: 0, saved: 0 };
/** A round ended: count it, and keep it on the account when signed in. */
async function keep() {
  const ok = await saveProgress({ best: progress.best, rounds: progress.rounds });
  if (ok) progress.saved = Date.now();
}
/** Signed in (on load or just now): bring the account's progress back, keeping the better of it and this visit's. */
async function bringBack() {
  const got = await loadProgress();
  if (!got) return;
  const best = better(progress.best, got.best), ahead = best !== got.best || progress.rounds > got.rounds;
  progress.best = best; progress.rounds = Math.max(progress.rounds, got.rounds);
  if (ahead) await keep();
  menu();
}

// Input: the pointer steers, and so do the arrow keys.
const steer = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); aim = ((e.clientX - r.left) / r.width) * W; };
// A finger that taps without sliding sends no move, so the press steers too.
canvas.addEventListener("pointerdown", steer);
canvas.addEventListener("pointermove", steer);
document.addEventListener("keydown", (e) => keys.add(e.key));
// Let go of an arrow and the basket stops where it is.
document.addEventListener("keyup", (e) => { if (keys.delete(e.key) && /^Arrow(Left|Right)$/.test(e.key)) aim = world.x; });

addEventListener("hashchange", () => menu());

function play() { start(world); clock.clear(); aim = W / 2; menu(); }

function menu() {
  // #look: the place with the menu out of the way, for the World panel of whoever is making the game.
  $("menu").hidden = world.phase === "play" || location.hash === "#look";
  $("title").textContent = world.phase === "over" ? copy.score.replace("{score}", String(world.score)) : copy.title;
  $("best").textContent = progress.best ? `Best ${progress.best}` : "";
  $("play").textContent = world.phase === "over" ? copy.again : copy.play;
  $("crew").textContent = crew.members.map((m) => `${m.name}${m.host ? " (host)" : m.ready ? " (ready)" : ""}`).join(", ");
  $("code").textContent = crew.code ? `Party ${crew.code}${crew.room ? `, seat ${crew.seat + 1}` : ""}` : "";
  const waiting = !!crew.code && !crew.room;
  // Nothing else to say: what to do next in the party.
  $("note").textContent = crew.note || (!waiting ? "" : crew.host ? (crew.members.length > 1 && crew.members.every((m) => m.host || m.ready) ? copy.allReady : copy.hostNext) : crew.ready ? copy.readyNext : copy.guestNext);
  // The host starts once the others are ready; the others press Ready. A refusal (someone not ready yet) shows in the note.
  $("start").hidden = !waiting || !crew.host;
  $("ready").hidden = !waiting || crew.host;
  $("ready").setAttribute("aria-pressed", String(crew.ready));
  $("invite").hidden = $("leave").hidden = !crew.code;
  // In a party already: making or joining another isn't the next step, so only the party's own buttons show.
  // Invited and not signed in yet: Sign in is the one next step.
  $("make").hidden = $("join").hidden = !!crew.code || (!!invited && !login());
}

function draw() {
  // The part of a step since the last one: things are drawn where they are now, so a fast screen shows every frame moving.
  const since = clock.owed;
  drawScene(ctx, scene, W, H);
  ctx.fillStyle = "#ffd166";
  for (const s of world.stars) { ctx.beginPath(); ctx.arc(s.x, s.y + s.vy * since, 8, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = "#4cc9f0"; ctx.fillRect(basketAt(world, since, aim) - 35, H - 32, 70, 14);
  ctx.fillStyle = "#e6edf3"; ctx.font = "16px system-ui"; ctx.fillText(String(world.score), 12, 24);
  ctx.fillStyle = "#f4a261";
  for (let i = 0; i < world.lives; i++) ctx.fillRect(W - 24 - i * 18, 12, 12, 12);
  // In a party's room, who is playing along.
  if (crew.room) { ctx.fillStyle = "#e6edf3"; ctx.textAlign = "center"; ctx.fillText(names().join(" · "), W / 2, 24); ctx.textAlign = "start"; }
}

const names = () => crew.members.map((m) => m.name);

let last = performance.now();
function frame(now: number) {
  const dt = (now - last) / 1000;
  last = now;
  if (keys.has("ArrowLeft")) aim = world.x - 60;
  if (keys.has("ArrowRight")) aim = world.x + 60;
  const was = world.phase;
  advance(world, clock, dt, aim);
  if (was !== world.phase) {
    if (world.phase === "over") { progress.rounds++; progress.best = better(progress.best, world.score); void keep(); }
    menu();
  }
  draw();
  requestAnimationFrame(frame);
}

// The party: make one (its code to hand out) or join one by code or by an invite link; the host's Start seats everyone.
// Answers the join, for an invite link once the player is signed in.
let refused = "";
function wireParty() {
  const p = party();
  const joinBy = (code: string, key?: string, host = false) => { crew.code = code; crew.host = host; crew.ready = false; p.join(code, key); keepParty(); menu(); };
  p.onRules((m) => { crew.invite = m.invite ?? ""; keepParty(); });
  // Someone joined or pressed Ready: a refusal from before ("waiting for ...") is out of date.
  p.onMembers((m) => { crew.members = m; if (crew.note === refused) crew.note = ""; menu(); });
  p.onStart((s) => { crew.room = s.room; crew.seat = s.seat; play(); });
  p.onGone((why) => { crew.note = why; crew.code = crew.invite = ""; crew.members = []; crew.host = crew.ready = false; keepParty(); menu(); });
  p.onRefused((why) => {
    crew.note = refused = why;
    // Coming back to a party that won't have them (it ended): forget it, so the page offers Make and Join again.
    if (!crew.members.length) { crew.code = crew.invite = ""; crew.host = false; keepParty(); }
    menu();
  });
  $("make").addEventListener("click", async () => {
    const code = await p.make();
    if (!code) { crew.note = login() ? "eqosys didn't make a party just now." : "Sign in to make a party."; return menu(); }
    crew.code = code; crew.host = true; p.join(code); keepParty(); menu();
  });
  $<HTMLFormElement>("join").addEventListener("submit", (e) => {
    e.preventDefault();
    const code = $<HTMLInputElement>("joincode").value.trim().toUpperCase();
    if (code) joinBy(code);
  });
  $("invite").addEventListener("click", async () => {
    const link = inviteLink();
    const copied = await navigator.clipboard?.writeText(link).then(() => true, () => false);
    crew.note = copied ? copy.inviteCopied : `Your invite link: ${link}`;
    menu();
  });
  $("ready").addEventListener("click", () => { crew.ready = !crew.ready; p.ready(crew.ready); menu(); });
  $("start").addEventListener("click", () => p.start());
  // Out of the party (and its room): the page forgets it, so coming back doesn't sit them in it again.
  $("leave").addEventListener("click", () => { p.leave(); crew.code = crew.invite = crew.room = crew.note = ""; crew.members = []; crew.seat = -1; crew.host = crew.ready = false; keepParty(); menu(); });
  return joinBy;
}

async function boot() {
  const back = await finishSignIn();
  if (back?.error) crew.note = back.error;
  // Opened from an invite link: signed in (now or once they sign in), straight into that party, no code to type.
  // Or come back to the party this browser was in.
  invited = invitedTo();
  const kept = keptParty(), link = invited ?? kept;
  let joinBy: ReturnType<typeof wireParty> | undefined;
  const takeLink = () => { if (link && joinBy && crew.code !== link.code) { crew.note = ""; joinBy(link.code, link.key, !invited && !!kept?.host); } };
  accountChip($("account"), { onSignIn: () => { menu(); void bringBack(); takeLink(); }, onSignOut: () => menu() });
  if (login()) void bringBack();
  $("party").hidden = !canSignIn();
  joinBy = wireParty();
  if (login()) takeLink();
  else if (invited && canSignIn()) crew.note = copy.inviteSignIn;
  $("play").addEventListener("click", play);
  menu();
  requestAnimationFrame(frame);
}

declare global { interface Window { starterGame: typeof harness } }
/** The harness (scripts/probe.ts HANDLES): what is on screen, and the moves a test or an agent makes. */
const harness = {
  state: () => ({
    phase: world.phase, score: world.score, lives: world.lives, t: Math.round(world.t * 10) / 10, x: Math.round(world.x), stars: world.stars.length,
    place: { hour: scene.hour ?? null, things: scene.things.map((t) => t.kind) },
    signedIn: !!login(), progress: { ...progress },
    party: crew.code ? { code: crew.code, members: crew.members.length, names: names(), host: crew.host, ready: crew.ready, room: crew.room || null, seat: crew.seat >= 0 ? crew.seat : null, link: inviteLink() } : null,
  }),
  start: () => play(),
  /** Steer the basket to `x` (0..400). */
  aim: (x: number) => { aim = x; },
};
window.starterGame = harness;

// The page's commands (@rustybuns/util/commands): WebMCP tools for an agent in the browser, window.__commands for a
// probe or a test (bun run probe starter-game / --cmd starter_game_how_to_play), and the Cmd/Ctrl+K palette. Their
// prefix is renamed with the game (bun run new-game). how_to_play reads the menu's own words, so they never drift.
const PREFIX = "starter_game";
const words = (id: string) => $(id).textContent?.trim() ?? "";
addCommands([
  howToPlay(PREFIX, () => ({ goal: words("goal"), desktop: words("desktop"), phone: words("phone"), first: `Press ${words("play")}.` })),
  { name: `${PREFIX}_start`, title: "Start a round", group: "Play", description: "Start a new round (the Play button). Answers with the state.", execute: () => { play(); return harness.state(); } },
  { name: `${PREFIX}_state`, title: "Look at the round", group: "Play", description: "The round now: phase (menu, play, over), score, lives, seconds in, the basket's x (0..400), stars falling, the place (its hour, what stands in it), the eqosys sign-in, the progress kept on the account (best, rounds), and the party.",
    annotations: { readOnlyHint: true }, execute: () => harness.state() },
]);
mountPalette();

void boot();
