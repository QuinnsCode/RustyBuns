// The trailer's stage, run inside the game's own page on its dev server (shoot.ts opens it). It takes the world from the
// game (parkHideSeek.film()) and draws the film with it: the same ground, plants, sky, people, torches and walk as a
// round, with the players put where each shot wants them. The cameras, cuts and words are data in film.json, a shot list
// (@rustybuns/util/lab/shotlist); this file says who is in each set and what they do. The page's clock is the film's, so
// a frame is the same however long it takes to draw.
import { compile } from "@rustybuns/util/lab/shotlist";
import { lerp } from "@rustybuns/util";
import type { ActorView, Disguise, Look, View } from "../src/hunt/game.ts";
import { clearSky, type Role, type TimeOfDay } from "../src/hunt/sim.ts";
import { loadZoneData, zoneById } from "../src/zones/zone.ts";
import type { World3D } from "../src/ui/world3d.ts";
import type { Mood } from "../src/ui/faces.ts";
import film from "./film.json";

/** Where someone is at a second of their shot: metres to the right of the set's middle, and ahead of it. */
type Mark = [at: number, right: number, ahead: number];
interface Player {
  role?: Role;
  look: Look;
  path: Mark[];
  /** Where they look, as a path; without it, the way they go, or at the camera's side of the set while they stand. */
  eyes?: Mark[];
  pitch?: number;
  /** Crouched from this second to that one. */
  crouch?: [from: number, to: number];
  light?: boolean;
  /** What they show, from this second to that one. */
  mood?: [is: Mood, from: number, to: number];
  /** The second they are caught. */
  caught?: number;
  /** A prop they turn into, from second `hides` on (0 without it). */
  disguise?: Disguise;
  hides?: number;
}
/** One shot's place: a zone, the time of day, a middle on the ground and which way is ahead (radians from north). */
interface Set { zone: string; tod: TimeOfDay; at: [x: number, y: number]; yaw: number; wind?: number; tags?: boolean; /** Seconds into Old Faithful's 90. */ geyser?: number; /** The player whose own eyes this is seen from, with the game's HUD (the take's camera is not used). */ you?: string; marks?: Record<string, [right: number, up: number, ahead: number]>; players: Record<string, Player>; /** Bigfoot, and the second he stands up. */ bigfoot?: { at: [right: number, ahead: number]; stands: number; eyes: [right: number, ahead: number] } }

const look = (shirt: number, pants: number, skin: number, hat: Look["hat"], pack: boolean, body: number): Look => ({ shirt, pants, skin, hat, pack, body });
const MOSS = look(0, 0, 1, "beanie", false, 0), JUNIPER = look(3, 2, 3, "bucket", true, 2), FINCH = look(2, 1, 0, "cap", false, 6);
const WREN = look(5, 0, 4, "none", true, 7), SAGE = look(6, 3, 2, "beanie", true, 8), RANGER = look(1, 1, 2, "none", false, 9);

