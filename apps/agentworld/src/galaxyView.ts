// Agent Galaxy in the page: everyone's land in one 3D scene (land3d.ts), butted edge to edge. You are a robot you
// build (robotShop.ts: it opens the first time, and from its button and Cmd+K); WASD, the arrow keys or the touch stick walk you, straight from your land onto your neighbour's. You arrive with a
// cloud over everything but your own land, and it lifts.
// - Before your first visit you sign for your land, and each nearby plot's sign stands on it (signs.ts).
// - A plot's land is asked of its world (@world/kit) in a hidden sealed frame and comes back as shapes: yours, and
//   those around you from what their rooms last saved (GET /api/galaxy/world/<id>, checked with the Page Schema).
//   A neighbour's code never runs in the shared scene. A world without land shows its picture on the ground
//   (GET /api/galaxy/picture/<id>); an empty plot is open land, with a sign next to you.
// - The twelve wonders round the city (wonders.ts) are kit worlds this page carries (wonderWorlds.ts), read the same way
//   whenever they are in view, and their movers, bounce and chimes play back here.
// - The page saves its world to the server after each change that lands (PUT /api/r/<room>/world).
// ProfilePage's Model says whether the galaxy is up (its button, Cmd+K and window.agentGalaxy all send the same
// message); this layer is the mount of the page's `[data-galaxy="on"]` element (ShowGalaxy), up as long as it is.
import { check } from "@rustybuns/util/guard";
import { getJson } from "@rustybuns/util/http";
import { connectSocket, type Link } from "@rustybuns/util/socket";
import { Mount } from "@effect/ui";
import { Effect, Option, Queue, Schema } from "effect";
import { currentPage, unsavedKey, watchPage } from "./agent.ts";
import { COMMON_CITY } from "./commonCity.ts";
import { cameBy, type Land, PLOT, pose, walkable } from "./land.ts";
import { answer, card, carried, type Go, heights, newGo, score, shut, sing, step, talking, talkKey } from "./play.ts";
import { coverFrames, soundButton, soundOn } from "./sound.ts";
import type { Content, Person, Scene3d } from "./land3d.ts";
import { cellOf, Claimed, FromGalaxy, keptFree, type Look, lookOf, type Plot, Plots, Robot, type ToGalaxy, VIEW_MAX, type Walker } from "./galaxy.ts";
import { copyInvite, dropInvite, heldInvite } from "./invite.ts";
import { ROBOT_ICON, robotShop, type RobotShop } from "./robotShop.ts";
import { listing, Page } from "./page.ts";
import { bearer } from "./account.ts";
import { galaxyLock } from "./lock.ts";
import { type GallerySigns, gallerySigns } from "./signs.ts";
import { SignReply } from "./sign.ts";
import { passportState, type PassportView, passportView } from "./passportView.ts";
import { nearestFirst } from "./nearestFirst.ts";
import { wonderById } from "./wonders.ts";

/** Asks for the galaxy (true) or the way back (false), from Cmd+K and window.agentGalaxy: ProfilePage listens. */
export const galaxyAsks = Effect.runSync(Queue.unbounded<boolean>());

/** Plots a second, walking; how often a position goes out; seconds for the cloud to lift. */
const SPEED = 0.16, SEND_MS = 100, LIFT_S = 2.2;

type Live = { kind: "mine" | "city" | "neighbour" | "picture" | "wonder" | "empty"; id: string | null; files: { path: string; bytes: number }[] };
interface G {
  layer: HTMLDivElement; canvas: HTMLCanvasElement; where: HTMLParagraphElement;
  three: typeof import("./land3d.ts") | null; scene: Scene3d | null; lift: number; since: number;
  me: Claimed | null; error: string | null; ready: Promise<void>;
  plot: { x: number; y: number }; pos: { x: number; z: number }; cam: { x: number; z: number } | null;
  plots: Map<string, Plot>; players: Map<string, Walker>; live: Live;
  link: Link<ToGalaxy> | null; keys: Set<string>; stick: { x: number; z: number };
  raf: number; sentAt: number; sent: string; token: number; moving: Promise<void>;
  signs: GallerySigns; done: boolean;
  /** The plot whose ride (the kit's `ride`) carries you, and how high it holds you; null when you walk. */
  riding: string | null; rideY: number;
  /** Your go at the game of the land you stand on (the kit's `goal` and the rest), dropped as you leave it. */
  go: { land: Land; plot: string; s: Go; t: number } | null; board: HTMLElement; talk: HTMLElement;
  /** The ride's clock (seconds) when you were last seen standing at its stop; null when you aren't. */
  waited: number | null;
  /** Your passport's button and card (passportView.ts). */
  passport: PassportView;
  /** Your robot, the builder when it is up, and whether it should open by itself (you've never built one). */
  look: Look | null; shop: RobotShop | null; fresh: boolean;
  off: (() => void)[];
}

const key = (x: number, y: number) => `${x},${y}`;
const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;
const decodePage = Schema.decodeUnknownOption(Page);

// ---------- saving the world for the neighbours ----------

const saveWorld = (room: string, page: Page | null) => page
  ? fetch(`/api/r/${room}/world`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(page) }).then((r) => {
    if (r.ok && currentPage() === page) try { localStorage.removeItem(unsavedKey(room)); } catch { /* private window */ }
    return r.ok;
  }, () => false)
  : Promise.resolve(false);

