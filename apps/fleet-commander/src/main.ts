// The page: the bridge. It runs the sim at a fixed tick, draws it (view/scene.ts), and turns clicks and keys into
// orders: pick wings or ships, mark a Lumidian ship, call a play, set how hard and the formation, order the flagship to
// broadside or rake. `window.fleetCommander` is the harness (scripts/probe.ts HANDLES): state() says what is on the
// table, and its moves play the game without a mouse.
import { Plus, Package, ArrowDownToLine, ArrowUpToLine, ChevronsDown, ChevronsUp, Star, Check, Crosshair, Eye, Sparkles, Megaphone, PenLine, LogOut, Layers, Shield, Swords, Scale, Triangle, Rows3, Shuffle, Flame, Magnet, Anchor, Target, Split, Rocket, CircleDashed, Footprints, Flag, Telescope, RadioTower, Thermometer, NotebookPen, ArrowLeft, CircleHelp, Hourglass, House, ListOrdered, Map as MapIcon, MoveRight, Orbit, Navigation, Pause, PlaneLanding, PlaneTakeoff, Radio, Route, Ship as ShipGlyph, ShieldHalf, ShieldOff, Timer, Warehouse, HandGrab, Turtle, Zap, type IconNode } from "lucide";
import { addCommands, howToPlay } from "@rustybuns/util/commands";
import { field } from "@rustybuns/util/guard";
import { mountPalette } from "@rustybuns/util/palette";
import { esc } from "@rustybuns/util";
import { accountChip, finishSignIn } from "./eqosys.ts";
import { careerAt, SYSTEM_FILM, CRAFT_NAME, POWER_NAME, RANKS, RIVAL_CAPTAIN, SHIP_NAME, type Role } from "./names.ts";
import { BOARD, COMMS_LAG, DT, FOCUS, HULL, LAYER, PUSH, PUSHES, QUEUE_MAX, TENDER, YARD, alive, board, builds, callTender, cancelWing, queueWing, sees, yardRoles, flagship, layerName, onDeck, shiftLayer, ship, spooling, step, usePower, wing, boardable, zoneGlow, type Doctrine, type Formation, type Power, type Push, type Ship, type Wing, type WingOrder, type World } from "./sim/world.ts";
import { PLAYS, courier, landsAt, radioLag, playById, send, wingsOf, type PlayId, type PlayTarget } from "./sim/plays.ts";
import { autoCommander, brains } from "./sim/ai.ts";
import { armada, quick } from "./sim/scenarios.ts";
import { LEVELS, startLevel } from "./sim/levels.ts";
import { PING, SENSORS_COST, eyes, fitSensors, ping, theater, theaterBrains } from "./sim/theater.ts";
import { Bridge, reachRings, shipAt as anyShipAt, type Look, type Overlay } from "./view/scene.ts";
import { loadSheet } from "./view/ship-sheet.ts";
import { Minimap, mapBounds } from "./view/minimap.ts";
import { Watch, type MomentKind } from "./cinema/moments.ts";
import { setPiece } from "./cinema/setpiece.ts";
import { makeSound } from "./sound/sound.ts";
import { mountStory } from "./story/mount.ts";
import { dressOf, personOf, wardrobe } from "./story/wardrobe.ts";
import { coreBars, drawTakedown } from "./view/takedown.ts";
import { control, dress, icon, label, mountTips, put, retip, tip } from "./view/hud.ts";
import { goalLine } from "./view/goal.ts";
import { arranged, lifted, moveRow, mountRoster } from "./view/roster.ts";
import { brainsFor, drawOver, mountChase, type Chasing } from "./chase/page.ts";
import { PHASE, phaseOf } from "./chase/phases.ts";
import { CORE } from "./chase/campaign.ts";
import { HAND_KEYS, MAX_ARMS, Card, armsFrom, callCard, fresh, handCards, routesOn, thinRoute, trimToTarget, type Arm } from "./sim/playbook.ts";
import { ARM_COLOR, keepCard, loadBook, showTable, sketchList, tableState, testCard, thumb } from "./view/table.ts";
import { CANCEL_PX, HOLD_MS, alongLine, crossedWings, endOf, orderGoal, type Pt } from "./view/drag.ts";
import { PLAY_ICON, allOpen, clearLevel, cleared, earnCard, openNow, opener, playKey, setAllOpen } from "./view/earned.ts";
import { newOn, type Open } from "./sim/earned.ts";
import { groundBrain } from "./sim/ground.ts";
import { alkatra, makeCall, racked, strikers, theirCaptain, type CallId } from "./sim/alkatra.ts";
import { callRoutes, coverLines, mountCallPanel } from "./view/calls.ts";
import { suggest, turns, type Call, type Turn } from "./sim/huddle.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const params = new URLSearchParams(location.search);

const canvas = $<HTMLCanvasElement>("stage");
const bridge = new Bridge(canvas, 7);
void loadSheet(bridge.renderer);
const sound = makeSound();
const minimap = new Minimap($<HTMLCanvasElement>("minimap"));

/** The brains a battle runs: the theater adds its sensors, mines and strongpoints in front of the usual ones. */
const brainsOf = (w: World) => (w.call ? CALL_BRAINS : null) ?? brainsFor(w) ?? (w.field ? theaterBrains : brains);
/** In the theater you only see (and so only click) the Liberation ships your sensors have. */
const visible = (w: World, side: "navy" | "rim", id: number) => side === "navy" || sees(w, "navy", id);
/** Every enemy hull and wing in sight, for the view; undefined when nothing is hidden. */
const inSight = (w: World) => w.field?.sees.navy ?? (w.ground?.hidden.navy.size ? new Set([...w.ships, ...w.wings].flatMap((o) => (o.side === "rim" && sees(w, "navy", o.id) ? [o.id] : []))) : undefined);
const shipAt = (w: World, x: number, z: number, slop: number) => {
  const s = anyShipAt(w, x, z, slop);
  return s && visible(w, s.side, s.id) ? s : undefined;
};
/** Click slop: 14 pixels on screen, in table units at that point, so a tiny hull far off grabs as easily as a near one. */
const slopAt = (x: number, z: number) => bridge.unitsPerPixel(canvas.clientHeight, { x, z }) * 14;
/** A point on a wing: by one of its craft, or by its middle (a wing in a wide line has gaps between its craft). */
const onWing = (g: Wing, x: number, z: number, slop: number) => Math.hypot(g.x - x, g.z - z) < slop * 2 || alive(g).some((c) => Math.hypot(c.x - x, c.z - z) < slop * 2);

type Screen = "menu" | "battle" | "sector" | "report" | "levels" | "table";
const ui = {
  screen: "menu" as Screen,
  w: null as World | null,
  kind: "quick" as "quick" | "armada" | "campaign" | "theater" | "level" | "alkatra",
  /** The level being fought (an index into LEVELS), when `kind` is "level". */
  level: 0,
  /** The plays your keys and buttons can call this battle: the ones won, and what a level lends (sim/earned.ts). */
  open: openNow() as Open,
  seed: 1,
  sel: new Set<number>(),
  target: 0,
  /** Only the harness pauses (probe shots); a player can't (taste call T2: real-time, no pause). */
  paused: false,
  /** The camera rides the flagship (T8): where it sits from the ship. Panning moves the offset, F resets it. */
  ride: { dx: 700, dz: 100, on: true },
  /** Drawing a play on the table: the pen (P) and the stroke being drawn, and the group the last stroke joined. */
  pen: false,
  stroke: null as { x: number; z: number }[] | null,
  drawGroup: 0,
  /** The last drawn attack: on a phone (no Shift), a route onto the same ship within 10 s is another arm of it. */
  lastDraw: { t: -99, target: 0 },
  speed: 1,
  acc: 0,
  banner: { text: "", until: 0 },
  /** Routes drawn onto a ship in this battle, for the debrief to keep as cards. */
  sketches: [] as { group: number; arms: Arm[] }[],
  /** The card in the hand whose lines are shown on the marked ship. */
  ghost: "",
  hudAt: 0,
  fogAt: 0,
  /** A play or card pressed and waiting for the ship it goes on (a drag or a tap onto one gives it). */
  aim: null as { k: "play"; id: PlayId; name: string } | { k: "card"; id: string; name: string } | null,
  /** How hard the next order goes at it (#6866): every order you give carries it. */
  push: "steady" as Push,
  /** The huddle (#7707): the play-call sheet open now (its three calls, why it opened, when it closes), the turns
   *  waiting for it (a story scene holds them), and the turns this battle has had. */
  huddle: null as { calls: Call[]; why: string; until: number } | null,
  huddleWaits: [] as string[],
  huddleSeen: new Set<Turn>(),
};

// ---------------------------------------------------------------- battles

/** A big map (`World.scale`) opens further out, so the first look takes in more of it. */
const bigK = (w: World) => 1 + (w.scale.spread - 1) * 0.1;
/** Where the riding camera sits from the flagship: ahead of it, less so on a tall screen. F comes back here. */
const rideHome = (w: World) => ({ dx: (innerHeight > innerWidth ? 350 : 700) * bigK(w), dz: 100 * bigK(w), on: true });

function startBattle(w: World, kind: typeof ui.kind) {
  ui.w = w; ui.kind = kind; ui.sel.clear(); ui.target = 0; ui.paused = false; ui.acc = 0; ui.aim = null; gesture = null;
  closeHuddle(); ui.huddleWaits = []; ui.huddleSeen = new Set();
  // The lessons are flat: their Lumidian keeps every wing level. Everywhere else it flies the layers as you can.
  if (kind !== "level") w.layers = true;
  const book = loadBook();
  w.hand = handCards(book); ui.sketches = []; ui.ghost = "";
  if (book.defense) w.defense = { ...w.defense, navy: book.defense };
  bridge.reset();
  const fl = flagship(w)!;
  // A tall screen sees less across: pull back and keep the flagship in frame.
  const tall = innerHeight > innerWidth;
  ui.ride = rideHome(w); ui.stroke = null; ui.drawGroup = 0; ui.lastDraw = { t: -99, target: 0 };
  bridge.view.x = fl.x + ui.ride.dx; bridge.view.z = fl.z + ui.ride.dz; bridge.view.dist = (w.mode === "armada" ? 3600 : 2600) * (tall ? 1.5 : 1) * bigK(w);
  bridge.view.tilt = 0.95; bridge.view.yaw = 0;
  // Every battle has the minimap (the theater's fog and all, or the planet and both fleets).
  document.body.classList.add("mapped");
  document.body.classList.toggle("theater", !!w.field);
  document.body.classList.toggle("calling", !!w.call);
  // The theater is a top-down RTS table: a free camera over the whole system, not one riding the flagship.
  if (w.field) { ui.ride.on = false; bridge.view.tilt = 1.15; bridge.view.x = fl.x + (tall ? 700 : 1600); bridge.view.z = fl.z; bridge.view.dist = 5200 * (tall ? 1.4 : 1); }
  // Alkatra: your two launching carriers and her fill the view, as ships. Nothing is picked, so no controls show.
  if (w.call) { const her = ship(w, w.call.prey)!, deck = ship(w, w.call.decks[0])!; ui.ride.on = false; bridge.view.tilt = 0.85; bridge.view.x = (deck.x + her.x) / 2 - (tall ? 1200 : 500); bridge.view.z = tall ? 0 : 500; bridge.view.dist = clampDist(tall ? 18500 : 10500); bridge.setLook("cinema"); if (tall) bridge.view.yaw = Math.PI / 2; }
  show("battle");
  // Your wings start selected, so a first play works at once.
  if (w.call) { ui.sel.clear(); return; }
  if (w.mode === "flagship") for (const g of wingsOf(w, fl.id)) ui.sel.add(g.id);
  // A level with no wings aboard: the ship is what you fly.
  if (w.mode === "flagship" && !ui.sel.size) ui.sel.add(fl.id);
  else for (const s of w.ships) if (s.side === "navy" && s.auto) ui.sel.add(s.id);
  const first = w.ships.find((s) => s.side === "rim" && s.kind === "carrier" && visible(w, s.side, s.id)) ?? w.ships.find((s) => s.side === "rim" && visible(w, s.side, s.id));
  if (first) ui.target = first.id;
  ui.open = openNow(kind === "level" ? LEVELS[ui.level].id : undefined);
  buildPlays();
  buildHand(w);
  flash(w.field ? (touchMode ? "The board is dark. Tap the Scobs, then the black." : "The board is dark. Send the Scobs (3).") : w.mode === "armada" ? "Your captains wait for orders." : `Over ${w.planet.name}. Call a play.`);
  cores = new Map(w.ships.map((s) => [s.id, coreMarks(s)]));
  coreSeen = { arrived: false, lost: false };
  watch = new Watch(w);
  if (kind === "alkatra") { flash("Read their cover, then make your call."); story.beats(["alkatra"]); return; }
  if (kind !== "level") setTimeout(() => ui.w === w && !w.t && story.warm(), 600);
  // Your career: you are dressed for your step, and its first battle opens on its scene (CAREER in src/names.ts).
  if (kind === "campaign") { const system = chase.state()?.system ?? 0, step = careerAt(system), film = SYSTEM_FILM[system]; story.dressed = { "cast.commander": step.person }; story.beats([step.scene, ...(film ? [film] : [])]); }
  // The Core is "The Last Breath" (scenes/last-breath-*.json): why you came, and the corner, before its line; the white
  // flag as the Vox's own ship is in reach. The battle and the end of it come from `battleBeats`.
  if (kind === "campaign" && chase.state()?.system === CORE) {
    if (phaseOf(w)?.id === "line") story.beats(["last-breath-1", "last-breath-2"]);
    if (phaseOf(w)?.id === "anchorage") story.beats(["last-breath-3"]);
  }
  // Before an anchorage, its captain hails you; a battle with a carrier in it opens on her launch.
  if (phaseOf(w)?.id === "anchorage") story.beat("hail", { "Lumidian captain": RIVAL_CAPTAIN[chase.state()?.system ?? 0] }, { "cast.captain": `cast.${w.rimTemper}` });
  if (w.ships.some((s) => s.side === "rim" && s.kind === "carrier")) story.beat("launch-reveal");
  // The bridge at its orders (scenes/orders-*.json): the Chase's line opens on what a line is for, and a battle no
  // other scene opened on opens at battle stations. A lesson stays on its lesson.
  if (kind !== "level") { if (phaseOf(w)?.id === "line") story.beat("orders-line"); story.beat("orders-open"); }
  // A Chase phase opens on the huddle, once its scenes have played.
  const ph = kind === "campaign" ? phaseOf(w) : undefined;
  if (ph) ui.huddleWaits.push(`${PHASE[ph.id].name} opens.`);
}

// ---------------------------------------------------------------- the huddle (#7707)

const TURN_WHY: Record<Turn, string> = { launch: "Their wave is off the deck.", shields: "Their shields are down." };
/** How long the sheet stays up: the battle runs on under it (taste call T2, no pause). */
const HUDDLE_MS = 6000;

/** Open the play-call sheet: three plays the officers suggest from the read, each its card and one line. */
function openHuddle(why: string) {
  const w = ui.w; if (!w) return;
  const calls = suggest(w, "navy", { can: (id) => ui.open.plays.has(id), mark: ui.target });
  if (!calls.length) return;
  ui.huddle = { calls, why, until: performance.now() + HUDDLE_MS };
  const el = $("huddle");
  el.innerHTML = `<p class="why">${esc(why)}</p>` + calls.map((c, i) => {
    const p = playById(c.play);
    return `<button type="button" class="call" data-call="${i}" ${tip(p.name, p.steps, String(i + 1))}>${icon(PLAY_ICON[c.play], 30)}<b>${esc(p.name)}</b><span>${esc(c.line)}</span><kbd aria-hidden="true">${i + 1}</kbd></button>`;
  }).join("") + '<i class="fuse" aria-hidden="true"></i>';
  el.style.setProperty("--fuse", `${HUDDLE_MS}ms`);
  el.hidden = false;
}

function closeHuddle() { ui.huddle = null; const el = document.getElementById("huddle"); if (el) el.hidden = true; }

/** A call picked (its card, or 1 2 3): the play goes out at once on the picked wings, on the ship it names. */
function callHuddle(i: number) {
  const c = ui.huddle?.calls[i]; if (!c) return;
  closeHuddle();
  firePlay(c.play, c.target || ui.target);
}

// ---------------------------------------------------------------- the story's beats in a battle

/** What a Lumidian capital ship had last tick: its drive, its engines, and whether it had jumped. */
const coreMarks = (s: Ship) => ({ drive: !s.core || s.core.drive > 0, engine: !s.core || s.core.engine > 0, jumped: !!s.core?.jumped });
let cores = new Map<number, ReturnType<typeof coreMarks>>();
let coreSeen = { arrived: false, lost: false };
/** What this battle's camera is watching for (src/cinema/moments.ts). */
let watch: Watch | null = null;
/** The battle second a story scene last came up. The films of how a battle stands wait `SPACED` seconds after one: what
 *  they show is still so then, and scene upon scene is a slide show. */