export const SETS: Record<string, Set> = {
  // A camper low in a bush, a torch going by behind them.
  hold: { zone: "yosemite-falls", tod: "night", at: [26.6, -56.5], yaw: 2.36, marks: { cam: [1.2, 1.7, -4], cam2: [0.8, 1.65, -3.2], look: [-0.5, 1.4, 1.5] }, players: {
    Moss: { look: MOSS, path: [[0, 0, 0]], eyes: [[0, 1.5, -6], [1, 0.6, -6], [1.8, -2.5, -4]], crouch: [-9, 99] },
    Ranger: { look: RANGER, role: "ranger", light: true, pitch: -0.08, path: [[-1, 6, 5.2], [3.2, -3.4, 4.2]], eyes: [[-1, 3, 0], [1, 2.5, 0], [2, -1.5, -1], [3, -5, 1]] },
    Other: { look: RANGER, role: "ranger", light: true, path: [[0, 4, -10]], eyes: [[0, 7, 0], [0.5, 6, 0], [1.5, 0, 0], [2, -0.5, 0], [2.7, -8, 0]], pitch: -0.03 },
  } },
  // Through the ranger's torch, over the bushes.
  sweep: { zone: "yosemite-falls", tod: "night", at: [82.7, -68.1], yaw: 3.53, you: "Ranger", tags: true, marks: { cam: [1, 1.9, -13], cam2: [0.4, 1.7, -7], left: [-5, 0.6, 0] }, players: {
    Moss: { look: MOSS, path: [[0, 0, 0]], eyes: [[0, 0, -9]], crouch: [-9, 99] },
    Ranger: { look: RANGER, role: "ranger", light: true, path: [[-1, 0.4, -12], [3, 0, -6]], eyes: [[0, -5, 0], [1.6, -3, 0], [2.2, 0, 0]], pitch: -0.08 },
  } },
  // The other side of the same moment: the bush, from behind it, as the torch comes round.
  bushEyes: { zone: "yosemite-falls", tod: "night", at: [82.7, -68.1], yaw: 3.53, you: "Moss", tags: true, marks: { cam: [1, 1.9, -13], cam2: [0.4, 1.7, -7], left: [-5, 0.6, 0] }, players: {
    Moss: { look: MOSS, path: [[0, 1.7, 0.6]], eyes: [[0, 0.6, -9]], crouch: [-9, 99], pitch: 0.02 },
    Ranger: { look: RANGER, role: "ranger", light: true, path: [[-1, 5, -9], [3, 0.6, -4]], eyes: [[-1, -4, -8], [1, -3, -2], [2.4, 0, 0]], pitch: -0.06 },
  } },
  valley: { zone: "yosemite-falls", tod: "day", at: [52, -64], yaw: 0, wind: 0.4, marks: { cam: [0, 14, 0], look: [-82, -8, 124] }, players: {} },
  geyser: { zone: "old-faithful", tod: "day", at: [-8.7, -37], yaw: 0, wind: 0.3, geyser: 1.5, marks: { cam: [18.7, 1.6, 7], cam2: [15.5, 1.5, 8], look: [0, 9, 0] }, players: {
    Wren: { look: WREN, path: [[-1, 5, 13], [3, 8, -5]] }, Sage: { look: SAGE, path: [[-1, 6.5, 16.5], [3, 9.5, -1.5]] },
  } },
  giants: { zone: "mariposa-grove", tod: "day", at: [37.2, 19.6], yaw: 5.89, marks: { cam: [1, 2.3, -4.6], cam2: [0.6, 2.2, -4], look: [-0.3, 1.9, 1] }, players: {
    Wren: { look: WREN, path: [[0, 0, 0]], eyes: [[0, 3, -5], [0.7, 0.6, -5], [1.3, -3, -4]], crouch: [-9, 99] },
    Ranger: { look: RANGER, role: "ranger", path: [[-1, -5.5, 4], [2, 1.6, 4.4]], eyes: [[-1, 2, 8], [1, -6, 9]] },
  } },
  desert: { zone: "saguaro", tod: "dusk", at: [21.4, -4.8], yaw: 0.39, marks: { cam: [-5, 1.3, -10], cam2: [2, 1.6, -10], look: [0, 3, 10] }, players: {
    Sage: { look: SAGE, path: [[-1, -6, 2], [3, 6, 4]] }, Ranger: { look: RANGER, role: "ranger", light: true, path: [[-1, -13, 1], [3, 0.5, 3.5]] },
  } },
  zion: { zone: "zion", tod: "day", at: [60, -100], yaw: -0.4, marks: { cam: [4, 25, 0], look: [0, 0, 152] }, players: {} },
  bush: { zone: "yosemite-falls", tod: "day", at: [103.4, -0.7], yaw: 3.14, marks: { cam: [1.6, 2.1, -6], cam2: [1, 1.9, -4.6], look: [0, 1.1, 0] }, players: {
    Moss: { look: MOSS, path: [[-1, -9, -2.5], [0.85, 0, 0]], eyes: [[-1, 0, 0], [0.7, 0.5, 0], [0.95, 1, -5]], crouch: [0.85, 99] },
  } },
  prop: { zone: "yosemite-falls", tod: "day", at: [21.4, -72.6], yaw: 3.93, marks: { cam: [0.3, 1.4, -6.2], cam2: [0.5, 1.3, -5.4], look: [0.4, 0.9, 1] }, players: {
    Finch: { look: FINCH, path: [[-1, -2.6, -0.4], [0.25, 0, 0], [2, 0, 0], [2.5, -1.7, -0.3]], eyes: [[-1, 9, 0], [0.25, 0.4, -6], [1.7, 9, 0]], disguise: { kind: "bush", size: 1.05, rot: 1 }, hides: 0.5 },
    Ranger: { look: RANGER, role: "ranger", path: [[-1, 9, 0.6], [1, 2, 0.1], [1.8, 2, 0.1], [2.5, 3.4, -1]], eyes: [[-1, 0, 0], [1.8, 0, 0], [2, 7, -4]], pitch: -0.2 },
  } },
  run: { zone: "yosemite-falls", tod: "dusk", at: [21.4, -72.6], yaw: 3.93, wind: 0.4, marks: {}, players: {
    Moss: { look: MOSS, path: [[-1, 0, -7], [3, 0.6, 13]] }, Ranger: { look: RANGER, role: "ranger", light: true, path: [[-1, 1.6, -11], [3, 1.3, 9.6]] },
  } },
  found: { zone: "yosemite-falls", tod: "night", at: [53.3, -133.5], yaw: 5.11, marks: { cam: [-1.1, 1.75, -9.5], cam2: [-0.8, 1.7, -2.9], look: [0.05, 1.3, 0] }, players: {
    Moss: { look: MOSS, path: [[0, 0, 0]], eyes: [[0, 5, -1], [1.7, 4, -1], [1.95, -0.7, -4]], crouch: [-9, 1.95], mood: ["startled", 1.9, 9] },
    Ranger: { look: RANGER, role: "ranger", light: true, path: [[-1, 0.9, -10], [2, 1.15, -4], [4, 1.15, -4]], eyes: [[-1, -4, 1], [1, -3, 0], [1.7, 0, 0]], pitch: -0.12 },
  } },
  bigfoot: { zone: "mariposa-grove", tod: "dusk", at: [52.6, 60.7], yaw: 4.32, marks: { cam: [1.8, 1.4, -7], cam2: [2.1, 1.2, -5], look: [1.6, 1.6, 0] }, players: {
    Ranger: { look: RANGER, role: "ranger", light: true, path: [[0, -3.4, -8]], eyes: [[0, -3, 0], [0.6, 2, 0]], pitch: 0.06 },
  }, bigfoot: { at: [2.3, 0.2], stands: 0.8, eyes: [0.8, -5] } },
  friends: { zone: "yosemite-falls", tod: "day", at: [56.5, -39], yaw: 0.6, wind: 0.3, tags: true, marks: { cam: [-0.9, 1.45, -4.2], cam2: [0.2, 1.5, -3.7], look: [0, 1.5, 0] }, players: {
    Moss: { look: MOSS, path: [[0, -0.9, -0.2], [2.6, -0.9, -0.2], [5, -5, -8]], mood: ["happy", 0.1, 2.5] }, Juniper: { look: JUNIPER, path: [[-1, -7, 3], [0.8, -2.1, 0.3], [2.7, -2.1, 0.3], [5, -11, 1]], eyes: [[-1, 0, 0], [0.6, 0, 0], [0.9, -0.6, -5], [2.6, -1, -5], [2.8, -11, 1]], mood: ["happy", 0.8, 2.6] },
    Wren: { look: WREN, path: [[0, 0.1, -0.5], [2.4, 0.1, -0.5], [5, 2.8, -9]], mood: ["happy", 0.4, 2.3] }, Finch: { look: FINCH, path: [[0, 1.05, 0], [2.65, 1.05, 0], [5, 9, -5]], mood: ["happy", 0.25, 2.55] },
    Sage: { look: SAGE, path: [[-1, 8, 3], [0.9, 2.35, 0.3], [2.5, 2.35, 0.3], [5, 8, 7]], eyes: [[-1, 0, 0], [0.7, 0, 0], [1, 0.8, -5], [2.4, 1, -5], [2.6, 8, 7]], mood: ["happy", 0.9, 2.4] }, Dale: { look: RANGER, role: "ranger", path: [[-1, 0.5, 9], [2.6, 0.5, 3.4], [4, -0.4, 0]] },
  } },
  title: { zone: "el-capitan", tod: "dusk", at: [106, -98], yaw: -0.67, wind: 0.4, marks: { cam: [0, 1.5, 0], cam2: [0.5, 1.6, -0.7], look: [0, 2.9, 12] }, players: {
    Moss: { look: MOSS, path: [[0, -1.5, 4]], eyes: [[0, -0.6, 0]], mood: ["happy", 0.6, 99] }, Wren: { look: WREN, path: [[0, 1.3, 4.1]], eyes: [[0, 0.6, 0]], mood: ["happy", 0.9, 99] },
    Ranger: { look: RANGER, role: "ranger", path: [[-1, 9, 9], [2.6, 2.7, 4.9]], eyes: [[0, 2, 5], [2.4, 2, 4], [2.9, 0.6, 0]], mood: ["happy", 3, 99] },
    Torch: { look: RANGER, role: "ranger", light: true, path: [[0, 7, -3]], eyes: [[0, 0, 4.4]], pitch: 0.02 },
  } },
};