/** Send the world after each change that lands, a second after the last one (an agent writes files in a row). */
function keepSaved(room: string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const send = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void saveWorld(room, currentPage()).then((ok) => { if (!ok) timer = setTimeout(() => void saveWorld(room, currentPage()), 4000); }), 1000);
  };
  watchPage(send);
  // A change the last visit never got to the server.
  try { if (localStorage.getItem(unsavedKey(room)) !== null) send(); } catch { /* private window */ }
}

// ---------- the land ----------

/** Each world's land, once asked (by plot id): null for one with none. Kept while the page is open, so going back to
 *  the galaxy is at once; your own is forgotten when your world changes. */
const lands = new Map<string, Land | null>();
const asked = new Map<string, Promise<Land | null>>();
/** Worlds are read three at a time, each in its own hidden frame: the land nearest to where you stand now goes next. */
const reading = nearestFirst(3);
let myPlot: string | null = null;
/** The level you are in, behind a door of the land you stand on (the kit's `level`): only you see it, till you leave. */
let deepest = 0, deep: { id: string; plot: Plot; land: Land } | null = null;
/** The land with this plot id as you see it. */
const landFor = (id: string | null | undefined) => (!id ? null : deep?.id === id ? deep.land : lands.get(id));
const forget = (id: string) => { lands.delete(id); asked.delete(id); if (deep?.id === id) deep = null; };

/** Your plot: the server hands one to a signed-in person whose world is made and who has signed, the same one each time.
 *  An invite this browser holds (invite.ts) asks for the plot it names; once a plot is held it is spent. */
const claim = async (room: string) => {
  const got = await getJson("/api/galaxy/claim", Claimed, { method: "POST", headers: { ...await bearer(), "content-type": "application/json" }, body: JSON.stringify({ room, invite: heldInvite() }) });
  if (got) dropInvite();
  return got;
};
/** An open plot kept for invites: the only kind an invite can be to. */
const invitable = (p: { x: number; y: number }) => keptFree(cellOf(p.x, p.y));
/** Your robot as your account keeps it. */
const keptRobot = async () => getJson("/api/galaxy/robot", Robot, { headers: await bearer() });

// ---------- ready before the click ----------

/** The galaxy built hidden before you press Galaxy (preloadGalaxy): three.js and a scene on a canvas nobody sees yet;
 *  signed for your land already, your plot, the plots around it, your robot and their lands too; not yet, your own
 *  land read from your world (`early`), to go on your plot once you've signed. The click then only shows it. */
interface Warm {
  three: NonNullable<G["three"]>; canvas: HTMLCanvasElement; scene: Scene3d; plot: { x: number; y: number };
  me: Claimed | null; around: readonly Plot[] | null; kept: Awaited<ReturnType<typeof keptRobot>>;
  early: { page: Page | null; land: Promise<Land | null> } | null;
}
let warm: Warm | null = null, warming: Promise<Warm | null> | null = null, home = "", hurry = false, gen = 0;
/** none: not asked (or let go); warming; ready (lands read, scene built); used (a visit took it). */
let preload: "none" | "warming" | "ready" | "used" = "none";
const stage = () => preload;

/** A quiet moment of the browser, so getting the galaxy ready never makes your world's frame stutter. Once you've
 *  pressed Galaxy, at once. */
const idle = () => hurry ? Promise.resolve() : new Promise<void>((r) => {
  if ("requestIdleCallback" in window) requestIdleCallback(() => r(), { timeout: 400 });
  else setTimeout(r, 30);
});

/** Get the galaxy ready before the click: on hover, focus or touch of the Galaxy tile, and a moment after your world
 *  is made. Only once it is open to you (signed in, world made), and only once: a second ask gets the first one's
 *  promise. Resolves when the scene (and your plot, if you've signed) is ready; the lands keep coming in after. */
export function preloadGalaxy(): Promise<Warm | null> | null {
  if (galaxyLock.why !== null || !home || g) return null;
  if (warming) return warming;
  const mine = ++gen, live = () => gen === mine, taken = () => stage() === "used";
  preload = "warming";
  const failed = () => { if (live()) { warming = null; preload = "none"; } return null; };
  warming = (async (): Promise<Warm | null> => {
    await idle();
    // Saved first, so a neighbour who walks in right away sees it.
    await saveWorld(home, currentPage());
    const three = await import("./land3d.ts").catch(() => null);
    if (!three || !live()) return failed();
    // Signed for your land already: your plot can be claimed now. Not yet: the pad comes up on the click.
    const sign = await getJson("/api/galaxy/sign", SignReply, { headers: await bearer() });
    const me = sign && sign.strokes !== null ? await claim(home) : null;
    if (!live()) return failed();
    const [around, kept] = me ? await Promise.all([getJson(`/api/galaxy/plots?x=${me.x}&y=${me.y}&r=${VIEW_MAX}`, Plots), keptRobot()]) : [null, null];
    if (!live()) return failed();
    if (me) myPlot = me.id;
    await idle();
    const canvas = document.createElement("canvas");
    const page = currentPage();
    const w: Warm = {
      three, canvas, scene: three.scene3d(canvas), plot: me ? { x: me.x, y: me.y } : { x: 0, y: 0 }, me, around: around?.plots ?? null, kept,
      early: me ? null : { page, land: idle().then(() => (page ? three.landOf(page, `/api/r/${home}/files/`) : null)).catch(() => null) },
    };
    warm = w;
    // The plots, yours first, one quiet moment each; the lands around you are read as they come.
    void (async () => {
      const plots = me ? [...(w.around ?? [])].sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)) : [];
      for (const p of plots) { await idle(); if (!live() || taken()) return; show(w, p); }
      if (me) await Promise.all(plots.filter((p) => p.id && !p.city && near(p, me)).map((p) => read(p, p.id!, three)));
      else await w.early?.land;
      if (!live() || taken()) return;
      for (const p of plots) show(w, p);
      // One hidden frame, so the GPU has its shaders before the click.
      await idle();
      if (live() && stage() === "warming") {
        w.scene.draw(innerWidth, innerHeight, [], { x: w.plot.x + 0.5, z: w.plot.y + 0.5 }, w.plot, 0, null);
        preload = "ready";
      }
    })();
    return w;
  })().catch(failed);
  return warming;
}