let sceneAt = -99;
const SPACED = 12;
/** A side's big ships: the ones still there, and how many it had. */
const standing = (w: World, side: "navy" | "rim") => { const all = w.ships.filter((s) => s.side === side && s.kind !== "corvette" && s.kind !== "tender"); return { left: all.filter((s) => !s.dead), of: all.length }; };
/** After a tick: the first drive kill, a carrier's engines dying and a capital ship jumping clear each have a scene
 *  (src/story/mount.ts plays each once a run). True if one started, so the battle stops ticking under it. */
function battleBeats(w: World): boolean {
  if (w.call) return false;
  let started = false;
  for (const s of w.ships) {
    if (s.side !== "rim" || !s.core) continue;
    const was = cores.get(s.id) ?? { drive: true, engine: true, jumped: false }, now = coreMarks(s);
    cores.set(s.id, now);
    if (was.drive && !now.drive) started = story.beat("drive-kill") || started;
    if (was.engine && !now.engine && s.kind === "carrier") started = story.beat("cornered-cat") || started;
    if (!was.jumped && now.jumped) started = story.beat("jump-out") || started;
  }
  // The Core: the Director drops in, and the pass ends with the Sovereign gone.
  const k = phaseOf(w)?.core;
  if (k?.arrived && !coreSeen.arrived) started = story.beats(["sovereign-arrives", "core-arrival"]) || started;
  if (k?.lostAt && !coreSeen.lost) started = story.beat("the-pass") || started;
  coreSeen = { arrived: !!k?.arrived, lost: !!k?.lostAt };
  // The bridge at its orders, outside the lessons: their first shields down, our flagship at half hull, our first
  // wing gone. Each plays once a run (a scene already up holds the next until it ends).
  if (ui.kind !== "level") {
    const fl = w.ships.find((s) => s.id === w.flagship && s.side === "navy" && !s.dead);
    if (w.ships.some((s) => s.side === "rim" && s.core && !s.dead && s.shieldMax > 0 && s.shield <= 0)) started = story.beat("orders-shields") || started;
    if (fl && fl.hull <= fl.hullMax / 2) started = story.beat("orders-hurt") || started;
    if (w.wings.some((g) => g.side === "navy" && g.wipedAt > 0)) started = story.beat("orders-wing-lost") || started;
    for (const t of turns(w, ui.huddleSeen)) ui.huddleWaits.push(TURN_WHY[t]);
    // Two lines of battle in range of each other, both firing; and the first of their waves to come through.
    const ours = standing(w, "navy"), theirs = standing(w, "rim");
    const stands = (name: string) => { if (!started && w.t - sceneAt >= SPACED) started = story.beat(name); };
    if (ours.left.length > 2 && theirs.left.length > 1 && phaseOf(w)?.id !== "director" && w.stats.dealt.navy.guns > 0 && w.stats.dealt.rim.guns > 0) stands("lines-meet");
    if (w.waves.some((v) => v.done && v.ships.length > 1)) stands("their-wave");
    // How it stands: your destroyer alone against two or more, or one crippled hull of theirs left and no more coming.
    if (fl?.kind === "destroyer" && ours.left.length === 1 && ours.of > 1 && theirs.left.length > 1) stands("last-stand");
    if (ours.left.length && theirs.left.length === 1 && theirs.of > 2 && theirs.left[0]!.kind !== "station" && boardable(theirs.left[0]!) && w.waves.every((v) => v.done) && !w.outcome) stands("their-last");
  }
  // The story by system (DESIGN.md "The owner's turn (2026-12-09)"), in the chase only: the second system's first
  // destroyer lost by Brann's book, Corvanth's flag captain asking ten seconds in, and the fourth system's first
  // Liberation wing down, when the flag captain makes the right call.
  if (ui.kind === "campaign") {
    const at = chase.state()?.system;
    if (at === 1 && w.ships.some((s) => s.side === "navy" && s.dead)) started = story.beat("byrne-book") || started;
    if (at === 2 && w.t >= 10) started = story.beat("corvanth-question") || started;
    if (at === 3 && w.wings.some((g) => g.side === "rim" && g.wipedAt > 0)) started = story.beat("datrino-right-call") || started;
    // The Vox's flagship: everything, once she is badly hurt, and the last breath if she is sunk (a boarded ship is
    // a prize and has no such end).
    const speaker = at === CORE && phaseOf(w)?.id === "anchorage" ? w.ships.find((s) => s.id === phaseOf(w)?.quarry) : undefined;
    if (speaker && speaker.side === "rim" && !speaker.core?.jumped) {
      if (speaker.dead) started = story.beats(["the-long-run"]) || started;
      else if (speaker.hull < speaker.hullMax * 0.6) started = story.beats(["last-breath-4"]) || started;
    }
  }
  // Nothing written for this tick: the battle's own moments (a ship lost, a mine, sappers) get the camera.
  const m = watch?.see(w, (s) => visible(w, s.side, s.id));
  if (m && !started && ui.kind !== "level" && story.moments && !story.busy) {
    const piece = setPiece(w, m);
    if (piece && story.moment(piece)) { watch?.show(w, m); started = true; }
  }
  if (started) sceneAt = w.t;
  return started;
}

function startTheater(seed = ui.seed) { ui.seed = seed; startBattle(theater(seed), "theater"); }

function startAlkatra(seed = ui.seed) { ui.seed = seed; startBattle(alkatra(seed), "alkatra"); }
function startQuick(seed = ui.seed) { ui.seed = seed; startBattle(quick(seed), "quick"); }
function startArmada(seed = ui.seed) { ui.seed = seed; startBattle(armada(seed), "armada"); }
/** A level: its lesson goes up on the banner as it starts (the list showed it first). */
function playLevel(i: number, seed = ui.seed) {
  const l = LEVELS[i]; if (!l) return;
  ui.seed = seed; ui.level = i;
  startBattle(startLevel(l, seed), "level");
  flash(l.teaches, 10000);
}

/** The keys the level list answers to, in order: one per lesson, as many as `LEVELS` has (#6922). The letters skip
 *  Q W E, A S D and Z X C, which move the view and call plays in battle (#6890), so no key means two things. */
const LEVEL_KEYS = "1234567890RTYUIOPFGHJKLVBNM".slice(0, LEVELS.length);
function drawLevels() {
  const done = cleared();
  $("level-rows").innerHTML = LEVELS.map((l, i) => {
    const stars = [1, 2, 3, 4, 5].map((n) => icon(Star, 12, { class: n <= l.stars ? "on" : "off" })).join("");
    return `<li><button type="button" data-level="${i}" class="${done.has(l.id) ? "cleared" : ""}" ${tip(l.name, l.teaches, LEVEL_KEYS[i])}><span class="n">${done.has(l.id) ? icon(Check, 22) : i + 1}</span><b>${esc(l.name)}</b><span class="stars">${stars}</span><small>${esc(l.teaches.split(/[.:]/)[0])}</small></button></li>`;
  }).join("");
}

function show(s: Screen) {
  ui.screen = s;
  if (s !== "battle") document.body.classList.remove("theater", "mapped", "calling");
  $("hud").hidden = s !== "battle";
  $("menu").hidden = s !== "menu";
  $("sector").hidden = s !== "sector";
  $("report").hidden = s !== "report";
  $("level-list").hidden = s !== "levels";
  $("table").hidden = s !== "table";
  ui.ghost = "";
  if (s === "sector") chase.draw();
  if (s === "levels") drawLevels();
}

function flash(text: string, ms = 4500) { ui.banner = { text, until: performance.now() + ms }; $("banner").textContent = text; $("banner").classList.add("on"); }

function endBattle(w: World) {
  const o = w.outcome!, chased = ui.kind === "campaign" ? chase.ended(w) : "";
  // After the battle, the Commander's next order, over the debrief (a lesson has its own).
  // The Core's last battle ends the chase: the last order, once a run, over the debrief's own.
  const core = ui.kind === "campaign" && chase.state()?.system === CORE, last = core && phaseOf(w)?.id === "director" && story.beat("last-order");
  // First what it looks like out there: won clean, won at the price of a ship, or your flagship gone. The Core has its
  // own film for a win (the-long-run). The chase dies with your flagship, and that has its film too.
  const ours = standing(w, "navy"), gone = w.ships.some((s) => s.id === w.flagship && s.dead), over = gone && chase.state()?.outcome === "lost" && ui.kind === "campaign";
  // A battle can be won and your flagship lost in it: the chase is over all the same.
  if (over) story.beats(["our-end"]);
  else if (!last && ui.kind !== "level" && ui.kind !== "alkatra" && o !== "draw") story.beats(o === "win" ? [...(core ? [] : [ours.left.length < ours.of ? "aftermath-costly" : "aftermath-won"]), "debrief-won"] : gone ? ["aftermath-lost", "debrief-lost"] : ["debrief-lost"]);
  $("report-title").textContent = o === "win" ? "Victory" : o === "loss" ? "Defeat" : "No decision";
  $("report-why").textContent = w.why;
  // A chase's debrief says where your career stands: the rank, and the uniform it wears.
  const career = ui.kind === "campaign";
  $("report-rank").hidden = !career;
  $("report-rank").innerHTML = career ? rankLine(chase.state()?.system ?? 0) : "";
  const d = w.stats.dealt.navy, r = w.stats.dealt.rim;
  const sum = (o: Record<string, number>) => k(Object.values(o).reduce((a, b) => a + b, 0));
  const lost = w.stats.shipsLost;
  const rows: [IconNode, string, string, string][] = [
    [Timer, clock(w.t), "Time", ""],
    [Rocket, `${w.stats.navyCraftLost} / ${w.stats.rimCraftLost}`, "Fighters lost", "Ours / theirs"],
    [ShipGlyph, `${lost.navy} / ${lost.rim}`, "Ships lost", "Ours / theirs"],
    // Taken alive or broken: the debrief says which.
    ...(w.taken.length ? [[HandGrab, String(w.taken.length), "Boarded", w.taken.map((id) => w.ships.find((s) => s.id === id)!.name).join(", ")] as [IconNode, string, string, string]] : []),
    [Swords, sum(d), "Our damage", `Guns ${k(d.guns)}, torpedoes ${k(d.torps)}, fighters ${k(d.craft)}, on the land ${k(d.rake)}`],
    [ShieldHalf, sum(r), "Their damage", `Guns ${k(r.guns)}, torpedoes ${k(r.torps)}, fighters ${k(r.craft)}, mines ${k(r.mines)}`],
    [Crosshair, `${w.stats.torpsHit} / ${w.stats.torpsShot}`, "Torpedoes", "Hit / shot down"],
    [Split, String(w.stats.splits), "Shields split", ""],
  ];
  $("report-stats").innerHTML = rows.map(([glyph, value, name, more]) => `<li tabindex="0" ${tip(name, more)} aria-label="${esc(`${name}: ${value}`)}">${icon(glyph)}<b class="num">${esc(value)}</b></li>`).join("");
  const next = ui.kind === "level" && o === "win" && ui.level + 1 < LEVELS.length;
  // A level won opens what it taught: the new plays come up as cards.
  const won = ui.kind === "level" && o === "win" ? newOn(openNow(), LEVELS[ui.level].id) : [];
  if (ui.kind === "level" && o === "win") clearLevel(LEVELS[ui.level].id);
  $("earned").hidden = !won.length;
  $("earned").innerHTML = won.map((e) => earnCard(e, "new")).join("");
  // Every battle ends here, and the Table is next: its Go button is the battle after.
  sketchList($("sketches"), ui.sketches.map((s) => s.arms));
  $("again").dataset.next = next ? "1" : "";
  if (ui.kind === "campaign") {
    $("report-title").textContent = chased;
    // The chase done and your record clean: the whole line is yours.
    if (chase.state()?.ending?.clean) story.beats(["the-armada"]);
  }
  show("report");
}

/** Your rank at `system` and your uniform there, a swatch of its colours before the words. */
function rankLine(system: number): string {
  const who = personOf(wardrobe, careerAt(system).person), u = who && dressOf(wardrobe, who)?.uniform;
  const swatch = u ? `<span class="swatch" style="background:${u.body};border-color:${u.mark}" aria-hidden="true"></span>` : "";
  return `${swatch}<b>${esc(RANKS[system] ?? RANKS[0])}</b>${u ? `<small>${esc(u.text.split(":")[0]!)}</small>` : ""}`;
}

const k = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

// ---------------------------------------------------------------- the Table and the cards

/** The battle waiting behind the Table after a debrief: the same choice the debrief used to offer. */
function nextBattle(): { label: string; run: () => void } {
  const next = !!$("again").dataset.next;
  if (ui.kind === "level") return { label: next ? `Next: ${LEVELS[ui.level + 1].name}` : "Try again", run: () => playLevel(ui.level + (next ? 1 : 0), 1) };
  if (ui.kind === "campaign") return { label: "Back to the chase", run: () => show("sector") };
  const start = ui.kind === "alkatra" ? startAlkatra : ui.kind === "armada" ? startArmada : ui.kind === "theater" ? startTheater : startQuick;
  return { label: "Again", run: () => start(ui.seed + 1) };
}

function openTable(from: "menu" | "report") {
  const next = from === "report" ? nextBattle() : null;
  show("table");
  story.beat("film-study");
  showTable($("table"), { next, back: () => show(from) });
}

function buildHand(w: World) {
  $("hand").innerHTML = (w.hand ?? []).map((c, i) => `<button type="button" class="play card-play worded" data-card="${esc(c.id)}" ${tip(c.name, "Press it, then drag onto a Lumidian ship (or tap one). The wings hear it in half a second.", HAND_KEYS[i])}>${thumb(c.arms)}${label(c.name)}<kbd aria-hidden="true">${HAND_KEYS[i]}</kbd></button>`).join("");
}

/** Show a card's lines on the marked ship (nothing for ""). */
function ghost(id: string) {
  ui.ghost = id;
  for (const b of document.querySelectorAll<HTMLElement>("#hand [data-card]")) b.classList.toggle("ghost", b.dataset.card === id);
}

/** Call a card from the hand (its id or name) on the marked ship. */
function playCard(which: string) {
  const w = ui.w; if (!w) return;
  const c = w.hand?.find((c) => c.id === which || c.name === which);
  const why = callCard(w, c?.id ?? which, ui.target, ui.push);
  ghost(""); ui.aim = null;
  flash(why || (w.t < w.voiceUntil ? `${c?.name}: now.` : `${c?.name}: on the codeword.`));
}

/** A card pressed (its button or key): it waits for its target, which a drag or a tap onto a Lumidian ship gives.
 *  Pressed again with a ship marked, it goes on that one. */
function pickCard(id: string) {
  const w = ui.w; if (!w) return;
  const c = w.hand?.find((c) => c.id === id); if (!c) return;
  if (ui.aim?.k === "card" && ui.aim.id === id && ship(w, ui.target)) return playCard(id);
  ui.aim = { k: "card", id, name: c.name };
  ghost(id);
  flash(aimLine(w, c.name), 8000);
}

/** What a waiting play or card asks of you. */
const aimLine = (w: World, name: string) => {
  const t = ship(w, ui.target);
  return `${name}: drag onto ${ui.aim?.k === "card" ? "a Lumidian ship" : "a Lumidian ship, one of their wings or a place"}, or tap it.${t && t.side === "rim" && visible(w, t.side, t.id) ? ` Again for the ${t.name}.` : ""} Esc: never mind.`;
};

/** The waiting play goes on `at` (their ship, their wing, or a place); a waiting card only on a ship. */
function fireAim(at: PlayTarget) {
  const a = ui.aim, w = ui.w; if (!a || !w) return;
  const onShip = typeof at === "number" && !!ship(w, at);
  if (onShip) ui.target = at;
  if (a.k === "play") return firePlay(a.id, at);
  if (onShip) playCard(a.id); else flash(`${a.name}: a card goes on a ship.`);
}

/** A route drawn onto a ship, remembered with the roles that flew it. A joined arm goes on the same sketch. */
function remember(t: Ship, route: { x: number; z: number }[], wings: Wing[], group: number) {
  const arms = armsFrom(t, route, wings.map((g) => g.role), layerName(wings[0]?.layer ?? 0));
  if (!arms.length) return;
  const last = ui.sketches.find((s) => s.group === group);
  if (last) last.arms = [...last.arms, ...arms].slice(0, MAX_ARMS);
  else ui.sketches.push({ group, arms });
}