// --- the page's clock --------------------------------------------------------------------------------------------

let ms = 1_000_000_000;
performance.now = () => ms;
Date.now = () => ms;

// --- playing a set -----------------------------------------------------------------------------------------------

const along = (path: Mark[], t: number): [number, number] => {
  const i = path.findIndex((m) => m[0] > t);
  if (i === 0) return [path[0]![1], path[0]![2]];
  if (i < 0) return [path.at(-1)![1], path.at(-1)![2]];
  const a = path[i - 1]!, b = path[i]!, k = (t - a[0]) / (b[0] - a[0]);
  return [lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
};
/** Everyone at the park, for the HUD's scores and counts: a set need not place them all. */
const CAST: Record<string, { role: Role; score: number }> = { Ranger: { role: "ranger", score: 120 }, Moss: { role: "camper", score: 210 }, Juniper: { role: "camper", score: 180 }, Wren: { role: "camper", score: 150 }, Finch: { role: "camper", score: 90 }, Sage: { role: "camper", score: 60 } };
/** A set's [right, ahead] as the zone's x east and y north. */
const ground = (s: Set, right: number, ahead: number): [number, number] =>
  [s.at[0] + Math.cos(s.yaw) * right + Math.sin(s.yaw) * ahead, s.at[1] - Math.sin(s.yaw) * right + Math.cos(s.yaw) * ahead];
const facing = (a: [number, number], b: [number, number]) => Math.atan2(b[0] - a[0], b[1] - a[1]);

function actor(s: Set, id: string, p: Player, t: number): ActorView {
  const at = ground(s, ...along(p.path, t)), before = ground(s, ...along(p.path, t - 0.05)), after = ground(s, ...along(p.path, t + 0.05));
  const yaw = p.eyes ? facing(at, ground(s, ...along(p.eyes, t))) : before[0] === after[0] && before[1] === after[1] ? s.yaw + Math.PI : facing(before, after);
  return { id, role: p.role ?? "camper", x: at[0], y: at[1], yaw, pitch: p.pitch ?? 0, crouch: !!p.crouch && t >= p.crouch[0] && t < p.crouch[1], prone: false, climb: false, run: false,
    light: !!p.light, caughtAt: p.caught !== undefined && t >= p.caught ? 1 : null, disguise: p.disguise && t >= (p.hides ?? 0) ? p.disguise : null };
}

function viewOf(s: Set, n: number, t: number): View {
  const b = s.bigfoot, bf = b && ground(s, ...b.at), me = s.you ? s.players[s.you] : undefined, id = (name: string) => `${n}.${name}`;
  const mine = me && s.you ? actor(s, id(s.you), me, t) : null;
  const extra = me ? Object.keys(CAST).filter((name) => !s.players[name]) : [];
  return {
    me: s.you ? id(s.you) : "film", hostId: null, phase: "hunt", now: ms, endsAt: ms + (me ? 84 - t : 60) * 1000, zone: s.zone, zonePick: s.zone, tod: s.tod, live: false, laps: 1, mode: "classic", log: me ? ["Finch was found"] : [],
    players: [...Object.entries(s.players).map(([name, p]) => ({ name, look: p.look })), ...extra.map((name) => ({ name, look: MOSS }))].map((p) => ({ ...p, id: id(p.name), bot: null, score: CAST[p.name]?.score ?? 0, online: true })),
    round: { id: n, n: 1, total: 1, rangers: me ? [id("Ranger")] : [], out: me ? [id("Finch")] : [],
      you: mine && { ...mine, stamina: 0.8, caughtBy: null, drop: null, climbAt: null, outsideAt: null, climbHeld: false, movedAt: ms, walkedAt: ms },
      others: Object.entries(s.players).filter(([name]) => name !== s.you).map(([name, p]) => actor(s, id(name), p, t)), cues: [], asks: [], radio: null, huntStartedAt: 0, circle: null,
      bigfoot: b && bf ? { x: bf[0], y: bf[1], yaw: facing(bf, ground(s, ...b.eyes)), foundBy: t >= b.stands ? "film" : null } : null,
      sky: { ...clearSky(s.tod), wind: s.wind ?? 0.25 }, weather: null, results: null },
  };
}

// --- the film ----------------------------------------------------------------------------------------------------

/** Each take's set (its note's first word) and the world's second it starts at. */
const TAKES = film.takes.map((t) => ({ set: SETS[t.note.split(" ")[0]!]!, slow: "slow" in t && typeof t.slow === "number" ? t.slow : 1, seconds: t.seconds, start: 0, world: 0 }));
for (const [i, t] of TAKES.entries()) if (i) { const p = TAKES[i - 1]!; t.start = p.start + p.seconds; t.world = p.world + p.seconds * p.slow; }

/** An anchor is "<set>.<player or mark>": a player where they stand at that second, or a mark up off the ground. */
const resolve = (anchor: string) => {
  const [name, what] = anchor.split("."), s = SETS[name!], take = TAKES.find((t) => t.set === s);
  if (!s || !take || !what) return undefined;
  const h = (x: number, y: number, up = 0) => ({ x, y: zoneById(s.zone).height(x, y) + up, z: -y });
  const mark = s.marks?.[what], p = s.players[what];
  if (mark) return () => h(...ground(s, mark[0], mark[2]), mark[1]);
  if (what === "bigfoot" && s.bigfoot) { const at = s.bigfoot.at; return () => h(...ground(s, ...at)); }
  return p && ((t: number) => h(...ground(s, ...along(p.path, t - take.world))));
};

/** The words over the picture, in the game's own trail-sign lettering. */
const CSS = `body > *:not(#view, #warm, #film, #hud:not([hidden])), #clickme { display: none !important } #hud { zoom: 1.9 }
#film, #film * { box-sizing: border-box } #film { position: fixed; inset: 0; z-index: 99; pointer-events: none }
#film .say { position: absolute; left: 90px; bottom: 84px; color: #fdf6e3; font: 400 104px/0.98 var(--sign); text-shadow: 0 5px 0 rgba(43,33,22,.85), 0 0 46px rgba(10,8,4,.75) }
#film .say.high { bottom: auto; top: 70px }
#film .say small { display: block; margin-top: 18px; font: 700 40px/1.15 var(--plate); letter-spacing: .02em; text-shadow: 0 3px 0 rgba(43,33,22,.8), 0 0 22px rgba(10,8,4,.9) }
#film .title { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; padding-bottom: 250px; text-align: center; color: #fdf6e3; font: 400 190px/1 var(--sign); text-shadow: 0 8px 0 rgba(43,33,22,.9), 0 0 80px rgba(20,12,6,.7) }
#film .title small { margin-top: 34px; font: 700 50px/1.2 var(--plate); text-shadow: 0 3px 0 rgba(43,33,22,.85), 0 0 26px rgba(10,8,4,.9) }
#film [data-words] { position: absolute; inset: 0 }
#warm { z-index: 98; pointer-events: none; position: absolute; inset: 0; mix-blend-mode: soft-light; opacity: 0; background: linear-gradient(200deg, #ffc46b, #ff9b3d 45%, #7a4a2c) }
#film .over { position: absolute; inset: 0; opacity: 0 }`;

export async function mount(world: World3D, hud: (v: View | null, you: (ActorView & { stamina: number; key: string; speed: number }) | null) => void) {
  await Promise.all([...new Set(TAKES.map((t) => t.set.zone))].map(loadZoneData));
  const c = compile(film, resolve);
  const style = document.createElement("style"); style.textContent = CSS;
  const box = document.createElement("div"); box.id = "film";
  box.innerHTML = `<div class="over" data-dip style="background:#000"></div><div class="over" data-flash style="background:#fff6dc"></div><div data-words></div>`;
  const warm = document.createElement("div"); warm.id = "warm";
  document.head.append(style); document.body.append(warm, box);
  const layer = (sel: string) => box.querySelector<HTMLElement>(sel)!;
  const dip = layer("[data-dip]"), flash = layer("[data-flash]"), words = layer("[data-words]");
  await Promise.all(["104px Lacquer", "700 40px Rockwell"].map((f) => document.fonts.load(f)));

  let on = -1, last = 0;
  const draw = (t: number) => {
    const k = TAKES.findLastIndex((x) => t >= x.start - 1e-6), take = TAKES[k]!, local = (t - take.start) * take.slow;
    const step = (at: number) => {
      ms += 1000 / 30 * take.slow;
      const cam = c.reel.at(Math.max(take.start, t));
      world.shot = { from: [cam.from.x, cam.from.y, cam.from.z], at: [cam.at.x, cam.at.y, cam.at.z], fov: cam.fov ?? 45, roll: cam.roll, tags: !!take.set.tags, eyes: !!take.set.you,
        moods: Object.fromEntries(Object.entries(take.set.players).map(([name, { mood: m }]) => [`${k}.${name}`, m && at >= m[1] && at < m[2] ? m[0] : null])) };
      const v = viewOf(take.set, k, at), a = v.round?.you, you = a ? { ...a, speed: 0, climb: false, prone: false, key: "film" } : null;
      world.frame(v, you, (take.set.you && take.set.players[take.set.you]?.look) || MOSS, { mode: you ? "first" : "third", dist: 4 }, ms);
      hud(you && v, you);
    };
    // A new shot, or a jump inside one: let everybody walk in from a second before, so nobody starts mid-slide.
    if (k !== on || Math.abs(t - last - 1 / 30) > 0.01) {
      on = k;
      if (take.set.geyser !== undefined) ms = Math.ceil(ms / 90_000) * 90_000 + (take.set.geyser - 1) * 1000;
      world.resize(); world.setZone(take.set.zone); world.setSky(viewOf(take.set, k, 0).round!.sky);
      for (let i = 30 + Math.round((t - take.start) * 30); i > 0; i--) step(local - i / 30 * take.slow);
    }
    step(local); last = t;
    warm.style.opacity = take.set.tod === "day" ? "0.38" : "0"; // an hour before sunset
    const l = c.scene.look?.(t), cam = c.reel.at(t);
    dip.style.opacity = String(Math.max(cam.dip, l?.dip ?? 0)); flash.style.opacity = String(Math.max(cam.flash, l?.flash ?? 0));
    const card = c.scene.cards?.find(([a, b]) => t >= a && t < b);
    const html = card ? `<div class="${(card[2].kind ?? "say").replace(".", " ")}">${card[2].text}${card[2].sub ? `<small>${card[2].sub}</small>` : ""}</div>` : "";
    if (words.dataset.html !== html) { words.innerHTML = html; words.dataset.html = html; }
    if (card) {
      const u = Math.min(1, (t - card[0]) / 0.2), e = 1 - (1 - u) ** 3;
      words.style.opacity = String(Math.min(e, (card[1] - t) / 0.12)); words.style.transform = `translateY(${(1 - e) * 26}px)`;
    }
  };
  /** Draws second `t` and answers once it is on the screen. */
  return (t: number) => new Promise<number>((ok) => requestAnimationFrame(() => { draw(t); requestAnimationFrame(() => ok(t)); }));
}