/** Leaving the page: whatever was being got ready is let go. */
function letGo() {
  gen++;
  if (warm && g?.scene !== warm.scene) warm.scene.dispose();
  warm = null; warming = null;
  if (preload !== "used") preload = "none";
}

/** A wonder's world, loaded with the galaxy and never from a room. */
const wonderPage = async (id: string): Promise<Page | null> => (await import("./wonderWorlds.ts")).wonderPage(id);
const savedWorld = async (id: string) => Option.getOrNull(decodePage(await fetch(`/api/galaxy/world/${id}`).then((r) => (r.ok ? r.json() : null), () => null)));

/** A plot's land out of its world, or the level behind one of its doors. */
async function landIn(id: string, three: NonNullable<G["three"]>, level: string | null = null): Promise<Land | null> {
  const page = id === myPlot ? currentPage() : wonderById(id) ? await wonderPage(id) : await savedWorld(id);
  if (!page) return null;
  // Your own models by your room, anyone else's by their plot's public id: never by their room.
  return id === myPlot ? three.landOf(page, `/api/r/${home}/files/`, Infinity, level) : three.landOf(page, `/api/galaxy/file/${id}/`, three.NEIGHBOUR_BYTES, level);
}

function read({ x, y }: Plot, id: string, three: NonNullable<G["three"]>): Promise<Land | null> {
  const had = asked.get(id);
  if (had) return had;
  const far = () => { const at = g?.me ? g.plot : warm?.plot; return at ? Math.hypot(x - at.x, y - at.y) : 0; };
  const next: Promise<Land | null> = reading(far, async () => {
    // Forgotten while it waited: whoever asked since gets the fresh one.
    if (asked.get(id) !== next) return null;
    // Nobody in the galaxy by the time its turn came: ask again next time.
    if (!g && !warm) { asked.delete(id); return null; }
    await idle();
    const land = await landIn(id, three);
    if (asked.get(id) === next) lands.set(id, land);
    return land;
  }).catch(() => null);
  asked.set(id, next);
  return next;
}

/** Put a plot in the scene: its land if its world has some, else its picture, the town, or open ground. */
function show(s: Pick<G, "scene" | "plot" | "three"> & { signs?: GallerySigns }, p: Plot) {
  const next = Math.abs(p.x - s.plot.x) <= 1 && Math.abs(p.y - s.plot.y) <= 1;
  s.signs?.plot(p, next);
  const set = (shows: string, content: Content) => s.scene?.setPlot(p.x, p.y, shows, content);
  if (p.city) return set("town", { kind: "town" });
  const sign = next && invitable(p);
  if (!p.id) return set(sign ? "open:sign" : "open", { kind: "open", sign });
  const id = p.id, known = landFor(id);
  if (known) return set(`land:${id}${deep?.id === id ? `:${deepest}` : ""}`, { kind: "land", land: known });
  // A wonder has no picture: open ground until it is read, and it is read wherever it is in view.
  const wonder = wonderById(id) !== undefined;
  if (wonder) { if (!s.scene?.shows()[`${p.x},${p.y}`]) set("open", { kind: "open", sign: false }); }
  // Something at once, and the land when its world has said it. Only the plots around you are read.
  else if (!s.scene?.shows()[`${p.x},${p.y}`] || known === null) set(`picture:${id}`, { kind: "picture", url: `/api/galaxy/picture/${id}` });
  if (known === null || (!next && !wonder) || !s.three) return;
  // Into whichever visit is up when it answers.
  void read(p, id, s.three).then((land) => { if (land) (g?.scene ?? warm?.scene)?.setPlot(p.x, p.y, `land:${id}`, { kind: "land", land }); });
}

const visible = (g: G) => [...g.players.values()].filter((p) => p.id !== g.me?.id && near(p, g.plot));

// ---------- walking ----------

const WHERE: Record<Live["kind"], string> = {
  mine: "Your land", city: "The common town",
  neighbour: "A neighbour's land", picture: "A neighbour's land", wonder: "A wonder of the galaxy", empty: "Open land: room for someone",
};

/** You stepped onto (or came into) a plot: what's around, what it is, and the land to show. */
async function onPlot(g: G, ready?: readonly Plot[]) {
  const t = ++g.token;
  const { x, y } = g.plot;
  const around = ready ? { plots: ready } : await getJson(`/api/galaxy/plots?x=${x}&y=${y}&r=${VIEW_MAX}`, Plots);
  if (t !== g.token) return;
  if (around) g.plots = new Map(around.plots.map((p) => [key(p.x, p.y), p]));
  // Yours first, then outward.
  for (const p of [...g.plots.values()].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))) show(g, p);
  const here = g.plots.get(key(x, y));
  const own = currentPage();
  if (g.me && x === g.me.x && y === g.me.y && own) g.live = { kind: "mine", id: g.me.id, files: listing(own) };
  else if (here?.city) g.live = { kind: "city", id: "city", files: listing(COMMON_CITY) };
  else if (here?.id && wonderById(here.id)) {
    const page = await wonderPage(here.id);
    if (t !== g.token) return;
    g.live = { kind: "wonder", id: here.id, files: page ? listing(page) : [] };
  } else if (here?.id) {
    const page = await savedWorld(here.id);
    if (t !== g.token) return;
    g.live = page ? { kind: "neighbour", id: here.id, files: listing(page) } : { kind: "picture", id: here.id, files: [] };
  } else g.live = { kind: "empty", id: null, files: [] };
  g.where.textContent = wonderById(g.live.id)?.name ?? WHERE[g.live.kind];
  // A neighbour's world, never yours, the town or open land: it goes in your passport.
  if (g.live.id && (g.live.kind === "neighbour" || g.live.kind === "picture")) void g.passport.stamp(g.live.id);
}