// ---------------------------------------------------------------- selection and orders

// Arrays, not iterator helpers: Safari has those only from iOS 18.4, and a phone below it could not start a battle.
const selWings = (w: World) => [...ui.sel].flatMap((id) => { const g = wing(w, id); return g?.side === "navy" ? [g] : []; });
const selShips = (w: World) => [...ui.sel].flatMap((id) => { const s = ship(w, id); return s?.side === "navy" ? [s] : []; });

/** Step the line deeper or higher, over the radio like any order. */
function callLine(by: -1 | 1) {
  const w = ui.w; if (!w) return;
  send(w, { at: landsAt(w), k: "line", by });
  bark(by < 0 ? "Drop the line." : "Push the line up.");
}

/** A play pressed (its button or key). One that needs a target waits for it, as a card does; again with a ship
 *  marked, it goes on that one. */
function callPlay(id: PlayId) {
  const w = ui.w; if (!w) return;
  const p = playById(id);
  if (!p.needsTarget || (ui.aim?.k === "play" && ui.aim.id === id && ship(w, ui.target))) return firePlay(id);
  ui.aim = { k: "play", id, name: p.name };
  ghost("");
  flash(aimLine(w, p.name), 8000);
}

/** Call a play now with the picked wings (#6866: pick wings, pick a play, pick a target), on `at` if it needs a
 *  target (their ship or wing, or a place; the marked ship when left out), as hard as the how-hard control says. */
function firePlay(id: PlayId, at: PlayTarget = ui.target) {
  const w = ui.w; if (!w) return;
  const p = playById(id);
  ui.aim = null;
  const t = typeof at === "number" ? ship(w, at) : undefined;
  const tw = typeof at === "number" && !t ? wing(w, at) : undefined;
  const foe = tw?.side === "rim" && tw.state === "out" && alive(tw).length ? tw : undefined;
  const place = typeof at === "object" ? at : undefined;
  const ships = w.mode === "armada" ? selShips(w).filter((s) => s.auto) : [];
  if (p.needsTarget && !t && (ships.length || (!foe && !place))) return flash(`${p.name}: drag onto a Lumidian ship${ships.length ? "" : ", one of their wings or a place"}.`);
  const target = !p.needsTarget ? 0 : t?.id ?? foe?.id ?? 0;
  send(w, { at: landsAt(w), k: "play", id, wings: orderWings(w).map((g) => g.id), ships: ships.map((s) => s.id), target, place: p.needsTarget && !target ? place : undefined, fleet: ships.length > 0, push: ui.push });
  const on = !p.needsTarget ? "" : t ? ` on the ${t.name}` : foe ? ` on ${foe.name}` : " to the mark";
  bark(`${p.name}${on}, ${PUSH_WORD[ui.push].toLowerCase()}.`);
}

/** The wings an order goes to: the selected ones, or the flagship's when none is picked. */
const orderWings = (w: World) => { const ws = selWings(w); return ws.length ? ws : wingsOf(w, w.flagship); };

/** You say it on the bridge; the wings hear it when the radio gets it there (at once under Command Voice). */
function bark(line: string) {
  const w = ui.w; if (!w) return;
  flash(w.t >= w.voiceUntil ? `${line} Radio: ${radioLag(w)} s.` : line);
  w.comms.push({ t: w.t, side: "navy", who: "You", say: line });
}

/** What an order at a point means: attack the Liberation ship or wing there, guard ours, or patrol the spot. */
/** One of their wings you can see under a point. */
const foeWingAt = (w: World, x: number, z: number, slop: number) => w.wings.find((g) => g.side === "rim" && g.state === "out" && visible(w, g.side, g.id) && onWing(g, x, z, slop));

function orderFor(w: World, x: number, z: number): WingOrder {
  const slop = slopAt(x, z);
  const s = shipAt(w, x, z, slop);
  const foeWing = foeWingAt(w, x, z, slop);
  if (s && s.side === "rim") return { k: "attack", target: s.id, targetIs: "ship" };
  if (foeWing) return { k: "attack", target: foeWing.id, targetIs: "wing" };
  if (s && s.side === "navy") return { k: "escort", target: s.id, targetIs: "ship" };
  return { k: "patrol", x, z };
}

/** A play you drew: the stroke's points are the route; where it ends is the order (as a right-click there).
 *  `join` (Shift) makes it another arm of the last one: an attack's arms wait for each other at their routes' ends. */
function drawnPlay(stroke: { x: number; z: number }[], join: boolean) {
  const w = ui.w; if (!w || stroke.length < 2) return;
  // Picked ships fly a drawn route too (round a well, to slingshot); with only ships picked, the wings stay put.
  const ships = selShips(w).filter((s) => HULL[s.kind].speed > 0);
  const ws = ships.length && !selWings(w).length ? [] : orderWings(w);
  const end = stroke[stroke.length - 1];
  if (ships.length) {
    const via: { x: number; z: number }[] = [];
    let run = 0;
    for (let i = 1; i < stroke.length - 1; i++) { run += Math.hypot(stroke[i].x - stroke[i - 1].x, stroke[i].z - stroke[i - 1].z); if (run >= 300) { via.push(stroke[i]); run = 0; } }
    ships.forEach((s, i) => { const off = (i - (ships.length - 1) / 2) * 260; s.order = { k: "move", x: end.x + off, z: end.z, via: via.map((p) => ({ x: p.x + off, z: p.z })) }; });
    if (!ws.length) return flash(`${ships.length > 1 ? `${ships.length} ships` : ships[0].name}: by your route.`);
  }
  if (!ws.length) return flash("No wings to fly it.");
  const o = orderFor(w, end.x, end.z);
  // Every 220 units of the stroke is a point to pass. An attack drops the end (the target itself).
  const aimed = o.k === "attack" && o.targetIs === "ship" ? ship(w, o.target) : undefined;
  const pts = aimed ? trimToTarget(thinRoute(stroke), aimed) : [...thinRoute(stroke), end];
  if (aimed) ui.target = aimed.id;
  const onShip = o.k === "attack" && o.targetIs === "ship" ? o.target : 0;
  if (touchMode && onShip && ui.lastDraw.target === onShip && w.t - ui.lastDraw.t < 10) join = true;
  ui.lastDraw = { t: w.t, target: onShip };
  const group = join && ui.drawGroup ? ui.drawGroup : ++w.groupN;
  ui.drawGroup = group;
  if (aimed?.side === "rim") remember(aimed, pts, ws, group);
  send(w, { at: landsAt(w), k: "route", wings: ws.map((g) => g.id), route: pts, end: o, group, push: ui.push });
  const what = o.k === "attack" ? (o.targetIs === "ship" ? `on the ${ship(w, o.target)?.name}` : `on ${wing(w, o.target)?.name}`) : o.k === "escort" ? `to the ${ship(w, o.target)?.name}` : "to that point";
  bark(`${ws.length > 1 ? `${ws.length} wings` : ws[0].name} by your route ${what}${join ? ", a second arm" : ""}.`);
}

/** How hard: what the next order carries, and the picked wings go at what they are doing that hard now. In the Armada it
 *  is the picked destroyers' doctrine. */
function setPush(p: Push) {
  const w = ui.w; if (!w) return;
  ui.push = p;
  const ws = selWings(w);
  for (const g of ws) g.push = p;
  for (const s of selShips(w)) if (s.auto) s.doctrine = PUSH_DOCTRINE[p];
  flash(`${PUSH_WORD[p]}: ${PUSH_MORE[p]}${ws.length ? "" : " The next order carries it."}`);
}
function setFormation(f: Formation) { const w = ui.w; if (w) for (const g of selWings(w)) g.formation = f; }
/** Climb (+1) or dive (-1) the picked wings a layer. */
function setLayers(by: -1 | 1) {
  const w = ui.w; if (!w) return;
  const ws = selWings(w);
  if (!ws.length) return flash("Pick a wing to climb or dive.");
  for (const g of ws) shiftLayer(g, by);
  flash(`${ws.length > 1 ? "Wings" : ws[0].name} ${LAYER_WORD[layerName(ws[0].layer)]}.`);
}

function flagshipOrder(k: "broadside" | "rake" | "hold" | "board") {
  const w = ui.w; if (!w) return;
  const fl = flagship(w); if (!fl) return;
  if (k === "board") {
    const why = board(w, ui.target);
    flash(why || `Shuttles away for the ${ship(w, ui.target)?.name ?? ""}.`);
  } else if (k === "broadside") {
    const t = ship(w, ui.target);
    if (!t) return flash("Broadside: mark a Lumidian ship first.");
    fl.order = { k: "engage", target: t.id, broadside: true };
    flash(`${fl.name}: broadside on the ${t.name}.`);
  } else if (k === "rake") {
    fl.order = { k: "rake" };
    flash(`${fl.name}: raking the base.`);
  } else { fl.order = { k: "hold" }; flash(`${fl.name}: all stop.`); }
}

/** The hunt (#6824): the picked wings (or every wing of the flagship's) off the deck, over the radio. They go up with
 *  the orders they hold: an escort of their ship, which is our line. A play or a drag sent to a wing on deck launches it too. */
function launchOrder() {
  const w = ui.w; if (!w) return;
  const ws = orderWings(w).filter(onDeck);
  if (!ws.length) return flash(w.hunt ? "Nothing on deck." : "Wings launch on their own here.");
  send(w, { at: landsAt(w), k: "launch", wings: ws.map((g) => g.id) });
  bark(`Launch ${ws.length === 1 ? ws[0].name : `${ws.length} wings`}.`);
}

function laneOrder() {
  const w = ui.w; if (!w) return;
  const fr = w.ships.find((s) => s.side === "navy" && s.kind === "frigate" && !s.dead);
  if (!fr) return;
  fr.order = { k: "lane" };
  flash(`${fr.name}: to the lane.`);
}

/** Right-click (or a tap with something picked): the selection does the obvious thing with what is under the pointer. */
function orderAt(x: number, z: number) {
  const w = ui.w; if (!w) return;
  const slop = slopAt(x, z);
  const s = shipAt(w, x, z, slop);
  const ws = selWings(w);
  if (ws.length) { send(w, { at: landsAt(w), k: "route", wings: ws.map((g) => g.id), route: [], end: orderFor(w, x, z), group: 0, push: ui.push }); if (w.t >= w.voiceUntil) flash(`Radio: ${radioLag(w)} s.`); }
  for (const sh of selShips(w)) {
    if (s && s.side === "rim") { sh.order = { k: "engage", target: s.id, broadside: false }; sh.focus = s.id; }
    else if (sh.kind === "frigate" && Math.hypot(x - w.lane.x, z - w.lane.z) < 350) sh.order = { k: "lane" };
    else if (s && s.side === "navy" && s.id !== sh.id) sh.order = { k: "guard", target: s.id };
    else sh.order = { k: "move", x, z };
  }
  if (s && s.side === "rim") ui.target = s.id;
}

/** A sweep across your wings' paths: they form a battle line along it, spread end to end, in screen formation. */
function battleLine(ws: Wing[], a: Pt, b: Pt) {
  const w = ui.w; if (!w || !ws.length) return;
  const spots = alongLine(a, b, ws.length);
  ws.forEach((g, i) => { g.formation = "screen"; send(w, { at: landsAt(w), k: "route", wings: [g.id], route: [], end: { k: "patrol", ...spots[i] }, group: 0, push: ui.push }); });
  ui.sel = new Set(ws.map((g) => g.id));
  bark(`${ws.length > 1 ? `${ws.length} wings` : ws[0].name}: battle line here.`);
}

/** Left-click: pick your own (shift adds), or mark a Lumidian ship. */
function clickAt(x: number, z: number, add: boolean) {
  const w = ui.w; if (!w) return;
  const slop = slopAt(x, z);
  const s = shipAt(w, x, z, slop);
  if (s?.side === "rim") { if (ui.aim) fireAim(s.id); else { ui.target = s.id; flash(`Marked: the ${s.name}.`); } return; }
  // A play waiting for its target takes their wing, or a place: open space with none of yours there.
  const foe = ui.aim?.k === "play" ? foeWingAt(w, x, z, slop) : undefined;
  if (foe) return fireAim(foe.id);
  const g = w.wings.find((g) => g.side === "navy" && g.state === "out" && onWing(g, x, z, slop));
  const pick = g?.id ?? s?.id;
  if (!pick) { if (ui.aim?.k === "play") fireAim({ x, z }); else if (!add && touchMode && ui.sel.size) orderAt(x, z); else if (!add) ui.sel.clear(); return; }
  if (!add) ui.sel.clear();
  if (ui.sel.has(pick) && add) ui.sel.delete(pick); else ui.sel.add(pick);
}

function selectIndex(i: number, add: boolean) {
  const w = ui.w; if (!w) return;
  const list = rosterList(w);
  const it = list[i]; if (!it) return;
  if (!add) ui.sel.clear();
  ui.sel.add(it.id);
}

/** The roster's order: in a quick battle the flagship, the Anchor interdictor and the wings; in the Armada, the destroyers first.
 *  Rows you dragged keep the place you gave them, and the number keys follow (#6865). */
function rosterList(w: World): { id: number; kind: "ship" | "wing" }[] { return arranged(w, rosterBase(w)); }
function rosterBase(w: World): { id: number; kind: "ship" | "wing" }[] {
  const fl = flagship(w);
  const ships = w.ships.filter((s) => s.side === "navy").sort((a, b) => Number(b.auto) - Number(a.auto) || a.id - b.id);
  const wings = w.call ? strikers(w) : fl ? wingsOf(w, fl.id) : [];
  if (w.mode === "armada") return [...ships.filter((s) => s.auto).map((s) => ({ id: s.id, kind: "ship" as const })), ...wings.map((g) => ({ id: g.id, kind: "wing" as const }))];
  // The theater: your other hulls (the second destroyer, the sensor ship) come first, then the wings.
  if (w.field) return [...ships.filter((s) => s.id !== w.flagship && s.kind !== "frigate").map((s) => ({ id: s.id, kind: "ship" as const })), ...wings.map((g) => ({ id: g.id, kind: "wing" as const }))];
  return wings.map((g) => ({ id: g.id, kind: "wing" as const }));
}

/** Pick everything of yours inside a box on screen (a left-drag in the theater). Ships and wings both. */
function boxSelect(x1: number, y1: number, x2: number, y2: number, add: boolean) {
  const w = ui.w; if (!w) return;
  const r = canvas.getBoundingClientRect();
  const [ax, bx, ay, by] = [Math.min(x1, x2), Math.max(x1, x2), Math.min(y1, y2), Math.max(y1, y2)];
  const inside = (x: number, z: number) => { const p = bridge.toScreen(x, z, r.width, r.height); return p.on && p.x >= ax && p.x <= bx && p.y >= ay && p.y <= by; };
  const got = [
    ...w.ships.filter((s) => s.side === "navy" && !s.dead && inside(s.x, s.z)).map((s) => s.id),
    ...w.wings.filter((g) => g.side === "navy" && g.state === "out" && alive(g).some((c) => inside(c.x, c.z))).map((g) => g.id),
  ];
  if (!add) ui.sel.clear();
  for (const id of got) ui.sel.add(id);
  if (got.length) flash(`${got.length} picked.`);
}

function doPing() {
  const w = ui.w; if (!w) return;
  const why = ping(w);
  flash(why || "Ping. The Liberation heard it.");
}

/** Call a tender in through the lane (⇧T), and say so or why not. */
function tenderCall() {
  const w = ui.w; if (!w) return;
  const why = callTender(w, "navy");
  if (why) flash(why);
}

function buySensors() {
  const w = ui.w; if (!w) return;
  flash(fitSensors(w, "navy") || "Thermal sensors fitted.");
}

/** Queue a wing on a yard, or take one off it, and say so. */
function yard(id: number, role: Role) {
  const w = ui.w, s = w && ship(w, id); if (!w || !s) return;
  flash(queueWing(w, s, role) || `${CRAFT_NAME.navy[role]} wing queued on the ${s.name}: ${YARD[role].time} s.`);
}
function unqueue(id: number, i: number) {
  const w = ui.w, s = w && ship(w, id); if (!w || !s) return;
  flash(cancelWing(w, s, i) || "Taken off the queue; its supply is back.");
}
/** The yard picked on its own (a carrier or the flagship), for the number keys. */
function pickedYard(w: World) {
  const s = ui.sel.size === 1 ? ship(w, [...ui.sel][0]) : undefined;
  return s && s.side === "navy" && builds(w, s) ? s : undefined;
}

// ---------------------------------------------------------------- input