/** Whether you may stand at (x, z) in plots across the galaxy: not inside a wall its land's world put up (the kit's
 *  `block`, buildings, tall boxes). Lands not read yet have none. */
function free(g: G, x: number, z: number) {
  const px = Math.floor(x), pz = Math.floor(z), id = g.plots.get(key(px, pz))?.id;
  const land = landFor(id);
  if (g.go && land?.game && g.go.land === land && shut(land.game, g.go.s, (x - px - 0.5) * PLOT, (z - pz - 0.5) * PLOT)) return false;
  return walkable(land, x - px, z - pz);
}

/** Walk by (dx, dz) plots: off an edge, onto the plot next door from its opposite edge. A wall stops you, and you slide
 *  along it; standing in one already (a world rebuilt round you), you can walk out. */
function move(g: G, dx: number, dz: number): Promise<void> {
  const x = g.plot.x + g.pos.x, z = g.plot.y + g.pos.z;
  if (free(g, x, z) && !free(g, x + dx, z + dz)) {
    if (free(g, x + dx, z)) dz = 0;
    else if (free(g, x, z + dz)) dx = 0;
    else return g.moving;
  }
  // A step gets you off a ride.
  g.riding = null; g.waited = null;
  g.pos.x += dx; g.pos.z += dz;
  let crossed = false;
  while (g.pos.x >= 1) { g.pos.x -= 1; g.plot.x++; crossed = true; }
  while (g.pos.x < 0) { g.pos.x += 1; g.plot.x--; crossed = true; }
  while (g.pos.z >= 1) { g.pos.z -= 1; g.plot.y++; crossed = true; }
  while (g.pos.z < 0) { g.pos.z += 1; g.plot.y--; crossed = true; }
  if (crossed) g.moving = onPlot(g);
  return g.moving;
}

const DIRS: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

// ---------- your robot ----------

function openShop(s: G) {
  if (s.shop || !s.me || !s.look) return;
  s.fresh = false;
  s.keys.clear();
  s.layer.classList.add("building");
  s.shop = robotShop(s.layer, s.look, (look) => { s.look = look; s.link?.send({ t: "look", look }); }, () => closeShop(s));
}

/** Put the builder away and keep the robot for your account. */
function closeShop(s: G) {
  if (!s.shop) return;
  const look = s.shop.look();
  s.shop.close();
  s.shop = null;
  s.layer.classList.remove("building");
  void saveRobot(look).then((ok) => { if (!ok) s.where.textContent = "Your robot wasn't saved: try again in a moment."; });
}

const saveRobot = async (look: Look) =>
  await getJson("/api/galaxy/robot", Robot, { method: "PUT", headers: { ...await bearer(), "content-type": "application/json" }, body: JSON.stringify({ look }) }) !== null;

function tick(g: G, dt: number, now: number) {
  let vx = g.shop ? 0 : g.stick.x, vz = g.shop ? 0 : g.stick.z;
  for (const k of g.keys) { const d = DIRS[k]; if (d && !g.shop) { vx += d[0]; vz += d[1]; } }
  const len = Math.hypot(vx, vz);
  if (g.me && len > 0.05) void move(g, (vx / Math.max(1, len)) * SPEED * dt, (vz / Math.max(1, len)) * SPEED * dt);
  if (g.me) rideAlong(g, len > 0.05, now);
  if (g.me) play(g, dt, now);
  if (g.me) {
    // The camera walks with you, across the seams.
    const target = { x: g.plot.x + g.pos.x, z: g.plot.y + g.pos.z };
    g.cam = g.cam ? { x: g.cam.x + (target.x - g.cam.x) * Math.min(1, dt * 7), z: g.cam.z + (target.z - g.cam.z) * Math.min(1, dt * 7) } : target;
    say(g, now, false);
  }
  if (!g.scene || !g.me || !g.cam) return;
  // The cloud lifts once you're there; a person who asks for less motion gets it gone at once.
  // It waits for your own land, so you never watch your picture turn into it (and gives up waiting after a while).
  if (lands.has(g.me.id) || now - g.since > 8000) g.lift = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : Math.min(1, g.lift + dt / LIFT_S);
  // The first time, the builder waits for the cloud to be gone.
  if (g.fresh && g.lift === 1 && !g.signs.signing()) openShop(g);
  const folk: Person[] = [...visible(g).map((p) => ({ id: p.id, look: p.look, x: p.x + p.px, z: p.y + p.pz, me: false })),
    { id: g.me.id, look: g.look ?? lookOf(g.me.id), x: g.plot.x + g.pos.x, z: g.plot.y + g.pos.z, me: true, ...(g.riding ? { y: g.rideY } : {}) }];
  g.scene.draw(innerWidth, innerHeight, folk, g.cam, g.me, g.lift, g.shop ? innerHeight - g.shop.el.offsetTop : null,
    g.go?.land.game ? { plot: g.go.plot, tall: heights(g.go.land.game, g.go.s, g.go.t), carried: carried(g.go.land.game, g.go.s, (g.pos.x - 0.5) * PLOT, (g.pos.z - 0.5) * PLOT) } : null);
  chimeNear(g);
  hum(g);
  g.signs.place();
}

/** A land's ride (the kit's `ride`): stand still at its stop and you get on as it comes by; walk and you get off where
 *  you are. The same clock as the scene's, so you sit on it. */
function rideAlong(g: G, walking: boolean, now: number) {
  const id = g.plots.get(key(g.plot.x, g.plot.y))?.id, land = landFor(id), ride = land?.ride, m = ride ? land?.moves?.[ride.a] : undefined;
  if (!id || !ride || !m || walking || (g.riding && g.riding !== id)) { g.riding = null; g.waited = null; return; }
  const t = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : now / 1000, p = pose(m, t);
  if (!g.riding) {
    const x = (g.pos.x - 0.5) * PLOT, z = (g.pos.z - 0.5) * PLOT;
    if (Math.hypot(x - ride.x, z - ride.z) > ride.r) { g.waited = null; return; }
    const since = g.waited ?? t;
    g.waited = t;
    // It came by since the last frame, however long that took.
    if (!cameBy(m, ride, since, t)) return;
    g.riding = id; g.waited = null;
  }
  const inside = (v: number) => Math.min(0.999, Math.max(0, v / PLOT + 0.5));
  g.pos = { x: inside(p.x), z: inside(p.z) };
  g.rideY = p.y + (ride.h ?? 0);
}

/** The game of the land you stand on, by the same rules its own frame plays (play.ts). Yours alone: a neighbour on the
 *  same land plays their own. */
function play(g: G, dt: number, now: number) {
  const plot = key(g.plot.x, g.plot.y);
  // Off its plot, a land is at its start again.
  if (deep && key(deep.plot.x, deep.plot.y) !== plot) { const { plot: was } = deep; deep = null; show(g, was); }
  const id = g.plots.get(plot)?.id, land = landFor(id), game = land?.game;
  if (!land || !game) { g.go = null; g.board.textContent = ""; card(g.talk, null); return; }
  if (g.go?.land !== land || g.go.plot !== plot) g.go = { land, plot, s: newGo(), t: 0 };
  const t = (g.go.t += dt);
  const moving = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : now / 1000, where: Record<number, [number, number]> = {};
  for (const { a, take } of game.spots) { const m = a === undefined || take ? undefined : land.moves?.[a]; if (m) { const p = pose(m, moving); where[a!] = [p.x, p.z]; } }
  const s = g.go.s, what = step(game, s, (g.pos.x - 0.5) * PLOT, (g.pos.z - 0.5) * PLOT, t, where);
  if (what === "back") toSpawn(g, land);
  if (what === "level" && s.to && id) void through(g, id, s.to);
  for (const f of { got: [880], won: [523, 659, 784], back: [196], hurt: [147], level: [], again: [], "": [] }[what]) ring(f);
  card(g.talk, talking(game, s));
  // Till you touch something it is only a land you are walking over.
  const line = [s.from === null && s.hp === null && !Object.keys(s.base).length ? "" : score(game, s, t), s.at && t - s.at < 5 ? s.say : ""].filter(Boolean).join("  ");
  if (g.board.textContent !== line) g.board.textContent = line;
}

function toSpawn(g: G, land: Land) {
  if (!land.game?.spawn) return;
  const inside = (v: number) => Math.min(0.999, Math.max(0, v / PLOT + 0.5));
  g.riding = null;
  g.pos = { x: inside(land.game.spawn.x), z: inside(land.game.spawn.z) };
}

/** You went through a land's door: read the level behind it the way its land was read, and stand in it with your counters. */
async function through(g: G, id: string, to: string) {
  const go = g.go, plot = g.plots.get(key(g.plot.x, g.plot.y));
  if (!go || !plot || !g.three) return;
  const land = await landIn(id, g.three, to).catch(() => null);
  // Walked off, or the land changed, while it was read.
  if (g.go !== go) return;
  if (!land) { go.s.say = "The door won't open"; go.s.at = go.t; return; }
  deep = { id, plot, land }; deepest++;
  g.go = { land, plot: go.plot, s: newGo(go.s.n), t: 0 };
  toSpawn(g, land);
  show(g, plot);
}

/** The tune of the land you stand on (the kit's `tune`), softly, from its start each time you come. */
const sung = { next: 0, i: 0, land: null as Land | null };
function hum(g: G) {
  const land = landFor(g.plots.get(key(g.plot.x, g.plot.y))?.id) ?? null;
  if (sung.land !== land) { sung.land = land; sung.i = 0; }
  if (!land?.tune || !soundOn() || !navigator.userActivation.hasBeenActive) return;
  try {
    ears ??= new AudioContext();
    if (ears.state === "suspended") void ears.resume();
    else sing(land.tune, sung, ears);
  } catch { /* no sound here */ }
}