let touchMode = matchMedia("(pointer: coarse)").matches;
/** One gesture under a mouse button or a finger, the same code for both (#6822). A press on your wing or ship grabs
 *  it: drag onto a Lumidian ship to attack it, to open space to move there, back to the start to cancel; hold it
 *  first, then drag, to draw its route. A press on open space sweeps: across your wings' paths it lays a battle line,
 *  anywhere else it picks with a box. Two fingers move, pinch and twist the view; the middle button dragged sideways
 *  turns it, up or down moves it; the right button and the
 *  pen draw routes. A play or card that was pressed takes its target from a drag that ends on a Lumidian ship. */
type Gesture = {
  k: "grab" | "sweep" | "pan" | "turn" | "stroke";
  /** What a grab holds: the wing or ship pressed, or the whole selection when it was in it. */
  ids: number[];
  /** Where it began, on the table and on screen, and when. */
  from: Pt; sx: number; sy: number; at: number;
  moved: boolean;
  /** A grab held still before it moved draws a route: its points so far. */
  route: Pt[] | null;
  /** Where the pointer is now, on the table and on screen. */
  to: Pt; ex: number; ey: number;
};
let gesture: Gesture | null = null;
/** Where the mouse is over the table, for edge scrolling. */
const mouse = { x: 0, y: 0, over: false };
canvas.addEventListener("pointerenter", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.over = true; });
canvas.addEventListener("pointerleave", () => { mouse.over = false; });
const touches = new Map<number, { x: number; y: number }>();
/** Two fingers: how far apart they were, their middle, and the angle between them. */
const pinch = { d: 0, cx: 0, cy: 0, a: 0 };
const pickAt = (e: { clientX: number; clientY: number }) => { const r = canvas.getBoundingClientRect(); return bridge.pick(e.clientX - r.left, e.clientY - r.top, r.width, r.height); };

/** Your wing (first) or ship under a point, to grab: its id, or 0. */
function grabAt(w: World, x: number, z: number): number {
  const slop = slopAt(x, z);
  const g = w.wings.find((g) => g.side === "navy" && g.state === "out" && onWing(g, x, z, slop));
  if (g) return g.id;
  const s = shipAt(w, x, z, slop);
  return s?.side === "navy" ? s.id : 0;
}

/** What letting go now would order. Shown on the table and by the pointer while you drag. */
type Preview =
  | { k: "none" } | { k: "cancel" } | { k: "box" } | { k: "move"; to: Pt }
  | { k: "attack" | "escort"; order: Extract<WingOrder, { k: "attack" | "escort" }>; to: Pt }
  | { k: "aim"; target: PlayTarget; to: Pt }
  | { k: "route"; pts: Pt[] }
  | { k: "line"; wings: Wing[] };

function previewOf(w: World, g: Gesture): Preview {
  if (!g.moved || (g.k !== "grab" && g.k !== "sweep")) return { k: "none" };
  if (Math.hypot(g.ex - g.sx, g.ey - g.sy) < CANCEL_PX) return { k: "cancel" };
  const s = shipAt(w, g.to.x, g.to.z, slopAt(g.to.x, g.to.z));
  if (ui.aim && s?.side === "rim") return { k: "aim", target: s.id, to: s };
  if (g.k === "grab") {
    if (g.route) return { k: "route", pts: [...g.route, g.to] };
    // A play waiting for its target: dragged wings run it on their wing there, or at the place.
    if (ui.aim?.k === "play") { const f = foeWingAt(w, g.to.x, g.to.z, slopAt(g.to.x, g.to.z)); return { k: "aim", target: f ? f.id : { ...g.to }, to: f ?? g.to }; }
    const o = orderFor(w, g.to.x, g.to.z);
    if (o.k === "attack" || o.k === "escort") return { k: o.k, order: o, to: (o.targetIs === "ship" ? ship(w, o.target) : wing(w, o.target)) ?? g.to };
    return { k: "move", to: g.to };
  }
  const ws = crossedWings(w, g.from, g.to);
  return ws.length ? { k: "line", wings: ws } : { k: "box" };
}

function previewWords(w: World, p: Preview): string {
  if (p.k === "cancel") return "Let go: no order";
  if (p.k === "aim") { const t = p.target, s = typeof t === "number" ? ship(w, t) : undefined; return `${ui.aim?.name ?? "Play"} ${typeof t !== "number" ? "here" : s ? `on the ${s.name}` : `on ${wing(w, t)?.name ?? "?"}`}`; }
  if (p.k === "attack") return p.order.targetIs === "ship" ? `Attack the ${ship(w, p.order.target)?.name ?? "?"}` : `Hunt ${wing(w, p.order.target)?.name ?? "?"}`;
  if (p.k === "escort") return `Guard the ${ship(w, p.order.target)?.name ?? "?"}`;
  if (p.k === "move") return "Move here";
  if (p.k === "route") return "Route: let go to send it";
  if (p.k === "line") return `Battle line: ${p.wings.map((g) => g.name).join(", ")}`;
  if (p.k === "box") return "Pick what's in the box";
  return "";
}

/** The words by the pointer while you drag. Lifted above it, so a finger doesn't hide them. */
const dragTip = document.createElement("div");
dragTip.className = "drag-tip"; dragTip.hidden = true;
Object.assign(dragTip.style, { position: "fixed", zIndex: "40", pointerEvents: "none", padding: "4px 10px", borderRadius: "999px", font: "600 13px/1.3 system-ui, sans-serif", background: "rgba(8, 14, 22, 0.88)", color: "#f2f6ff", border: "1px solid rgba(159, 216, 255, 0.55)", transform: "translate(-50%, calc(-100% - 34px))", whiteSpace: "nowrap" });
document.body.append(dragTip);
function showPreview(w: World, g: Gesture) {
  const p = previewOf(w, g), words = previewWords(w, p);
  dragTip.hidden = !words;
  if (words) { dragTip.textContent = words; dragTip.style.left = `${g.ex}px`; dragTip.style.top = `${g.ey}px`; }
  const b = $("box");
  b.hidden = p.k !== "box";
  if (p.k === "box") Object.assign(b.style, { left: `${Math.min(g.sx, g.ex)}px`, top: `${Math.min(g.sy, g.ey)}px`, width: `${Math.abs(g.ex - g.sx)}px`, height: `${Math.abs(g.ey - g.sy)}px` });
}
function dropGesture() { gesture = null; ui.stroke = null; dragTip.hidden = true; $("box").hidden = true; }

canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  touchMode = e.pointerType === "touch";
  try { canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer (the harness) has none */ }
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const p = pickAt(e) ?? { x: 0, z: 0 };
  const at = (k: Gesture["k"], ids: number[] = []): Gesture => ({ k, ids, from: p, sx: e.clientX, sy: e.clientY, at: e.timeStamp, moved: false, route: null, to: p, ex: e.clientX, ey: e.clientY });
  // A second finger: whatever the first was doing stops, and the two move the view.
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    Object.assign(pinch, { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, a: Math.atan2(b.y - a.y, b.x - a.x) });
    dropGesture(); gesture = { ...at("pan"), moved: true }; return;
  }
  if (touches.size > 2) return;
  const w = ui.w;
  if (!w || ui.screen !== "battle" || e.button === 1) { dropGesture(); gesture = at(w && ui.screen === "battle" ? "turn" : "pan"); return; }
  if (e.button === 2 || ui.pen) { gesture = at("stroke"); ui.stroke = [p]; return; }
  const id = grabAt(w, p.x, p.z);
  gesture = id ? at("grab", ui.sel.has(id) ? [...ui.sel] : [id]) : at("sweep");
});
canvas.addEventListener("pointermove", (e) => {
  const t = touches.get(e.pointerId);
  if (t) { t.x = e.clientX; t.y = e.clientY; }
  mouse.x = e.clientX; mouse.y = e.clientY;
  const g = gesture; if (!g) return;
  const u = bridge.unitsPerPixel(canvas.clientHeight), lean = Math.sin(bridge.view.tilt);
  if (touches.size === 2) {
    const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, ang = Math.atan2(b.y - a.y, b.x - a.x);
    if (pinch.d) bridge.view.dist = clampDist(bridge.view.dist * (pinch.d / d));
    pan(-(cx - pinch.cx) * u, -(cy - pinch.cy) * u / lean);
    // A twist turns the table with the fingers.
    const da = Math.atan2(Math.sin(ang - pinch.a), Math.cos(ang - pinch.a));
    if (ui.screen === "battle") turn(-da);
    Object.assign(pinch, { d, cx, cy, a: ang }); return;
  }
  if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > (e.pointerType === "touch" ? 10 : 6)) {
    g.moved = true;
    // Held still on a wing before moving: this drag is its route. Event times, not handler times: a slow frame mustn't count as holding.
    if (g.k === "grab" && e.timeStamp - g.at >= HOLD_MS) g.route = [g.from];
    // The middle button: a drag mostly up or down moves the view, a drag sideways turns it.
    if (g.k === "turn" && Math.abs(e.clientY - g.sy) > Math.abs(e.clientX - g.sx)) g.k = "pan";
  }
  if (g.k === "turn") {
    if (g.moved) turn(-(e.clientX - g.ex) * 0.006);
    g.ex = e.clientX; g.ey = e.clientY; return;
  }
  if (g.k === "pan") {
    if (g.moved) pan(-(e.clientX - g.ex) * u, -(e.clientY - g.ey) * u / lean);
    g.ex = e.clientX; g.ey = e.clientY; return;
  }
  const p = pickAt(e); if (!p) return;
  g.to = p; g.ex = e.clientX; g.ey = e.clientY;
  const pts = g.k === "stroke" ? ui.stroke : g.route, q = pts?.[pts.length - 1];
  if (pts && q && Math.hypot(p.x - q.x, p.z - q.z) > 30) pts.push(p);
  if (g.moved && ui.w && g.k !== "stroke") showPreview(ui.w, g);
});
canvas.addEventListener("pointercancel", (e) => { touches.delete(e.pointerId); if (!touches.size) dropGesture(); });
canvas.addEventListener("pointerup", (e) => {
  touches.delete(e.pointerId);
  // Fingers still down: the view keeps moving until the last one lifts.
  if (touches.size) return;
  const g = gesture, stroke = ui.stroke;
  dropGesture();
  const w = ui.w;
  if (!g || g.k === "pan" || g.k === "turn" || !w || ui.screen !== "battle") return;
  const p = pickAt(e) ?? g.to;
  if (g.k === "stroke") {
    if (stroke && g.moved) drawnPlay(stroke, e.shiftKey);
    else if (!g.moved) { if (e.button === 2) orderAt(p.x, p.z); else clickAt(p.x, p.z, e.shiftKey); }
    return;
  }
  if (!g.moved) return clickAt(p.x, p.z, e.shiftKey);
  g.to = p; g.ex = e.clientX; g.ey = e.clientY;
  const pv = previewOf(w, g);
  if (pv.k === "cancel") return flash("No order.", 1500);
  if (g.k === "grab") ui.sel = new Set(g.ids);
  if (pv.k === "aim") return fireAim(pv.target);
  if (pv.k === "line") return battleLine(pv.wings, g.from, g.to);
  if (pv.k === "box") { const r = canvas.getBoundingClientRect(); return boxSelect(g.sx - r.left, g.sy - r.top, g.ex - r.left, g.ey - r.top, e.shiftKey); }
  if (pv.k === "route") return drawnPlay(pv.pts, e.shiftKey);
  orderAt(p.x, p.z);
  bark(`${previewWords(w, pv)}.`);
});
/** How close and how far the camera goes: close enough for a corvette's model, out far enough to see the whole battle
 *  (both fleets and the planet, or the theater's whole system) on one screen. A small world keeps its old reach. */
const ZOOM = { near: 500, small: 9000, theater: 14000 };
const clampDist = (d: number) => {
  const w = ui.w, most = w ? Math.max(w.field ? ZOOM.theater : ZOOM.small, bridge.fitDist(mapBounds(w), canvas.clientWidth || 1, canvas.clientHeight || 1)) : ZOOM.small;
  return Math.max(ZOOM.near, Math.min(most, d));
};
/** Pan the table by a step on screen (right, down), whichever way the view is turned. With the camera riding the
 *  flagship, this moves where it sits from the ship. */
function pan(sx: number, sy: number) {
  const { right: r, down: d } = bridge.axes(), dx = sx * r.x + sy * d.x, dz = sx * r.z + sy * d.z;
  if (ui.ride.on && ui.screen === "battle") { ui.ride.dx += dx; ui.ride.dz += dz; }
  bridge.view.x += dx; bridge.view.z += dz;
}
/** Turn the view about its middle. */
const turn = (a: number) => { bridge.view.yaw = (bridge.view.yaw + a) % (Math.PI * 2); };
canvas.addEventListener("wheel", (e) => { e.preventDefault(); bridge.view.dist = clampDist(bridge.view.dist * Math.exp(e.deltaY * 0.001)); }, { passive: false });

/** The keys held down, by place on the keyboard (`KeyW`, `ArrowLeft`): the view moves while they are (#6890). */
const held = new Set<string>();
/** The keys that move the view: W A S D pan up, left, down and right on screen, Q and E turn it. */
const VIEW_KEYS = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"]);
const typing = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLElement && t.isContentEditable);
document.addEventListener("keyup", (e) => held.delete(e.code));
// A key let go in another window never comes up here: drop them all, or the view would keep moving.
addEventListener("blur", () => held.clear());
document.addEventListener("keydown", (e) => {
  if (ui.screen !== "battle" || typing(e.target)) return;
  if (e.metaKey || e.ctrlKey) return;
  const key = e.key.toLowerCase();
  // Shift+A S D is how hard and Shift+Z X C the formation; the plain keys move the view and call plays.
  if (e.shiftKey && "asdzxc".includes(key) && key.length === 1) {
    if (key === "a" || key === "s" || key === "d") setPush(key === "a" ? "probe" : key === "s" ? "steady" : "allin");
    else setFormation(key === "z" ? "tight" : key === "x" ? "screen" : "loose");
    return;
  }
  // Shift+M is the sound: M alone is the Trance.
  if (e.shiftKey && key === "m") { sound.toggle(); return; }
  if (VIEW_KEYS.has(e.code)) { held.add(e.code); return; }
  if (e.code.startsWith("Arrow")) held.add(e.code);
  const n = Number(e.key);
  // Alkatra: 1 2 3 make the call, 4 is how many wings stay home. Wings are picked by hand.
  if (ui.w?.call && n >= 1 && n <= 4) { if (n === 4) callPanel.cycleHome(); else callPanel.press(ui.w, n - 1); return; }
  // The huddle's sheet takes 1 2 3 and Esc while it is up; the rest of the keys work as ever under it.
  if (ui.huddle && n >= 1 && n <= ui.huddle.calls.length) { callHuddle(n - 1); return; }
  if (ui.huddle && key === "escape") { e.preventDefault(); closeHuddle(); return; }
  // Shift+T calls a tender: T alone is a play.
  if (e.shiftKey && key === "t") { tenderCall(); return; }
  // 7 8 9 0 call the cards in your hand; an empty place leaves the key picking, as before.
  const card = ui.w?.hand?.[HAND_KEYS.indexOf(key)];
  if (card) { pickCard(card.id); return; }
  // A yard picked on its own: 1 2 3 (4 where there is something to scout) queue Darts, Mauls, Wardens (Scobs), the big-RTS habit.
  const yd = ui.w && pickedYard(ui.w), role = yd && ui.w ? yardRoles(ui.w)[n - 1] : undefined;
  if (yd && role && !e.shiftKey) { yard(yd.id, role); return; }
  if (n >= 1 && n <= 9) { selectIndex(n - 1, e.shiftKey); return; }
  const play = PLAYS.find((p) => p.key.toLowerCase() === key);
  if (play && play.id !== "recall") { if (ui.open.plays.has(play.id)) callPlay(play.id); else flash(`${play.name}: win ${opener({ k: "play", id: play.id })} to open it.`); return; }
  switch (key) {
    // Taken here: leaving can change the screen, and the next listener would press that screen's Esc too.
    case "escape": e.preventDefault(); if (gesture) dropGesture(); else if (ui.aim) { ui.aim = null; ghost(""); flash("Never mind.", 1500); } else if (ui.pen) togglePen(); else if (performance.now() < leaveUntil) leave(); else { leaveUntil = performance.now() + 3000; flash("Esc again to leave."); } break;
    case "j": buySensors(); break;
    case "enter": e.preventDefault(); launchOrder(); break;
    case "h": callPlay("recall"); break;
    case "-": case "_": callLine(-1); break;
    case "=": case "+": callLine(1); break;
    case "/": e.preventDefault(); setLayers(1); break;
    case ",": setLayers(-1); break;
    case "b": flagshipOrder("broadside"); break;
    case "v": flagshipOrder("rake"); break;
    case "o": flagshipOrder("board"); break;
    case "g": { const w = ui.w; const fr = w?.ships.find((s) => s.side === "navy" && s.kind === "frigate" && !s.dead); if (fr) { ui.sel.clear(); ui.sel.add(fr.id); if (e.shiftKey) laneOrder(); } break; }
    case "f": { const w = ui.w; if (w) { ui.sel.clear(); ui.sel.add(w.flagship); ui.ride = rideHome(w); bridge.view.yaw = 0; } break; }
    case " ": e.preventDefault(); power("foresight"); break;
    case "m": power("trance"); break;
    case "n": power("voice"); break;
    case "p": togglePen(); break;
    case "k": doPing(); break;
    case "l": toggleLook(); break;
    case ".": cycleSpeed(); break;
    case "tab": e.preventDefault(); { const w = ui.w; if (w) { const rim = w.ships.filter((s) => s.side === "rim" && !s.dead); const i = rim.findIndex((s) => s.id === ui.target); if (rim.length) ui.target = rim[(i + 1) % rim.length].id; } } break;
  }
});