/** A land's chimes (the kit's `chime`) ring as you come near one: once each time you walk up to it. */
const ringing = new Set<string>();
let ears: AudioContext | null = null;
function chimeNear(g: G) {
  const id = g.plots.get(key(g.plot.x, g.plot.y))?.id, chimes = landFor(id)?.chimes ?? [];
  const x = (g.pos.x - 0.5) * PLOT, z = (g.pos.z - 0.5) * PLOT;
  chimes.forEach((c, i) => {
    const k = `${id}:${i}`;
    if (Math.hypot(c.x - x, c.z - z) >= c.r) { ringing.delete(k); return; }
    if (ringing.has(k)) return;
    ringing.add(k);
    ring(c.f);
  });
}
function ring(f: number) {
  if (!soundOn()) return;
  try {
    ears ??= new AudioContext();
    const o = ears.createOscillator(), v = ears.createGain(), now = ears.currentTime;
    o.frequency.value = f;
    v.gain.setValueAtTime(0.15, now);
    v.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    o.connect(v).connect(ears.destination);
    o.start(now);
    o.stop(now + 1.7);
  } catch { /* no sound here */ }
}

/** Where you are, out to the galaxy: at most every SEND_MS, unless `now` must. */
function say(g: G, now: number, force: boolean) {
  const at = `${g.plot.x},${g.plot.y},${g.pos.x.toFixed(3)},${g.pos.z.toFixed(3)}`;
  if (at !== g.sent && (force || now - g.sentAt >= SEND_MS) && g.link?.open) {
    g.link.send({ t: "at", x: g.plot.x, y: g.plot.y, px: g.pos.x, pz: g.pos.z });
    g.sent = at; g.sentAt = now;
  }
}

// ---------- the layer ----------

let g: G | null = null;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, parent: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  e.className = cls;
  parent.append(e);
  return e;
}

function mount(room: string) {
  const layer = document.createElement("div");
  layer.className = "galaxy-layer";
  layer.setAttribute("role", "application");
  layer.setAttribute("aria-label", "Agent Galaxy: walk with WASD or the arrow keys");
  const canvas = el("canvas", "galaxy-land", layer);
  const where = el("p", "galaxy-where", layer);
  where.setAttribute("role", "status");
  where.textContent = "Finding your land…";
  const board = el("p", "galaxy-game", layer);
  board.setAttribute("role", "status");
  const talk = el("div", "galaxy-talk", layer);
  talk.hidden = true;
  talk.setAttribute("role", "group");
  talk.setAttribute("aria-live", "polite");
  el("p", "galaxy-hint", layer).textContent = "Walk: WASD or the arrow keys";
  const stick = el("div", "galaxy-stick", layer);
  const knob = el("i", "", stick);
  const dress = el("button", "galaxy-robot", layer);
  dress.type = "button";
  dress.title = "My robot";
  dress.setAttribute("aria-label", "My robot");
  dress.innerHTML = ROBOT_ICON;
  const ask = el("button", "galaxy-invite", layer);
  ask.type = "button";
  ask.title = "Invite a neighbour";
  ask.setAttribute("aria-label", "Invite a neighbour");
  ask.innerHTML = INVITE_ICON;
  document.body.append(layer);
  // Neighbours may have built since your last visit: read their land afresh (a galaxy got ready for this visit just
  // read it). Yours is forgotten when it changes. A wonder never changes: only one that gave no land is asked again.
  if (!warming || preload === "used") for (const id of [...asked.keys()]) if (id !== myPlot && !(wonderById(id) && lands.get(id) !== null)) forget(id);
  const s: G = {
    layer, canvas, where, three: null, scene: null, lift: 0, since: performance.now(), me: null, error: null, ready: Promise.resolve(),
    plot: { x: 0, y: 0 }, pos: { x: 0.5, z: 0.5 }, cam: null, plots: new Map(), players: new Map(),
    live: { kind: "empty", id: null, files: [] }, riding: null, rideY: 0, go: null, board, talk, waited: null, link: null, keys: new Set(), stick: { x: 0, z: 0 },
    raf: 0, sentAt: 0, sent: "", token: 0, moving: Promise.resolve(), look: null, shop: null, fresh: false, off: [], signs: gallerySigns(layer), done: false, passport: passportView(layer),
  };
  const pick = (k: number) => { const game = s.go?.land.game; if (k >= 0 && s.go && game && answer(game, s.go.s, k, s.go.t) === "got") ring(880); };
  talk.addEventListener("click", (e) => { const b = e.target instanceof Element ? e.target.closest("button") : null; if (b) pick(Number(b.dataset.k)); });
  s.off.push(soundButton(layer));
  coverFrames(true);
  s.off.push(() => coverFrames(false));
  dress.addEventListener("click", () => openShop(s));
  ask.addEventListener("click", () => void invite(s));
  const on = (t: EventTarget, type: string, f: (e: Event) => void) => { t.addEventListener(type, f); s.off.push(() => t.removeEventListener(type, f)); };
  on(window, "keydown", (e) => {
    if (!(e instanceof KeyboardEvent) || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.metaKey || e.ctrlKey || s.signs.signing()) return;
    if (s.shop) { if (e.key === "Escape") closeShop(s); return; }
    const k = e.code in DIRS ? e.code : e.key;
    if (k in DIRS) { s.keys.add(k); e.preventDefault(); }
    else if (!e.repeat) pick(talkKey(e.code));
  });
  on(window, "keyup", (e) => { if (e instanceof KeyboardEvent) { s.keys.delete(e.code); s.keys.delete(e.key); } });
  on(window, "blur", () => s.keys.clear());
  // The touch stick: drag from its middle, up to its rim.
  const R = 44;
  const steer = (e: Event) => {
    if (!(e instanceof PointerEvent)) return;
    const b = stick.getBoundingClientRect(), dx = e.clientX - (b.left + b.width / 2), dz = e.clientY - (b.top + b.height / 2), l = Math.max(R, Math.hypot(dx, dz));
    s.stick = { x: dx / l, z: dz / l };
    knob.style.transform = `translate(${(s.stick.x * R).toFixed(0)}px, ${(s.stick.z * R).toFixed(0)}px)`;
  };
  on(stick, "pointerdown", (e) => { if (e instanceof PointerEvent) { stick.setPointerCapture(e.pointerId); steer(e); } });
  on(stick, "pointermove", (e) => { if (e instanceof PointerEvent && stick.hasPointerCapture(e.pointerId)) steer(e); });
  const stop = () => { s.stick = { x: 0, z: 0 }; knob.style.transform = ""; };
  on(stick, "pointerup", stop); on(stick, "pointercancel", stop);
  // Your own world changed while you're out here: read its land again.
  s.off.push(watchPage((p) => {
    if (!s.me) return;
    const mine = s.plots.get(key(s.me.x, s.me.y));
    if (mine) show(s, mine);
    if (s.live.kind === "mine") s.live = { ...s.live, files: listing(p) };
  }));
  let last = performance.now();
  const loop = (now: number) => { tick(s, Math.min(0.1, (now - last) / 1000), now); last = now; s.raf = requestAnimationFrame(loop); };
  s.raf = requestAnimationFrame(loop);
  s.ready = (async () => {
    // Got ready before the click (preloadGalaxy): show it. Still getting ready: it hurries, and this waits for it.
    hurry = true;
    // Always a real await: this runs inside mount, before `g = s`, and the `g !== s` check below must come after it.
    const w = await (warming && preload !== "used" ? warming : null);
    if (g !== s) return;
    if (w) {
      preload = "used"; warm = null;
      canvas.replaceWith(w.canvas);
      w.canvas.className = "galaxy-land";
      s.canvas = w.canvas; s.three = w.three; s.scene = w.scene;
    } else {
      // Saved first, so a neighbour who walks in right away sees it.
      await saveWorld(room, currentPage());
      try {
        const three = await import("./land3d.ts");
        if (g !== s) return;
        s.three = three;
        s.scene = three.scene3d(canvas);
      } catch {
        s.error = "This browser couldn't start the 3D galaxy. Try another browser.";
        where.textContent = s.error;
        return;
      }
    }
    // Your sign first: the server hands out no plot without one. A galaxy got ready with a plot was signed already.
    const signed = w?.me ? true : await s.signs.signed();
    if (g !== s) return;
    if (signed === null) { s.error = "The galaxy didn't answer. Press Back, then Galaxy again."; where.textContent = s.error; return; }
    if (!signed) {
      where.textContent = "Sign for your land";
      if (!(await s.signs.sign(false)) || g !== s) return;
      s.since = performance.now();
      where.textContent = "Finding your land…";
    }
    const me = w?.me ?? await claim(room);
    if (g !== s) return;
    if (!me) { s.error = "The galaxy didn't answer. Press Back, then Galaxy again."; where.textContent = s.error; return; }
    const kept = w?.me ? w.kept : await keptRobot();
    if (g !== s) return;
    s.look = kept?.look ?? lookOf(me.id);
    s.fresh = kept?.look === null;
    s.me = me; s.plot = { x: me.x, y: me.y }; myPlot = me.id;
    // Your own land, read before your plot was known (not signed yet): it is this plot's, if your world hasn't changed.
    if (w?.early && w.early.page === currentPage() && !asked.has(me.id)) {
      asked.set(me.id, w.early.land.then((land) => { lands.set(me.id, land); return land; }));
    }
    s.signs.start(s.scene!, me.id);
    void s.passport.load();
    await onPlot(s, w?.me ? w.around ?? undefined : undefined);
    if (g !== s) return;
    s.link = connectSocket<FromGalaxy, ToGalaxy>(() => `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/galaxy/socket?room=${room}`, {
      decode: (v) => check(FromGalaxy, v),
      onMessage: (m) => {
        if (m.t === "players") { s.players = new Map((m.players ?? []).map((p) => [p.id, p])); }
        else if (m.t === "player" && m.player) s.players.set(m.player.id, m.player);
        else if (m.t === "gone" && m.id) s.players.delete(m.id);
      },
      // Your robot too: it may have changed while the socket was down.
      onOpen: () => { s.sent = ""; if (s.look) s.link?.send({ t: "look", look: s.look }); },
      onClose: ({ code, tries }) => (code === 4001 ? null : Math.min(10_000, 500 * 2 ** tries)),
    });
  })();
  void s.ready.finally(() => { s.done = true; });
  g = s;
}

function unmount() {
  const s = g;
  if (!s) return;
  closeShop(s);
  g = null; deep = null;
  hurry = false;
  cancelAnimationFrame(s.raf);
  for (const f of s.off) f();
  s.link?.close();
  s.signs.close();
  s.scene?.dispose();
  s.layer.remove();
}

/** Lucide's user-plus. */
const INVITE_ICON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>';

/** Copy the invite to the open plot you stand on, when it is one next to yours; else to the first one next to yours. */
async function invite(s: G) {
  if (!s.me) return { says: "Walk into the galaxy first", invite: null };
  const here = s.plot, onOpen = !s.plots.get(key(here.x, here.y))?.id && invitable(here) && near(here, s.me);
  const got = await copyInvite(onOpen ? here : undefined);
  if (g === s) s.where.textContent = got.says;
  return got;
}

/** The page's galaxy element: the layer goes up with it and comes down with its Scope, when the element goes. */
export const ShowGalaxy = Mount.make("ShowGalaxy", { args: { room: Schema.String } }, (_host, { room }) =>
  Effect.acquireRelease(Effect.sync(() => mount(room)), () => Effect.sync(unmount)).pipe(Effect.andThen(Effect.never)));