let leaveUntil = 0;
/** Leave the battle: in the campaign that is a retreat, and a loss. */
function leave() {
  // The window closes on leaving, so the first Esc of the next battle asks again.
  leaveUntil = 0;
  if (ui.kind === "campaign" && ui.w) { ui.w.outcome = "loss"; ui.w.why = "You ordered the retreat."; endBattle(ui.w); } else show("menu");
}

function power(p: Power) {
  const w = ui.w; if (!w) return;
  if (!usePower(w, p)) flash(`${POWER_NAME[p]} needs ${FOCUS[p]} focus.`);
  else flash(p === "foresight" ? `${POWER_NAME.foresight}: their next move.` : p === "trance" ? `${POWER_NAME.trance}: your pilots fly better.` : `${POWER_NAME.voice}: orders land at once.`);
}
function togglePen() { ui.pen = !ui.pen; ui.stroke = null; $("pen").classList.toggle("on", ui.pen); flash(ui.pen ? "Pen: drag a route to a ship." : "Pen away."); }
function toggleLook() { const l: Look = bridge.look === "cinema" ? "holo" : "cinema"; bridge.setLook(l); localStorage.setItem("fleet-commander.look", l); }
function cycleSpeed() { ui.speed = ui.speed === 1 ? 2 : ui.speed === 2 ? 4 : 1; $("speed").firstChild!.textContent = `${ui.speed}x`; }

// ---------------------------------------------------------------- the HUD

const ROLE_ICON: Record<Role, IconNode> = { interceptor: Rocket, bomber: Target, escort: Shield, scout: Telescope };
/** How hard a wing goes, not what it does: its icons and words mustn't read as orders (#6822, #6866). */
const PUSH_ICON: Record<Push, IconNode> = { probe: Turtle, steady: Scale, allin: Zap };
const FORM_ICON: Record<Formation, IconNode> = { tight: Triangle, screen: Rows3, loose: Shuffle };
const PUSH_WORD: Record<Push, string> = { probe: "Probe", steady: "Steady", allin: "All in" };
const PUSH_MORE: Record<Push, string> = {
  probe: `feel them out, and fall back after ${PUSH.probe.len} s in contact or a quarter of the craft lost.`,
  steady: `press ${PUSH.steady.len} s, and break off at half the craft lost.`,
  allin: "no breaking off: the wing presses until the job is done or it is gone.",
};
const PUSH_DOCTRINE = { probe: "shield", steady: "steady", allin: "press" } as const satisfies Record<Push, Doctrine>;
const FORM_WORD: Record<Formation, string> = { tight: "Tight", screen: "Screen", loose: "Loose" };
const LAYER_WORD = { high: "high", level: "level", low: "low" } as const;
const LAYER_ICON = { high: ChevronsUp, low: ChevronsDown } as const;
/** The word under each play button. */
const PLAY_WORD: Record<PlayId, string> = { "torpedo-run": "Torpedo", pincer: "Pincer", "hammer-anvil": "Hammer", screen: "Screen", hunt: "Hunt", feint: "Feint", zone: "Zone", man: "Man", recall: "Recall" };

const group = (...buttons: string[]) => `<div class="grp">${buttons.join("")}</div>`;

function buildPlays() {
  const w = ui.w;
  const fleet = w?.mode === "armada";
  $("plays").innerHTML = PLAYS.filter((p) => ui.open.plays.has(p.id)).map((p) => control({ glyph: PLAY_ICON[p.id], name: p.name, more: p.steps, key: playKey(p.id), word: PLAY_WORD[p.id], attrs: `data-play="${p.id}"`, cls: "play", size: 24 })).join("");
  // How hard (#6866): one control, three steps. Lit is what your next order carries; it also sets the picked wings now.
  const push = PUSHES.map((p, i) => control({ glyph: PUSH_ICON[p], name: fleet ? `Doctrine: ${PUSH_DOCTRINE[p]}` : `How hard: ${PUSH_WORD[p].toLowerCase()}`, more: `${fleet ? `The picked destroyers' captains: ${["shield their charge", "trade at range", "close and broadside"][i]}.` : `${PUSH_WORD[p]}: ${PUSH_MORE[p]}`} Every order you give carries it; it isn't an order itself.`, word: fleet ? ["Shield", "Steady", "Press"][i] : PUSH_WORD[p], key: ["⇧A", "⇧S", "⇧D"][i], attrs: `data-push="${p}"`, cls: "ord" }));
  const form = (["tight", "screen", "loose"] as Formation[]).map((f, i) => control({ glyph: FORM_ICON[f], name: `${FORM_WORD[f]} formation`, word: FORM_WORD[f], key: ["⇧Z", "⇧X", "⇧C"][i], attrs: `data-form="${f}"`, cls: "ord" }));
  const shipOrders = [
    ...(w?.hunt ? [control({ glyph: PlaneTakeoff, name: "Launch", word: "Launch", more: "The picked wings off the deck (all of them, with none picked). The further a wave flies over open space, the more it loses on the way: launch late, launch close.", key: "↵", attrs: `data-act="launch"`, cls: "ord" })] : []),
    control({ glyph: Anchor, name: "Broadside", word: "Guns", more: "The flagship turns its guns on the marked ship.", key: "B", attrs: `data-ship="broadside"`, cls: "ord" }),
    control({ glyph: Flame, name: "Rake", word: "Rake", more: "The flagship rakes the world's base from low orbit. Guns on the land are not on ships.", key: "V", attrs: `data-ship="rake"`, cls: "ord" }),
    control({ glyph: HandGrab, name: "Board", word: "Board", more: `Shuttles at the marked ship, once she's dead in the water. Clear her fighters first: the marines need ${BOARD.clock} s aboard. Taken, she sails with you.`, key: "O", attrs: `data-ship="board"`, cls: "ord" }).replace("</button>", `<small class="num" data-shuttles></small></button>`),
    ...(w?.hunt || w?.field ? [control({ glyph: Package, name: "Call a tender", word: "Tender", more: `A supply ship out of the lane in ${TENDER.lead} s. Docked beside a slow hull it pays ${TENDER.load} supply into the yards, fills its bombers' racks, rearms wings coming home on the spot and patches shields. No guns: guard it. One on the way at a time.`, key: "⇧T", attrs: `data-act="tender"`, cls: "ord" }).replace("</button>", `<small class="num" data-tender></small></button>`)] : []),
    control({ glyph: Magnet, name: "Hold the lane", word: "Lane", more: "The Anchor interdictor sits on the hyperspace lane. Reinforcements are dragged out on top of it, shields down.", key: "⇧G", attrs: `data-ship="lane"`, cls: "ord" }),
  ];
  const pen = control({ glyph: PenLine, name: "Draw a play", word: "Draw", more: "Drag a route for the picked wings (or right-drag) and end it on a ship to attack. Shift adds an arm that strikes with the last.", key: "P", attrs: `id="pen"`, cls: ui.pen ? "ord on" : "ord" });
  // Supply comes from strongpoints: with none on the board there are no sensors to buy.
  const paid = !!w?.field?.points.length;
  const field = w?.field ? group(
    control({ glyph: RadioTower, name: "Ping", word: "Ping", more: `Sensor ship: everything within ${PING.reach / 1000}k shows for ${PING.lasts} s, rifts, heat shear and mines too; the Liberation hears it for ${PING.loud} s. Every ${PING.every} s.`, key: "K", attrs: `data-act="ping"`, cls: "ord" }),
    ...(paid ? [control({ glyph: Thermometer, name: "Thermal sensors", word: "Thermal", more: `Every ship sees into the rifts, and Scobs into the star's heat shear: ${SENSORS_COST} supply.`, key: "J", attrs: `data-buy="sensors"`, cls: "ord buy" }).replace("</button>", `<small class="num">${SENSORS_COST}</small></button>`)] : []),
  ) : "";
  const layer = group(
    control({ glyph: ChevronsUp, name: "Climb", word: "Climb", more: `The picked wings climb a layer (${LAYER.shift} s). High sees further. Craft only fight in their own layer, or one apart at half.`, key: "/", attrs: `data-layer="up"`, cls: "ord" }),
    control({ glyph: ChevronsDown, name: "Dive", word: "Dive", more: "The picked wings dive a layer. A torpedo run from low slips under half a carrier's point defence. A zone covers its layer, and half the next.", key: ",", attrs: `data-layer="down"`, cls: "ord" }),
  );
  const line = group(
    control({ glyph: ArrowDownToLine, name: "Deeper line", word: "Back", more: "Your zones drop back toward the flagship: safe, but the middle is theirs.", key: "-", attrs: `data-line="down"`, cls: "ord" }),
    control({ glyph: ArrowUpToLine, name: "Higher line", word: "Push", more: "Your zones push out toward them: catches them early, leaves space behind.", key: "=", attrs: `data-line="up"`, cls: "ord" }),
  );
  $("orders").innerHTML = group(pen) + group(...push) + group(...form) + layer + line + group(...shipOrders) + field;
  dress($("foresight"), { glyph: Eye, name: POWER_NAME.foresight, word: "Foresight", more: `${FOCUS.foresight} focus: see the Liberation admiral's next move for ${FOCUS.foresightS} s, and hit their shields' weak arcs harder.`, key: "Space", size: 18 });
  dress($("trance"), { glyph: Sparkles, name: POWER_NAME.trance, word: "Trance", more: `${FOCUS.trance} focus: for ${FOCUS.tranceS} s your pilots hit a third harder and theirs fly worse.`, key: "M", size: 18 });
  dress($("voice"), { glyph: Megaphone, name: POWER_NAME.voice, word: "Voice", more: `${FOCUS.voice} focus: for ${FOCUS.voiceS} s your orders reach the wings at once, not ${COMMS_LAG} s later.`, key: "N", size: 18 });
}

document.addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (!b) return;
  if (b.dataset.play) callPlay(b.dataset.play as PlayId);
  // A finger has no hover: the first tap shows the card's lines, the second calls it.
  if (b.dataset.card) pickCard(b.dataset.card);
  if (b.dataset.push) setPush(PUSHES.find((p) => p === b.dataset.push) ?? "steady");
  if (b.dataset.form) setFormation(b.dataset.form as Formation);
  if (b.dataset.layer) setLayers(b.dataset.layer === "up" ? 1 : -1);
  if (b.dataset.line) callLine(b.dataset.line === "up" ? 1 : -1);
  if (b.dataset.ship === "lane") laneOrder();
  else if (b.dataset.ship) flagshipOrder(b.dataset.ship as "broadside" | "rake" | "board");
  if (b.id === "pen") togglePen();
  if (b.dataset.act === "ping") doPing();
  if (b.dataset.act === "launch") launchOrder();
  if (b.dataset.act === "tender") tenderCall();
  if (b.dataset.buy) buySensors();
});

const bar = (v: number, cls: string) => `<span class="meter ${cls}"><i style="width:${Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></i></span>`;

/** What a wing is doing: the symbol on its card and the words (the tooltip's, and the harness's). */
function wingDoing(w: World, g: Wing): [IconNode, string] {
  if (g.state === "launching") return onDeck(g) ? [Warehouse, "on deck"] : w.t < g.launchAt ? [Warehouse, "in the hangar"] : [PlaneTakeoff, "launching"];
  if (g.state === "returning") return [PlaneLanding, "heading home"];
  if (w.pending.some((p) => (p.k === "play" || p.k === "route") && p.wings.includes(g.id))) return [Radio, "orders on the radio"];
  if (g.later) return [Hourglass, `waiting ${Math.ceil(g.later.at - w.t)} s`];
  if (g.route.length) return [Route, "flying your route"];
  if (g.waypoint) return [Navigation, "to its flank"];
  const o = g.order;
  if (o.k === "zone") return [CircleDashed, "holding a zone"];
  if (o.k === "man") return [Footprints, `${o.back ? (o.back.danger ? "danger man on" : "pressing") : "shadowing"} ${wing(w, o.target)?.name ?? "?"}`];
  if (o.k === "attack") return [Crosshair, o.targetIs === "ship" ? `attacking ${ship(w, o.target)?.name ?? "?"}` : `hunting ${wing(w, o.target)?.name ?? "?"}`];
  if (o.k === "escort") return [Shield, o.targetIs === "ship" ? `guarding ${ship(w, o.target)?.name ?? "?"}` : `escorting ${wing(w, o.target)?.name ?? "?"}`];
  if (o.k === "patrol") return [Orbit, "patrolling"];
  return [PlaneLanding, "returning"];
}

function shipDoing(w: World, s: Ship): [IconNode, string] {
  const o = s.order;
  if (s.kind === "tender") return [Package, `${s.docked ? "docked beside" : "making for"} ${ship(w, s.boss)?.name ?? ""}, ${Math.round(s.load ?? 0)} supply aboard`];
  if (o.k === "engage") return [o.broadside ? Anchor : Crosshair, `${o.broadside ? "broadside" : "engaging"} ${ship(w, o.target)?.name ?? ""}`];
  if (o.k === "flank") return [Navigation, o.reached ? `flank attack on ${ship(w, o.target)?.name ?? ""}` : "swinging to the flank"];
  if (o.k === "rake") return [Flame, "raking the world"];
  if (o.k === "lane") return [Magnet, "holding the lane"];
  if (o.k === "guard") return [Shield, o.target === -1 ? "shielding the world" : `shielding ${ship(w, o.target)?.name ?? ""}`];
  if (o.k === "move") return [MoveRight, "moving"];
  return [Pause, "holding"];
}

function shipCard(w: World, s: Ship, key: string, slot = false) {
  // Its bars only when you ask (hover, pick) or once it is hurt: a hull at full strength is nothing to watch.
  const sel = (ui.sel.has(s.id) ? " sel" : "") + (s.hull < s.hullMax / 2 ? " hurt" : "") + (lifted === s.id ? " lift" : "");
  const [glyph, word] = s.dead ? [ShieldOff, "lost"] as const : shipDoing(w, s);
  const more = [SHIP_NAME[s.kind], ...(s.auto ? [s.doctrine] : []), word].join(" · ");
  return `<button type="button" class="card ship${sel}${s.dead ? " dead" : ""}" data-pick="${s.id}"${slot ? " data-slot" : ""} ${tip(s.name, more, key)}><kbd>${key}</kbd><span class="ri">${icon(ShipGlyph, 15)}</span><b>${esc(s.name)}</b><span class="doing">${icon(glyph, 14)}</span>${bar(s.shield / s.shieldMax, "sh")}${bar(s.hull / s.hullMax, "hl")}</button>` + yardRow(w, s);
}

/** A yard's row under its card: the queue as craft icons, the first ringed with its progress (tap one to take it
 *  off, supply back), and while the ship is picked a button per wing it builds. Nothing on an idle yard not picked. */
function yardRow(w: World, s: Ship) {
  if (s.side !== "navy" || !builds(w, s)) return "";
  const picked = ui.sel.has(s.id);
  if (!picked && !s.queue.length) return "";
  const q = s.queue.map((b, i) => {
    // In twentieths, so the row is redrawn (and a press on it lost) a few times a build, not every tick.
    const done = i ? 0 : Math.floor((1 - b.left / YARD[b.role].time) * 20) / 20;
    return `<button type="button" class="yq" data-cancel="${s.id}:${i}" style="--p:${done}" ${tip(`${CRAFT_NAME.navy[b.role]} wing`, `${i ? "Queued" : `${Math.round(done * 100)}% built`}. Tap to take it off, supply back.`)}>${icon(ROLE_ICON[b.role], 14)}</button>`;
  }).join("");
  const full = s.queue.length >= QUEUE_MAX;
  const add = picked ? yardRoles(w).map((r, i) => `<button type="button" class="ya" data-yard="${s.id}:${r}"${w.supply.navy < YARD[r].cost || full ? " disabled" : ""} ${tip(`Build a ${CRAFT_NAME.navy[r]} wing`, `${YARD[r].cost} supply, ${YARD[r].time} s. It waits on deck until launched.`, String(i + 1))}>${icon(Plus, 11)}${icon(ROLE_ICON[r], 14)}<small class="num">${YARD[r].cost}</small></button>`).join("") : "";
  return `<div class="yard">${q}${add ? `<span class="ys">${add}</span>` : ""}</div>`;
}

function wingCard(w: World, g: Wing, key: string) {
  const live = alive(g).length, n = g.craft.length || g.size;
  const pips = Array.from({ length: n }, (_, i) => `<i class="${i < (g.craft.length ? live : n) ? "on" : ""}"></i>`).join("");
  const sel = (ui.sel.has(g.id) ? " sel" : "") + (lifted === g.id ? " lift" : ""), lost = g.craft.length && !live;
  const [glyph, word] = lost ? [ShieldOff, "lost"] as const : wingDoing(w, g);
  const lay = layerName(g.layer), more = [`${CRAFT_NAME.navy[g.role]} ${g.role}s`, PUSH_WORD[g.push], FORM_WORD[g.formation], LAYER_WORD[lay], word].join(" · ");
  return `<button type="button" class="card wing ${g.role}${sel}${lost ? " dead" : ""}" data-pick="${g.id}" data-slot ${tip(g.name, more, key)}><kbd>${key}</kbd><span class="ri">${icon(ROLE_ICON[g.role], 15)}</span><b>${esc(g.name)}</b><span class="doing">${lay === "level" ? "" : `<span class="lay">${icon(LAYER_ICON[lay], 14)}</span>`}${icon(glyph, 14)}</span><span class="pips">${pips}</span></button>`;
}

/** Their list, on its own side of the screen in their colour: every Lumidian ship you can see (the big ones first, the
 *  marked one ringed), and the base on the world below. Not buttons: you still mark a ship on the battle itself. */
const THEIR_ORDER: Partial<Record<Ship["kind"], number>> = { carrier: 0, cruiser: 1, bulwark: 2, station: 3 };
const THEIR_MAX = 8;
function theirList(w: World) {
  const sighted = w.ships.filter((s) => s.side === "rim" && !s.dead && visible(w, s.side, s.id));
  // Their capital ships and the marked one; the small hulls are only a count, unless there is nothing bigger (#6865).
  const big = sighted.filter((s) => s.kind in THEIR_ORDER || s.id === ui.target);
  const seen = (big.length ? big : sighted).sort((a, b) => (THEIR_ORDER[a.kind] ?? 9) - (THEIR_ORDER[b.kind] ?? 9));
  const card = (s: Ship) => {
    const marked = s.id === ui.target;
    return `<div class="card foe${marked ? " marked" : ""}" ${tip(s.name, `${SHIP_NAME[s.kind]}${marked ? " · marked" : ""}`)}><span class="ri">${icon(marked ? Target : ShipGlyph, 15)}</span><b>${esc(s.name)}</b>${bar(s.shield / s.shieldMax, "sh")}${bar(s.hull / s.hullMax, "hl")}${coreBars(s)}</div>`;
  };
  const p = w.planet, shielded = w.ships.some((s) => s.kind === "station" && !s.dead && s.side === "rim");
  const more = sighted.length - Math.min(seen.length, THEIR_MAX);
  return `<h3 class="side-h">Theirs</h3>${seen.slice(0, THEIR_MAX).map(card).join("")}${more > 0 ? `<p class="more num">+${more}</p>` : ""}`
    + `<div class="card foe world" ${tip(`${p.name} base`, shielded ? "Under the bastion's shield" : "Open to the sky")}><span class="ri">${icon(shielded ? Shield : ShieldOff, 15)}</span><b>${esc(p.name)} base</b>${bar(p.base / p.baseMax, "hl")}</div>`;
}

const callPanel = mountCallPanel($("callpanel"), (id, home) => { if (!ui.w) return; bark(makeCall(ui.w, id, home)); ui.sel.clear(); });
/** Alkatra has its own captain; the courier carries what you order by hand. */
const CALL_BRAINS = [groundBrain, courier, theirCaptain];
function drawHud(w: World) {
  callPanel.draw(w, !!w.call && selShips(w).length > 0);
  const fl = flagship(w) ?? w.ships.find((s) => s.id === w.flagship)!;
  drawTakedown(w, ROLE_ICON);
  // The time left, and the goal in one plain line under it.
  // While their jump bar counts down, that is the clock to watch: the battle's own shows in its last minute.
  const left = Math.max(0, w.limit - w.t);
  $("clock").classList.toggle("quiet", (spooling(w)?.core?.drive ?? 0) > 0 && left > 60);
  $("clock").textContent = `${clock(left)} left`;
  const aim = goalLine(w);
  if ($("goal-line").textContent !== aim) $("goal-line").textContent = aim;
  $<HTMLElement>("focus-fill").style.width = `${w.focus}%`;
  $<HTMLButtonElement>("foresight").disabled = w.focus < FOCUS.foresight;
  $<HTMLButtonElement>("trance").disabled = w.focus < FOCUS.trance;
  $<HTMLButtonElement>("voice").disabled = w.focus < FOCUS.voice;
  $("voice").classList.toggle("live", w.t < w.voiceUntil);
  $("foresight").classList.toggle("live", w.t < w.foresightUntil);
  $("trance").classList.toggle("live", w.t < w.tranceUntil);
  const bb = document.querySelector<HTMLButtonElement>('#orders [data-ship="board"]'), mk = ship(w, ui.target);
  if (bb) {
    bb.hidden = fl.kind !== "destroyer";
    bb.disabled = !w.shuttles || !mk || mk.side === "navy" || !boardable(mk);
    const n = bb.querySelector("[data-shuttles]");
    if (n && n.textContent !== String(w.shuttles)) n.textContent = String(w.shuttles);
  }
  const list = rosterList(w);
  let html = shipCard(w, fl, "F");
  const fr = w.ships.find((s) => s.side === "navy" && s.kind === "frigate");
  if (fr) html += shipCard(w, fr, "G");
  for (const t of w.ships) if (t.side === "navy" && t.kind === "tender" && !t.dead) html += shipCard(w, t, "⇧T");
  html += list.map((it, i) => (it.kind === "ship" ? shipCard(w, w.ships.find((s) => s.id === it.id)!, String(i + 1), true) : wingCard(w, w.wings.find((g) => g.id === it.id)!, String(i + 1)))).join("");
  // The planet's base, and the marked target.
  const f = w.field;
  // Supply wherever there is any to spend or a strongpoint to earn it: a lesson starts with none and hides it.
  $("supply").hidden = !f?.points.length && w.supply.navy <= 0 && !fl.queue.length;
  $("supply").textContent = `Supply ${Math.floor(w.supply.navy)}`;
  // The tender's button counts down the one on its way, and can't call another until it is out.
  const tb = document.querySelector<HTMLButtonElement>('#orders [data-act="tender"]');
  if (tb) { tb.disabled = !!w.tender.navy; tb.querySelector("[data-tender]")!.textContent = w.tender.navy ? String(Math.ceil(w.tender.navy - w.t)) : ""; }
  if (f) {
    for (const b of document.querySelectorAll<HTMLButtonElement>("#orders [data-buy]")) b.disabled = w.supply.navy < SENSORS_COST || f.tier.navy > 0;
    const pb = document.querySelector<HTMLButtonElement>('#orders [data-act="ping"]');
    if (pb) pb.disabled = w.t < f.ping.ready || !w.ships.some((s) => !s.dead && s.side === "navy" && s.kind === "sensor");
    if (f.points.length) html += `<div class="card points">${f.points.map((p) => `<span class="pt ${p.owner ?? "none"}" ${tip(p.name, p.owner === "navy" ? "Ours" : p.owner === "rim" ? "The Liberation's" : "Nobody's")}>${icon(Flag, 13)}${bar((p.hold + 1) / 2, "hold")}</span>`).join("")}${f.heldSince ? `<span class="count" ${tip("All held", "Hold them this long to win.")}>${icon(Timer, 13)}<b class="num">${Math.max(0, Math.ceil(60 - (w.t - f.heldSince)))}</b></span>` : ""}</div>`;
  }
  put($("roster"), `<h3 class="side-h">Ours</h3>${html}`);
  put($("theirs"), theirList(w));
  // The radio is the last thing said, and quiet a few seconds after. The lesson is already the opening line.
  $("comms").innerHTML = w.comms.filter((c) => w.t - c.t < 6 && c.who !== "Lesson").slice(-1).map((c) => `<p class="${c.side}"><b>${esc(c.who)}</b> ${esc(c.say)}</p>`).join("");
  const seeing = w.t < w.foresightUntil;
  $("intent").hidden = !seeing;
  if (seeing) $("intent").innerHTML = `${icon(Eye, 16)} <b>${esc(w.rimTemper)}</b> ${esc(w.rimIntent)}`;
  for (const b of document.querySelectorAll<HTMLButtonElement>("#orders [data-push], #orders [data-form]")) {
    const sw = selWings(w), ss = selShips(w).filter((s) => s.auto);
    const bp = PUSHES.find((p) => p === b.dataset.push);
    const on = bp ? (ss.length ? ss.some((s) => PUSH_DOCTRINE[bp] === s.doctrine) : ui.push === bp) : sw.some((g) => g.formation === b.dataset.form);
    b.classList.toggle("on", on);
  }
  if (performance.now() > ui.banner.until) $("banner").classList.remove("on");
}

/** The drag in hand, drawn on the table: rings on what you hold (gold once a hold has made it a route), and a line to
 *  what letting go would order: red onto their ship, green onto ours, blue to open space, gold for a route or a
 *  battle line. Back at the start it's one grey ring: nothing. */
function dragLines(w: World, g: Gesture, pv: Preview, o: Overlay, path: (pts: Pt[], color: number) => void) {
  const held = g.k === "grab" && (g.route || (!g.moved && performance.now() - g.at >= HOLD_MS));
  const holding = g.ids.map((id) => wing(w, id) ?? ship(w, id)).filter((it): it is Wing | Ship => !!it);
  for (const it of holding) o.rings.push({ x: it.x, z: it.z, r: 95, color: held ? 0xffd166 : 0xf2f6ff });
  if (pv.k === "cancel") { o.rings.push({ x: g.from.x, z: g.from.z, r: 140, color: 0x667788 }); return; }
  const color = { attack: 0xff6a4a, aim: 0xff6a4a, escort: 0x7dffb0, move: 0x9fd8ff, route: 0xffd166, line: 0xffd166 } as const;
  if (pv.k === "route") { path(pv.pts, color.route); return; }
  if (pv.k === "line") {
    path([g.from, g.to], color.line);
    alongLine(g.from, g.to, pv.wings.length).forEach((p, i) => { const c = pv.wings[i]; o.rings.push({ x: p.x, z: p.z, r: 60, color: color.line }); o.lines.push({ x1: c.x, z1: c.z, x2: p.x, z2: p.z, color: 0x8a7440 }); });
    return;
  }
  if (pv.k === "aim" || pv.k === "attack" || pv.k === "escort" || pv.k === "move") {
    const c = color[pv.k], from = holding.length ? holding : [g.from];
    for (const it of from) o.lines.push({ x1: it.x, z1: it.z, x2: pv.to.x, z2: pv.to.z, color: c });
    o.rings.push({ x: pv.to.x, z: pv.to.z, r: pv.k === "move" ? 50 : 130, color: c });
  }
}

/** Alkatra's table: their cover, the play under the pointer, and a slow pulse round the carriers that have wings ready. */
function callOver(w: World, o: Overlay) {
  const c = coverLines(w), color = 0xff9a3d, over = callPanel.over();
  o.rings.push(...c.rings.map((r) => ({ ...r, color })));
  o.lines.push(...c.lines.map(([a, b]) => ({ x1: a.x, z1: a.z, x2: b.x, z2: b.z, color })));
  if (over) for (const pts of callRoutes(w, over)) for (let i = 1; i < pts.length; i++) o.lines.push({ x1: pts[i - 1].x, z1: pts[i - 1].z, x2: pts[i].x, z2: pts[i].z, color: 0x9fd8ff });
  const on = racked(w);
  for (const s of w.ships) if (!s.dead && w.call!.decks.includes(s.id) && on.some((g) => g.home === s.id)) o.rings.push({ x: s.x, z: s.z, r: 520 + 40 * Math.sin(w.t * 2), color: 0x9fd8ff, fade: ui.sel.has(s.id) ? 1 : 0.5 });
}

function overlay(w: World): Overlay {
  const o: Overlay = { selected: ui.sel, target: visible(w, "rim", ui.target) ? ui.target : 0, lines: [], rings: [], glows: [], sees: inSight(w), still: ui.screen === "menu" };
  // Every hull's reach: gun, point defence and sensor rings, faint, and bright on what you have picked.
  if (w.call) callOver(w, o); else o.rings.push(...reachRings(w, ui.sel, o.sees));
  // Every zone as a faint glow on the table, no edge to it: yours blue, the Liberation's orange where your sensors see them.
  for (const g of w.wings) if (g.state === "out" && g.order.k === "zone" && alive(g).length && visible(w, g.side, g.id)) o.glows.push({ ...zoneGlow(w, g, g.order), side: g.side });
  const pushC: Record<Push, number> = { allin: 0xff6a4a, steady: 0x9fd8ff, probe: 0x7dffb0 };
  const lineFor = (g: Wing, color: number) => {
    const live = alive(g); if (!live.length || g.state === "launching") return;
    let from: { x: number; z: number } = g;
    for (const p of g.route) { o.lines.push({ x1: from.x, z1: from.z, x2: p.x, z2: p.z, color }); from = p; }
    const to = g.waypoint ?? orderGoal(w, g);
    if (to) o.lines.push({ x1: from.x, z1: from.z, x2: to.x, z2: to.z, color });
    if (g.waypoint && g.order.k === "attack") { const t = ship(w, g.order.target); if (t) o.lines.push({ x1: g.waypoint.x, z1: g.waypoint.z, x2: t.x, z2: t.z, color: 0x445566 }); }
  };
  for (const id of ui.sel) {
    const g = wing(w, id);
    if (g) { lineFor(g, pushC[g.push]); o.rings.push({ x: g.x, z: g.z, r: 70, color: 0x9fd8ff }); continue; }
    const s = ship(w, id);
    if (s) {
      o.rings.push({ x: s.x, z: s.z, r: HULL[s.kind].r * 1.3, color: 0x9fd8ff });
      const t = s.order.k === "engage" || s.order.k === "flank" ? ship(w, s.order.target) : null;
      if (t) o.lines.push({ x1: s.x, z1: s.z, x2: t.x, z2: t.z, color: 0xffb070 });
      if (s.order.k === "flank" && !s.order.reached) o.lines.push({ x1: s.x, z1: s.z, x2: s.order.wx, z2: s.order.wz, color: 0x9fd8ff });
      if (s.order.k === "move") { let from: { x: number; z: number } = s; for (const p of [...(s.order.via ?? []), s.order]) { o.lines.push({ x1: from.x, z1: from.z, x2: p.x, z2: p.z, color: 0x9fd8ff }); from = p; } }
      if (s.auto) for (const g of wingsOf(w, s.id)) lineFor(g, pushC[g.push]);
    }
  }
  // Foresight: the Liberation's wings show where they are going.
  if (w.t < w.foresightUntil) for (const g of w.wings) if (g.side === "rim" && visible(w, g.side, g.id)) lineFor(g, 0xff9a3d);
  // A card pressed or under the pointer: its lines round the ship you are dragging onto, or the marked one.
  const pv = gesture ? previewOf(w, gesture) : null;
  const mark = ui.ghost ? ship(w, pv?.k === "aim" && typeof pv.target === "number" ? pv.target : ui.target) : undefined, ghosted = w.hand?.find((c) => c.id === ui.ghost);
  if (mark && ghosted) for (const a of routesOn(ghosted, mark)) {
    const pts = [...a.pts, mark], color = ARM_COLOR[a.role];
    for (let i = 1; i < pts.length; i++) o.lines.push({ x1: pts[i - 1].x, z1: pts[i - 1].z, x2: pts[i].x, z2: pts[i].z, color });
    o.rings.push({ x: a.pts[0].x, z: a.pts[0].z, r: 60, color }, { x: a.pts[a.pts.length - 1].x, z: a.pts[a.pts.length - 1].z, r: 40, color });
  }
  // The stroke being drawn, and drawn routes still on the radio.
  const path = (pts: { x: number; z: number }[], color: number) => { for (let i = 1; i < pts.length; i++) o.lines.push({ x1: pts[i - 1].x, z1: pts[i - 1].z, x2: pts[i].x, z2: pts[i].z, color }); };
  if (ui.stroke) path(ui.stroke, 0xf2f6ff);
  // The drag in hand: what letting go would order, from what you hold to where it goes (#6822).
  if (gesture && pv) dragLines(w, gesture, pv, o, path);
  // An order on the radio shows at once: a dim line from each wing to where it will go, and a ring there.
  for (const p of w.pending) {
    if (p.k === "card" || p.k === "line" || p.k === "launch") continue;
    const to = p.k === "route" ? endOf(w, p.end) : ship(w, p.target);
    if (p.k === "route") path(p.route, 0x5f7890);
    if (!to) continue;
    for (const id of p.wings) { const g = wing(w, id); if (g && alive(g).length) { const from = p.k === "route" && p.route.length ? p.route[p.route.length - 1] : g; o.lines.push({ x1: from.x, z1: from.z, x2: to.x, z2: to.z, color: 0x5f7890 }); } }
    o.rings.push({ x: to.x, z: to.z, r: 55 + 20 * ((w.t * 2) % 1), color: 0x8fb0cc });
  }
  // The theater: where Lumidian hulls were last seen, a dim ring that stays after your sensors lose them.
  if (w.field) for (const [id, g] of w.field.known.navy) {
    if (w.field.sees.navy.has(id)) continue;
    const s = w.ships.find((s) => s.id === id), r = s ? HULL[s.kind].r : 60;
    o.rings.push({ x: g.x, z: g.z, r: r * 1.4, color: 0x7a4a24 }); o.lines.push({ x1: g.x - r, z1: g.z, x2: g.x + r, z2: g.z, color: 0x7a4a24 });
  }
  // A point one of your ships has to reach (a level's relay or gate), drawn as a double ring.
  const goal = w.goal?.escort;
  if (goal) for (const k of [1, 0.6]) o.rings.push({ x: goal.x, z: goal.z, r: goal.r * k, color: 0x7dffb0 });
  drawOver(w, o);
  // The lane's mouth.
  if (!w.call) o.rings.push({ x: w.lane.x, z: w.lane.z, r: 320, color: 0x6a5acd });
  // A ping going out: the ring of its reach.
  if (w.field && w.t < w.field.ping.until) o.rings.push({ x: w.field.ping.x, z: w.field.ping.z, r: PING.reach * Math.min(1, (w.t - (w.field.ping.until - PING.lasts)) / 1.5), color: 0x7dffb0 });
  return o;
}