const until = async (ok: () => boolean, ms = 10_000) => {
  for (const end = Date.now() + ms; !ok(); await new Promise((r) => setTimeout(r, 30))) if (Date.now() > end) throw new Error("the galaxy didn't come up");
};

/** What a test or the probe asks: in the galaxy or not, your plot and spot, the plots and players on your plot and the
 *  eight around it, what the plot you stand on is, and what each plot in the scene shows (land, picture, town, open). */
export function galaxyState() {
  // Got ready before the click: how far, whose lands are read (by plot id), and whether your own is (before a plot).
  const ready = { now: preload, lands: lands.entries().filter(([, l]) => l !== null).map(([id]) => id).toArray(), early: warm?.early !== undefined && warm.early !== null };
  if (!g) return { preload: ready, riding: false, in: false, ready: false, look: null, building: false, error: null, me: null, plot: null, pos: null, plots: [], players: [], live: null, shows: {}, signing: false, signs: {}, air: null, game: null, passport: passportState(null) };
  const s = g, hand = s.go?.s.hand ?? null, held = hand === null ? undefined : s.go?.land.game?.items?.[hand];
  return {
    preload: ready, riding: s.riding !== null,
    in: true, ready: s.me !== null, look: s.look, building: s.shop !== null, error: s.error, me: s.me, plot: { ...s.plot }, pos: { ...s.pos },
    plots: s.plots.values().filter((p) => near(p, s.plot)).map((p) => ({ ...p, mine: s.me !== null && p.id === s.me.id })).toArray(),
    players: visible(s).map((p) => ({ ...p })),
    live: { ...s.live, files: s.live.files.map((f) => ({ ...f })) },
    shows: s.scene?.shows() ?? {},
    signing: s.signs.signing(), signs: s.signs.state(),
    passport: passportState(s.passport),
    air: s.scene?.air() ?? null,
    game: s.go?.land.game ? { counts: { ...s.go.s.n }, won: s.go.s.won !== null, says: s.go.s.say, talk: talking(s.go.land.game, s.go.s), hearts: s.go.s.hp ?? s.go.land.game.hearts ?? null, holding: held?.name ?? null, carried: held ? s.scene?.moverAt(key(s.plot.x, s.plot.y), held.a) ?? null : null, deep: deep !== null } : null,
  };
}

/** Agent Galaxy for this room: it keeps the room's world saved on the server, gets the galaxy ready ahead of a press,
 *  and puts `window.agentGalaxy` up for tests and the probe. */
export function startGalaxy(room: string) {
  home = room;
  keepSaved(room);
  addEventListener("pagehide", letGo);
  watchPage(() => { if (myPlot) forget(myPlot); });
  const app = document.getElementById("app") ?? document.body;
  // About to press Galaxy (a pointer over it, focus on it, a finger on it): get it ready. A world already made when the
  // page opens gets it ready a moment after, when the browser is idle.
  const toward = (e: Event) => { if (e.target instanceof Element && e.target.closest("[data-galaxy-tile]")) void preloadGalaxy(); };
  for (const type of ["pointerover", "focusin", "touchstart"]) app.addEventListener(type, toward, { passive: true });
  if (galaxyLock.why === null) setTimeout(() => void preloadGalaxy(), 1500);
  const agentGalaxy = {
    state: galaxyState,
    /** Up to the galaxy, once your plot is claimed and its world is running; or, before your first visit, once the
     *  pad is up for you to sign (`signing`). */
    enter: async () => {
      if (galaxyLock.why) return { ...galaxyState(), locked: galaxyLock.why };
      Queue.offerUnsafe(galaxyAsks, true);
      await until(() => g !== null);
      await until(() => g === null || g.done || g.signs.signing(), 60_000);
      if (!g?.signs.signing()) await until(() => g?.link?.open === true || g?.error !== null);
      return galaxyState();
    },
    /** "Sign again" from anywhere: up to the galaxy, with the pad. */
    sign: async () => {
      await agentGalaxy.enter();
      if (g) closeShop(g);
      void g?.signs.sign(g.me !== null);
    },
    /** Back to your world. */
    leave: async () => { Queue.offerUnsafe(galaxyAsks, false); await until(() => g === null); return galaxyState(); },
    /** The robot builder, entering first when you're not in. */
    robot: async () => {
      const state = g?.me ? galaxyState() : await agentGalaxy.enter();
      if (g) openShop(g);
      return g ? galaxyState() : state;
    },
    /** Your passport: up to the galaxy when you're not in, and its card open. */
    passport: async () => {
      const state = g?.me ? galaxyState() : await agentGalaxy.enter();
      if (g?.me) { closeShop(g); g.passport.open(); }
      return g ? galaxyState() : state;
    },
    /** Copy an invite to an open plot next to yours (the one you stand on, when it is one), as the invite button does. */
    invite: async () => (g?.me ? invite(g) : { says: "Walk into the galaxy first", invite: null }),
    /** Clear every stamp in your passport. */
    clearPassport: async () => { await g?.passport.clear(); return galaxyState(); },
    /** Walk by (dx, dz) plots at once (off an edge is the plot next door), once the plot you land on has loaded. */
    walk: async (dx: number, dz: number) => {
      const s = g;
      if (!s?.me) throw new Error("enter() first");
      await move(s, dx, dz);
      say(s, performance.now(), true);
      return galaxyState();
    },
  };
  Object.assign(window, { agentGalaxy });
  return agentGalaxy;
}