// ---------------------------------------------------------------- the campaign: the chase to the Core

let chase: Chasing;
function startCampaign() { chase.open(); }

// ---------------------------------------------------------------- the loop

let last = performance.now();
function frame(now: number) {
  const real = Math.min(0.1, (now - last) / 1000);
  last = now;
  const w = ui.w;
  if (w && ui.screen === "battle") {
    // The battle waits while a story scene plays: no time builds up behind it, so no tick is lost or rushed.
    // So does the Director's order at the Core, until you answer it.
    if (!ui.paused && !story.busy && !chase.holding(w)) {
      ui.acc += real * ui.speed;
      while (ui.acc >= DT && !w.outcome) { step(w, brainsOf(w)); ui.acc -= DT; if (battleBeats(w) || chase.holding(w)) break; }
    }
    // The mouse at a screen edge pans; the minimap (and in the theater, the fog) redraws a few times a second.
    if (mouse.over && !touchMode && !gesture) {
      const e = 14, u = bridge.unitsPerPixel(canvas.clientHeight) * 900 * real;
      if (mouse.x < e) pan(-u, 0); else if (mouse.x > innerWidth - e) pan(u, 0);
      if (mouse.y < e) pan(0, -u); else if (mouse.y > innerHeight - e) pan(0, u);
    }
    if (now - ui.fogAt > 100) {
      ui.fogAt = now;
      if (w.field) {
        const es = eyes(w, "navy");
        if (w.t < w.field.ping.until) es.push({ x: w.field.ping.x, z: w.field.ping.z, r: PING.reach, tier: 9 });
        bridge.fog?.update(es, w.field, now / 1000);
      }
      minimap.draw(w, w.field ? bridge.fog : null, ui.sel, ui.target, viewBox(), w.field?.known.navy, bridge.ground.blind);
    }
    // W A S D and the arrow keys pan the way they point on screen, whichever way the view is turned; Q and E turn it.
    const u = bridge.unitsPerPixel(canvas.clientHeight) * 600 * real;
    if (held.has("ArrowLeft") || held.has("KeyA")) pan(-u, 0);
    if (held.has("ArrowRight") || held.has("KeyD")) pan(u, 0);
    if (held.has("ArrowUp") || held.has("KeyW")) pan(0, -u);
    if (held.has("ArrowDown") || held.has("KeyS")) pan(0, u);
    if (held.has("KeyQ")) turn(-1.2 * real);
    if (held.has("KeyE")) turn(1.2 * real);
    // The camera rides the flagship (T8), easing after it so the table doesn't jitter.
    const fl = flagship(w);
    if (ui.ride.on && fl) { const k = Math.min(1, real * 3); bridge.view.x += (fl.x + ui.ride.dx - bridge.view.x) * k; bridge.view.z += (fl.z + ui.ride.dz - bridge.view.z) * k; }
    if (now - ui.hudAt > 120) { ui.hudAt = now; drawHud(w); chase.hud(w); }
    // The huddle opens when no scene is up, and closes on its own (the harness's pause holds it, for a shot).
    if (ui.huddle && !ui.paused && now > ui.huddle.until) closeHuddle();
    if (!ui.huddle && ui.huddleWaits.length && !story.busy && !w.outcome) openHuddle(ui.huddleWaits.shift()!);
    if (w.outcome && !ui.paused && !story.busy) { ui.paused = true; setTimeout(() => w.outcome && ui.screen === "battle" && endBattle(w), 2500); }
  }
  // Behind the menu, a battle plays itself under a slow drifting camera.
  if (w && ui.screen === "menu") {
    ui.acc += real;
    while (ui.acc >= DT) { if (w.outcome || w.field) { ui.w = quick((Math.random() * 1e9) >>> 0); for (let i = 0; i < 300; i++) { autoCommander(ui.w); step(ui.w, brains); } bridge.reset(); } autoCommander(ui.w!); step(ui.w!, brains); ui.acc -= DT; }
    bridge.view.yaw = Math.sin(now / 20000) * 0.4; bridge.view.x = 250 + Math.sin(now / 13000) * 300;
  }
  if (w && ui.screen !== "table") bridge.draw(w, 0, w ? overlay(w) : { selected: ui.sel, target: 0, lines: [], rings: [], glows: [] }, real);
  // A battle on the screen is heard from the camera; the one behind the menu only faintly, and none under a scene.
  const heard = w && !story.busy && (ui.screen === "menu" || ui.screen === "battle") ? w : null;
  sound.battle(heard, w ? { eye: bridge.camera.position, right: bridge.axes().right, level: ui.screen === "menu" ? 0.3 : 1, seen: (id) => sees(w, "navy", id) } : undefined);
  requestAnimationFrame(frame);
}

function fit() { bridge.resize(innerWidth, innerHeight); }

/** The patch of the table the camera sees, as four sim points (for the minimap). */
function viewBox() {
  const W = canvas.clientWidth, H = canvas.clientHeight;
  const pts = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => bridge.pick(x, y, W, H));
  return pts.every((p) => p) ? (pts as { x: number; z: number }[]) : null;
}

// The minimap: left-click or drag moves the view there, right-click orders the selection there.
const mm = $<HTMLCanvasElement>("minimap");
let mmDrag = false;
const mmAt = (e: PointerEvent) => { const r = mm.getBoundingClientRect(); return ui.w && ui.screen === "battle" ? minimap.toSim(ui.w, e.clientX - r.left, e.clientY - r.top) : null; };
/** Look at a point: the camera stops riding the flagship (F brings it back). */
const lookAt = (p: { x: number; z: number }) => { ui.ride.on = false; bridge.view.x = p.x; bridge.view.z = p.z; };
mm.addEventListener("contextmenu", (e) => e.preventDefault());
mm.addEventListener("pointerdown", (e) => {
  const p = mmAt(e); if (!p) return;
  e.preventDefault();
  if (e.button === 2) { orderAt(p.x, p.z); return; }
  mmDrag = true; try { mm.setPointerCapture(e.pointerId); } catch { /* none for a synthetic pointer */ }
  lookAt(p);
});
mm.addEventListener("pointermove", (e) => { if (!mmDrag) return; const p = mmAt(e); if (p) lookAt(p); });
mm.addEventListener("pointerup", () => { mmDrag = false; });
window.addEventListener("resize", fit);

// ---------------------------------------------------------------- the harness

declare global { interface Window { fleetCommander: typeof harness } }
const shipState = (w: World, s: Ship) => ({ id: s.id, side: s.side, kind: s.kind, name: s.name, x: Math.round(s.x), z: Math.round(s.z), hull: Math.round(s.hull), shield: Math.round(s.shield), order: shipDoing(w, s)[1], doctrine: s.auto ? s.doctrine : null, dead: s.dead, ...(s.kind === "tender" ? { load: Math.round(s.load ?? 0), docked: !!s.docked } : {}), queue: s.queue.map((b) => ({ role: b.role, left: Math.ceil(b.left) })), core: s.core ? { drive: Math.round(s.core.drive), engine: Math.round(s.core.engine), spool: s.core.spool, spooled: Math.round(s.core.spooled), jumped: s.core.jumped, cornered: !!s.core.diesAt, boardable: boardable(s) } : null });
const wingState = (w: World, g: Wing) => ({ id: g.id, side: g.side, role: g.role, name: g.name, x: Math.round(g.x), z: Math.round(g.z), craft: alive(g).length, of: g.size, torps: alive(g).reduce((n, c) => n + c.torps, 0), state: g.state, push: g.push, formation: g.formation, attacks: g.order.k === "attack" ? g.order.target : 0, approach: g.approach, layer: layerName(g.layer), alt: Math.round(g.alt * 100) / 100, order: wingDoing(w, g)[1] });
/** The harness (scripts/probe.ts HANDLES): what is on the table, and moves that play without a mouse. */
const harness = {
  state: () => {
    const w = ui.w;
    return {
      screen: ui.screen, kind: ui.kind, level: ui.kind === "level" ? { n: ui.level + 1, id: LEVELS[ui.level].id, teaches: LEVELS[ui.level].teaches } : null, look: bridge.look, paused: ui.paused, speed: ui.speed, pen: ui.pen,
      // The camera, how far out it may go, and what it draws: hulls as models or icons, craft as models or dots.
      view: { x: Math.round(bridge.view.x), z: Math.round(bridge.view.z), dist: Math.round(bridge.view.dist), yaw: bridge.view.yaw, most: Math.round(clampDist(Infinity)), ...bridge.drawn() },
      battle: w ? {
        t: w.t, mode: w.mode, outcome: w.outcome, why: w.why, focus: Math.round(w.focus), foresight: w.t < w.foresightUntil, trance: w.t < w.tranceUntil, voice: w.t < w.voiceUntil, radio: w.pending.length,
        planet: { name: w.planet.name, base: Math.round(w.planet.base), of: Math.round(w.planet.baseMax) },
        rim: { temper: w.rimTemper, doctrine: w.rimDoctrine, intent: w.rimIntent },
        supply: Math.floor(w.supply.navy),
        selected: [...ui.sel], target: ui.target,
        // A play or card waiting for its target, and what the drag in hand would order if let go now.
        aim: ui.aim?.name ?? null,
        huddle: ui.huddle ? { why: ui.huddle.why, calls: ui.huddle.calls.map((c) => ({ play: c.play, line: c.line, target: c.target })) } : null, drag: gesture ? previewWords(w, previewOf(w, gesture)) || null : null,
        ships: w.ships.map((s) => shipState(w, s)), wings: w.wings.map((g) => wingState(w, g)),
        ground: w.ground ? { exits: w.ground.exits, belts: w.ground.belts.map((b) => ({ side: b.side, paths: b.paths.map((p) => ({ at: p.at, known: p.known.navy })) })), anomalies: w.ground.anomalies.map((a) => ({ kind: a.read.navy ? a.kind : null, nature: a.read.navy ? a.nature : null, x: Math.round(a.x), z: Math.round(a.z), r: a.r, taken: a.taken })), hidden: { ours: w.ground.hidden.rim.size, theirs: w.ground.hidden.navy.size } } : null,
        torps: w.torps.length, stats: w.stats, comms: w.comms.slice(-5),
        field: w.field ? {
          supply: Math.floor(w.supply.navy), sensors: w.field.tier.navy, pingReady: Math.max(0, Math.ceil(w.field.ping.ready - w.t)), heldSince: w.field.heldSince,
          points: w.field.points.map((p) => ({ name: p.name, owner: p.owner, hold: Math.round(p.hold * 100) / 100 })),
          sees: [...w.field.sees.navy], known: [...w.field.known.navy.keys()], mines: { all: w.field.mines.length, seen: w.field.mines.filter((m) => w.field!.sees.navy.has(m.id)).length },
        } : null,
      } : null,
      chase: chase.state(),
      story: story.state(),
      sound: sound.state(),
    };
  },
  quick: (seed = 1) => { startQuick(seed); return harness.state(); },
  /** Alkatra, and a call in it with `home` wings kept back. Answers `World.call`. */
  alkatra: (seed = 1) => { startAlkatra(seed); return ui.w!.call; },
  sideCall: (id: CallId, home = 1) => { if (ui.w) makeCall(ui.w, id, home); return ui.w?.call; },
  /** Read every unknown contact on the table, as a Scob on each would. Answers what they are. */
  read: () => { for (const a of ui.w?.ground?.anomalies ?? []) a.read.navy = true; return harness.state().battle?.ground?.anomalies ?? []; },
  /** The Launch control (↵), as a player presses it: the picked wings off the deck (#6824). */
  launch: () => { launchOrder(); return harness.state().battle; },
  /** The Table, as the menu opens it; answers what is on its board. */
  table: () => { openTable("menu"); return tableState(); },
  /** Every kept card, which are in the hand, and this battle's sketches. */
  cards: () => ({ ...loadBook(), sketches: ui.sketches.map((s) => s.arms) }),
  /** Keep a card: its arms are a role and points [toward the target's bow, to its starboard]. Answers its id. */
  save: (name: string, arms: { role: string; pts: [number, number][] }[]) => {
    const card = Card({ id: fresh(loadBook()).id, name, arms: arms.map((a) => ({ role: a.role, pts: a.pts.map(([f, s]) => ({ f, s })) })) });
    keepCard(card);
    // Mid-battle, the new hand is there at once.
    if (ui.w && ui.screen === "battle") { ui.w.hand = handCards(loadBook()); buildHand(ui.w); }
    return card.id;
  },
  /** Call a card in the hand (id or name) on a ship, as its key does. */
  call: (card: string, target?: number) => { if (target) ui.target = target; playCard(card); return ui.banner.text; },
  /** Fly a kept card through the Test button's drills. */
  test: (card: string) => { const c = loadBook().cards.find((c) => c.id === card || c.name === card); return c ? testCard(c) : "no such card"; },
  /** A level, by its number (1 is the first) or id; state().level says which and what it teaches. */
  level: (n: number | string = 1, seed = 1) => { const i = typeof n === "number" ? n - 1 : LEVELS.findIndex((l) => l.id === n); playLevel(i, seed); return harness.state(); },
  /** What the player has opened: plays, shapes and press triggers, and whether the testing switch has opened all. */
  earned: () => { const o = openNow(); return { plays: [...o.plays], shapes: [...o.shapes], press: [...o.press], all: allOpen() }; },
  /** The testing switch: every play open (`false` puts back what was won). */
  unlockAll: (on = true) => { setAllOpen(on); ui.open = openNow(ui.kind === "level" ? LEVELS[ui.level].id : undefined); if (ui.w) buildPlays(); return harness.earned(); },
  levels: () => LEVELS.map((l, i) => ({ n: i + 1, id: l.id, name: l.name, stars: l.stars, teaches: l.teaches, cleared: cleared().has(l.id) })),
  armada: (seed = 1) => { startArmada(seed); return harness.state(); },
  /** The theater: the whole Alkatra system in the fog. */
  theater: (seed = 1) => { startTheater(seed); return harness.state(); },
  /** The sensor ship's ping (K). Answers why not, or "". */
  ping: () => { const w = ui.w; return w ? ping(w) : "no battle"; },
  /** Call a tender in through the lane (⇧T). Answers why not, or "". */
  tender: () => { const w = ui.w; return w ? callTender(w, "navy") : "no battle"; },
  /** Spend supply on thermal sensors (J), in the theater. Answers why not, or "". */
  buy: () => { const w = ui.w; return w ? fitSensors(w, "navy") : "no battle"; },
  /** Queue a wing (interceptor | bomber | escort, scout in the theater) on one of your yards (the flagship by default). Answers why not, or "". */
  queue: (role: Role, id?: number) => { const w = ui.w, s = w && (id ? ship(w, id) : flagship(w)); return w && s ? queueWing(w, s, role) : "no battle"; },
  /** Take a wing off a yard's queue (the last by default), its supply back. Answers why not, or "". */
  unqueue: (id?: number, i?: number) => { const w = ui.w, s = w && (id ? ship(w, id) : flagship(w)); return w && s ? cancelWing(w, s, i) : "no battle"; },
  /** Pick what a drag box over these screen pixels would. */
  box: (x1: number, y1: number, x2: number, y2: number) => { boxSelect(x1, y1, x2, y2, false); return [...ui.sel]; },
  /** A new chase to the Core, on its screen. */
  campaign: (seed = 1) => { chase.open(seed); return chase.state(); },
  /** Fight the phase the chase is at (picket, line, anchorage). */
  engage: () => { chase.engage(); return harness.state(); },
  /** Between systems: wait so many watches (the "jump in before here" mark by default), then jump. */
  jump: (watches?: number) => { chase.wait(watches); return chase.state(); },
  /** Between systems, when offered: fight a bonus mission ("convoy", "rescue"), or skip it (null). */
  mission: (id: "convoy" | "rescue" | null) => { chase.mission(id); return harness.state(); },
  /** Pick wings or ships by id (state().battle.wings / ships). */
  select: (...ids: number[]) => { ui.sel = new Set(ids); return [...ui.sel]; },
  mark: (id: number) => { ui.target = id; },
  play: (id: PlayId, target?: number) => { if (target) ui.target = target; firePlay(id); return ui.banner.text; },
  /** How hard (Shift+A S D): probe, steady or allin. */
  push: (p: Push) => setPush(p),
  formation: (f: Formation) => setFormation(f),
  /** Climb (1) or dive (-1) the picked wings a layer, as / and , do. */
  layer: (by: -1 | 1) => setLayers(by),
  flagship: (o: "broadside" | "rake" | "hold") => flagshipOrder(o),
  /** Send the boarding shuttles at a ship dead in the water (O). Answers why not, or "". */
  board: (id: number) => { const w = ui.w; return w ? board(w, id) : "no battle"; },
  lane: () => laneOrder(),
  /** Where a sim point is on screen, in page pixels (to aim a real mouse or finger at a ship or wing). */
  screen: (x: number, z: number) => { const r = canvas.getBoundingClientRect(), p = bridge.toScreen(x, z, r.width, r.height); return { x: Math.round(r.left + p.x), y: Math.round(r.top + p.y) }; },
  /** Drag on the table from one sim point to another, as a finger or mouse would (the same pointer events), held
   *  `holdMs` first. `release: false` leaves it held, so state().battle.drag and a probe shot show the preview. */
  drag: async (from: [number, number], to: [number, number], o: { holdMs?: number; release?: boolean; pointer?: "mouse" | "touch" } = {}) => {
    const at = (p: [number, number]) => harness.screen(p[0], p[1]);
    const fire = (type: string, p: { x: number; y: number }) => canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: o.pointer ?? "touch", isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: p.x, clientY: p.y }));
    const a = at(from), b = at(to);
    fire("pointerdown", a);
    if (o.holdMs) await new Promise((r) => setTimeout(r, o.holdMs));
    for (let i = 1; i <= 8; i++) fire("pointermove", { x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 });
    const shown = harness.state().battle?.drag ?? null;
    if (o.release !== false) fire("pointerup", b);
    return shown;
  },
  /** Order the selection at a sim point (what a right-click does). */
  orderAt: (x: number, z: number) => orderAt(x, z),
  power: (p: Power) => power(p),
  /** Draw a play through sim points [x, z][] for the picked wings (what a right-drag does); `join` adds an arm. */
  draw: (pts: [number, number][], join = false) => { drawnPlay(pts.map(([x, z]) => ({ x, z })), join); return ui.banner.text; },
  /** Run the battle `seconds` ahead at once (paused or not); it stops where a story scene starts. */
  /** `plan`: in a level, its intended play flies it (what the level test runs). */
  run: (seconds: number, plan = false) => { const w = ui.w; if (!w) return null; const own = plan && ui.kind === "level" ? [LEVELS[ui.level].plan] : []; for (let i = 0; i < seconds / DT && !w.outcome && !story.busy && !chase.holding(w); i++) { step(w, [...own, ...brainsOf(w)]); battleBeats(w); } drawHud(w); chase.hud(w); return harness.state().battle; },
  /** Answer the Director's order at the Core ("obey", "cover" or "refuse"): false if nothing is asked. */
  pass: (choice: "obey" | "cover" | "refuse") => chase.pass(choice),
  /** The story scenes: on or off (`on` sets it), which have played this run, and the one playing. */
  /** The battle's set pieces: on, off, or whether they are. */
  moments: (on?: boolean) => { if (on !== undefined) story.moments = on; return story.moments; },
  /** Put a set piece of the battle up now: "lost", "mine", "charge" or "crippled", on a ship by id. False if it can't. */
  moment: (kind: MomentKind, id: number) => { const w = ui.w, piece = w && setPiece(w, { kind, ship: id }); return !!piece && story.moment(piece); },
  scenes: (on?: boolean) => { if (on !== undefined) story.on = on; return story.state(); },
  look: (l: Look) => bridge.setLook(l),
  pause: (on = true) => { ui.paused = on; },
  /** Open the huddle's sheet now, as a turn of the battle does (#7707). Answers its calls. */
  huddle: (why = "The bridge reads the battle.") => { openHuddle(why); return harness.state().battle?.huddle ?? null; },
  /** Point the camera at a sim point, `dist` out. */
  camera: (x: number, z: number, dist?: number, yaw?: number) => { ui.ride.on = false; bridge.view.x = x; bridge.view.z = z; if (yaw !== undefined) bridge.view.yaw = yaw; if (dist) bridge.view.dist = clampDist(dist); return { ...bridge.view }; },
};
window.fleetCommander = harness;

const PREFIX = "fleet_commander";
const words = (id: string) => $(id).textContent?.trim() ?? "";
addCommands([
  howToPlay(PREFIX, () => ({ goal: words("goal"), desktop: words("desktop"), phone: words("phone"), first: "Press Quick battle." })),
  { name: `${PREFIX}_start`, title: "Start a quick battle", group: "Play", description: "Start the quick battle (one destroyer, six wings, a Lumidian base). Answers with the state.", execute: () => harness.quick(1) },
  { name: `${PREFIX}_state`, title: "Look at the battle", group: "Play", description: "The battle now: time, outcome, focus, the planet's base, every ship and wing with its order, the Liberation admiral's temper and doctrine, and the campaign sector.", annotations: { readOnlyHint: true }, execute: () => harness.state() },
]);
addCommands([
  { name: `${PREFIX}_table`, title: "Open the Table", group: "Playbook", description: "Open the playbook screen: draw a play round a dummy target, keep it, test it. Answers what is on the board.", execute: () => harness.table() },
  { name: `${PREFIX}_cards`, title: "List play cards", group: "Playbook", description: "Every kept play card, the ids in your hand (keys 7 8 9 0) and this battle's sketches.", annotations: { readOnlyHint: true }, execute: () => harness.cards() },
  { name: `${PREFIX}_call`, title: "Call a play card", group: "Playbook", description: "Call a card in your hand, by name or id, on the marked Lumidian ship. The wings hear it in half a second.", ask: "Card name", inputSchema: { type: "object", properties: { card: { type: "string" } }, required: ["card"] }, execute: (args) => { const c = field(args, "card"); return typeof c === "string" ? harness.call(c) : "which card?"; } },
  { name: `${PREFIX}_unlock_all`, title: "Unlock every play (testing)", group: "Playbook", description: "Open every play, shape and press trigger, whatever levels were won. Run it again to put back what was won.", execute: () => harness.unlockAll(!allOpen()) },
  { name: `${PREFIX}_keep_sketch`, title: "Keep the last sketch as a card", group: "Playbook", description: "Save the last route drawn onto a ship in this battle as a play card.", execute: () => { const s = ui.sketches[ui.sketches.length - 1]; if (!s) return "nothing sketched"; const made = fresh(loadBook()); keepCard({ ...made, arms: s.arms }); return made.name; } },
]);
mountPalette();
// ?scene=<name>&t=<s>, window.__scenes, and each scene at its beat (src/story/). The battle's banner comes back after one.
const story = mountStory(sound, () => { if (ui.screen === "battle" && ui.banner.text) flash(ui.banner.text); });

/** The menu's buttons: each its symbol and key; the line that says what it is goes in the tooltip. */
const MENU: [id: string, glyph: IconNode, key: string][] = [
  ["alkatra", Crosshair, "1"], ["theater", Orbit, "2"], ["play", Swords, "3"], ["campaign", MapIcon, "4"], ["armada", ShipGlyph, "5"], ["levels", ListOrdered, "6"], ["open-table", NotebookPen, "7"],
];
function buildMenu() {
  for (const [id, glyph, key] of MENU) {
    const b = $(id), name = b.querySelector("b")!.textContent ?? "", more = b.querySelector("small")!.textContent ?? "";
    b.insertAdjacentHTML("afterbegin", icon(glyph, 34));
    b.insertAdjacentHTML("beforeend", `<kbd aria-hidden="true">${key}</kbd>`);
    retip(b, name, more, key);
  }
  dress($("help"), { glyph: CircleHelp, name: "How to play", more: words(matchMedia("(pointer: coarse)").matches ? "phone" : "desktop"), key: "?" });
  dress($("levels-back"), { glyph: ArrowLeft, name: "Menu", key: "Esc" });
  dress($("again"), { glyph: NotebookPen, name: "The Table", more: "Keep a sketch, change your hand, then on to the next battle.", key: "↵" });
  dress($("to-menu"), { glyph: House, name: "Menu", key: "Esc" });
  dress($("look"), { glyph: Layers, name: "View", word: "View", more: "Holo table or cinema.", key: "L", size: 18 });
  dress($("quit"), { glyph: LogOut, name: "Leave the battle", word: "Leave", key: "Esc", size: 18 });
  const help = $("help");
  $("view-btns").prepend(sound.button("icon", { key: "⇧M" }));
  const row = Object.assign(document.createElement("div"), { className: "menu-row" });
  $("help").replaceWith(row);
  row.append(help, sound.button("ib menu-mute"));
  $("speed").innerHTML = `1x${'<kbd aria-hidden="true">.</kbd>'}`;
  retip($("speed"), "Battle speed", "1x, 2x or 4x.", ".");
}

// The keys of the screens that aren't a battle (the Table has its own).
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat || (e.target instanceof Element && e.target.closest(".rb-pal, input"))) return;
  const key = e.key.toUpperCase(), press = (el: Element | null | undefined) => { if (el instanceof HTMLElement) { e.preventDefault(); el.click(); } };
  if (ui.screen === "menu") { const m = MENU.find((m) => m[2] === key); press(m ? $(m[0]) : key === "?" ? $("help") : null); }
  else if (ui.screen === "levels") { const i = key.length === 1 ? LEVEL_KEYS.indexOf(key) : -1; press(key === "ESCAPE" ? $("levels-back") : $("level-rows").querySelectorAll("button")[i]); }
  // A focused button already takes Enter itself.
  else if (ui.screen === "report") press(key === "ESCAPE" ? $("to-menu") : key === "ENTER" && !(e.target instanceof HTMLButtonElement) ? $("again") : null);
});

async function boot() {
  const back = await finishSignIn();
  if (back?.error) $("note").textContent = back.error;
  accountChip($("account"), {});
  mountTips();
  buildMenu();
  // The yard row: a press queues or cancels at once (the row is redrawn as a build goes, which would lose a click).
  $("roster").addEventListener("pointerdown", (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>("[data-yard], [data-cancel]") : null;
    if (!b || b.disabled || e.button !== 0) return;
    e.preventDefault();
    const [id, what] = (b.dataset.yard ?? b.dataset.cancel ?? "").split(":");
    if (b.dataset.yard) yard(Number(id), what as Role); else unqueue(Number(id), Number(what));
  });
  mountRoster($("roster"), {
    pick: (id, add) => { if (!add) ui.sel.clear(); if (add && ui.sel.has(id)) ui.sel.delete(id); else ui.sel.add(id); },
    move: (id, onto) => { const w = ui.w; if (w) moveRow(w, rosterList(w).map((it) => it.id), id, onto); },
  });
  // Each panel's height, so the ones under it can sit clear of it.
  const HUD_SIZED = ["top", "aim", "deck", "roster", "theirs"];
  const sizes = new ResizeObserver(() => { for (const id of HUD_SIZED) $("hud").style.setProperty(`--${id}-h`, `${$(id).offsetHeight + 8}px`); });
  for (const id of HUD_SIZED) sizes.observe($(id));
  chase = mountChase($("sector"), $("hud"), {
    fight: (w, line) => { startBattle(w, "campaign"); flash(line); },
    menu: () => show("menu"),
    show: () => show("sector"),
    // A new chase is a new run: every scene may play once more, the bridge first.
    opened: () => { story.newRun(); story.dressed = { "cast.commander": careerAt(0).person }; story.beat("bridge-establish"); },
    // The Director calls you in between the second system and the third; the Vox of Lumaria hails the fourth.
    jumped: (from, to) => { story.dressed = { "cast.commander": careerAt(to).person }; if (from < 2 && to >= 2) story.beat("director-audience"); if (from < 3 && to === 3) story.beat("datrino-broadcast", {}, { "cast.captain": "cast.speaker" }); },
  });
  $("alkatra").addEventListener("click", () => startAlkatra(Date.now() >>> 0));
  $("callpanel").addEventListener("click", (e) => callPanel.click(ui.w, e.target));
  $("play").addEventListener("click", () => startQuick(Date.now() >>> 0));
  $("armada").addEventListener("click", () => startArmada(Date.now() >>> 0));
  $("theater").addEventListener("click", () => startTheater(Date.now() >>> 0));
  $("campaign").addEventListener("click", startCampaign);
  $("levels").addEventListener("click", () => show("levels"));
  $("open-table").addEventListener("click", () => openTable("menu"));
  $("hand").addEventListener("pointerover", (e) => { const b = e.pointerType === "mouse" && e.target instanceof Element ? e.target.closest<HTMLElement>("[data-card]") : null; if (b) ghost(b.dataset.card!); });
  $("hand").addEventListener("pointerout", (e) => { if (e.pointerType === "mouse") ghost(ui.aim?.k === "card" ? ui.aim.id : ""); });
  $("huddle").addEventListener("click", (e) => { const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-call]") : null; if (b) callHuddle(Number(b.dataset.call)); });
  $("levels-back").addEventListener("click", () => show("menu"));
  $("level-rows").addEventListener("click", (e) => { const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-level]") : null; if (b) playLevel(Number(b.dataset.level), 1); });
  $("again").addEventListener("click", () => openTable("report"));
  $("to-menu").addEventListener("click", () => show("menu"));
  $("quit").addEventListener("click", leave);
  $("speed").addEventListener("click", cycleSpeed);
  $("look").addEventListener("click", toggleLook);
  $("foresight").addEventListener("click", () => power("foresight"));
  $("trance").addEventListener("click", () => power("trance"));
  $("voice").addEventListener("click", () => power("voice"));
  const look = (params.get("look") ?? localStorage.getItem("fleet-commander.look")) as Look | null;
  if (look === "holo" || look === "cinema") bridge.setLook(look);
  fit();
  // A menu backdrop: the quick battle, already under way.
  ui.w = quick(3);
  for (let i = 0; i < 300; i++) { autoCommander(ui.w); step(ui.w, brains); }
  bridge.view = { ...bridge.view, x: 200, z: 100, dist: 2200 };
  const go = params.get("battle") ?? params.get("mode");
  if (go === "quick" || go === "1") startQuick(Number(params.get("seed") ?? 1));
  else if (go === "alkatra") startAlkatra(Number(params.get("seed") ?? 1));
  else if (go === "armada") startArmada(Number(params.get("seed") ?? 1));
  else if (go === "theater") startTheater(Number(params.get("seed") ?? 1));
  else if (go === "campaign") startCampaign();
  else if (go === "levels") show("levels");
  else if (go === "level") { const n = params.get("level") ?? "1"; const i = LEVELS.findIndex((l) => l.id === n); playLevel(i >= 0 ? i : Number(n) - 1, Number(params.get("seed") ?? 1)); }
  requestAnimationFrame(frame);
}

void boot();
