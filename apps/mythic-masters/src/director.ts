// The director: the journey's cheesy scenes, played in the game itself rather than as films. The tone is found footage
// played dead straight with a lot of nonsense in it: you and Gary were taken up by a saucer, nobody believed you the
// first time, and it put you back down in the pines with a cursed totem that wants every creature in the compendium.
// You film all of it. Nobody will believe this either.
//
//   abduction  the first steps of a new journey, through your own eyes: you come to strapped in a chair in the saucer,
//              the greys panic and put you back under; you come to again on your back in the pines, two shapes over
//              you say sorry and that the planet is in trouble, get called home and go up the beam. Any key skips it.
//   arrival    the first time you stand in a region: the camera slides past you, parallel to the horizon, the region's
//              high ground behind you (parallax), then whips round and cranes up over your shoulder to reveal it.
//   lookout    a landmark you see for the first time: a push toward it, a white flash, then a slow-motion full turn
//              round where you stand, the whole place in view.
//   trail      each section of a trail you walk into: the camcorder's red light comes on and someone says something.
//   standoff   a keeper, a mythic or a new wild thing: the fight waits while the camera circles it, a case file types
//              in as loud as everything you know, and its name slams in (src/casefile.ts). One you don't know yet
//              is drowned out: you try to show it, and all the tape gets is noise.
//   freeze     a keeper or a mythic goes down, or is bound, or the whole line-up falls: an impact flash, a freeze
//              frame, the vertigo (the camera backs off as the lens narrows), speed lines, a line over it, the result.
//   found      a tape found in the world: it plays where you stand, the camera slow round the stump, a few lines.
//   gag        a three-second line on an event: a ring-out, the ink running dry, the last of the line-up stepping up.
//   faceoff    every fight's start: the two fighters' cards slide in from either edge and meet at the middle, VS
//              between them, while the camera spirals down over the arena; the cards slide off as the bars slide in.
//   entrance   how everything else comes in (src/entrances.ts), before its standoff, in the ring you stand in: whole the
//              first time and its last second and a half after that.
//   film       a mythic's own: how it enters, how it goes into the Book, what it does with you (src/films/), each whole
//              the first time and its best two seconds after that.
//
// The cameras are reels (@rustybuns/util reel.ts): takes of truck, orbit, crane and dolly-zoom shots joined by cuts,
// blends, whips, dips and flashes. The scene layer (playing, queueing, seek and pause, lines, a reel's look) is the
// shared director (@rustybuns/util/director); this one adds the tape, the bars, the freeze frame and what only this
// game has on screen. A new scene is a few takes; SCENES at the bottom names each one so a page, an agent (mm_scene,
// ?scene=<name>&t=<seconds>, window.__scenes) or a test can play it anywhere.
//
// No three.js and no DOM: main.ts draws the stage, the tests play it. The clock is the page's (real seconds).
import { identified } from "./casefile.ts";
import { PLAIN, vertigo, type View } from "./framing.ts";
import { film, partsOf, type Rolling, STARS } from "./films/script.ts";
import type { Entering } from "./entrances.ts";
import INTRO from "../content/intro.json";
import TAPE from "../content/tape.json";
import { cheese, clamp, crane, follow, inOut, orbit, reel, smoothstep as smooth, spiralShot, sweepShot, truck, type Vec3 } from "@rustybuns/util";
import { Director as Base, type Look, type Scene as BaseScene, type SceneShot, type SceneTable } from "@rustybuns/util/director";

export type BeatId = "abduction" | "arrival" | "lookout" | "trail" | "standoff" | "freeze" | "found" | "gag" | "faceoff" | "film" | "entrance" | "turn";

/** A camera the page puts over its own: a lens (vertical degrees, null: the page's) and a tilt (radians) as well. */
export type StageShot = SceneShot;
export type { Look };

/** What the page draws for a scene; zero and null are nothing. */
export interface Stage {
  /** 0..1: letterbox bars in. */
  bars: number;
  /** 0..1: on tape: the camcorder's grain, REC light and timecode. */
  tape: number;
  /** 0..1: a freeze frame, gone sepia. */
  freeze: number;
  /** Who is talking, and what they say. */
  caption: { who: string; text: string } | null;
  /** Where the caption sits while you look through your own eyes: by the grey who says it, or up top for the saucer. */
  seat: Seat;
  /** A name slammed across the screen. */
  title: { text: string; sub: string } | null;
  /** The tape's label, and the timecode running under it. */
  label: string;
  timecode: string;
  /** A camera the scene holds, and how much of the view it has (0: yours). */
  shot: StageShot | null;
  /** 0..1: black over the view (a dip), white (a flash), a whip pan's blur, and anime speed lines. */
  dip: number;
  flash: number;
  whip: number;
  speed: number;
  /** How fast time runs for what the page lets a scene slow (the world, the fight): 1 normal, 0.3 slow motion. */
  slow: number;
  /** The saucer overhead, and how bright its beam is (0..1). */
  saucer: { beam: number } | null;
  /** Through your own eyes: lids, blur, and who is leaning over you. */
  pov: Pov | null;
  /** A case file on screen (src/casefile.ts). */
  file: Dossier | null;
  /** 0..1: what you hear is drowned out, because you don't know what that is yet. */
  muffle: number;
  /** The two fighters' cards at a fight's start, `in` 0 (off the edges) to 1 (met at the middle), `vs` the badge between. */
  versus: { a: VsCard; b: VsCard; in: number; vs: number } | null;
  /** A mythic's film: src/films/stage.ts draws its set in the arena's place. */
  film: Rolling | null;
  /** The one you are about to fight, coming in (src/entrances.ts): where it is and what it is doing this second. */
  enter: Entering | null;
  /** 0..1: how far the fight HUD has slid in. Out while a scene holds the fight, in when it lets go. */
  hud: number;
}

/** What you see through your own eyes, coming to. */
export interface Pov {
  /** "ship": the saucer's room over the world, strapped in a chair; "pines": flat on your back in the wood. */
  where: "ship" | "pines";
  /** 0 shut .. 1 open. */
  lids: number;
  /** How blurry, in 1/720ths of the view's height. */
  blur: number;
  /** Seconds on the scene's script: src/saucer.ts moves its sets, its camera and the two greys by it. */
  t: number;
  /** 0..1: how far up the beam they have gone (the other grey goes first, the page staggers them). */
  up: number;
}

/** Where a line sits in the abduction: by the first grey (left), by the other grey (right), under the saucer (up top), "high" (up top on a phone, clear of the Book while it is held out), or "" (the usual place). */
export type Seat = "grey" | "other" | "saucer" | "high" | "";
/** The seat of whoever is talking, from the name before a line's colon in content/intro.json. */
export const seat = (who: string): Seat => /saucer/i.test(who) ? "saucer" : /^other grey/i.test(who) ? "other" : /^grey/i.test(who) ? "grey" : "";

/** A fighter's card in a faceoff. */
export interface VsCard { name: string; sub: string; art: string | null; tier: string }

/** A case file as far as it has typed in. */
export interface Dossier {
  /** 0..4: how loud (src/casefile.ts LEVELS). */
  level: number;
  /** "MM-0413 // CASE FILE". */
  head: string;
  /** The rows typed so far; the last may be half typed. */
  rows: string[];
  /** The stamps landed so far, in order. */
  stamps: string[];
  /** 0..1 across the screen while an anomaly scan sweeps, -1 when none. */
  scan: number;
  /** 0..1: how much the file has stopped behaving. */
  glitch: number;
}

/** One scene: the shared director's (how long, what it holds, lines, a reel, a look), and what only this game draws. */
export interface Scene extends BaseScene {
  id: BeatId;
  /** Any key cuts to the end. */
  skip: boolean;
  /** Your input waits, and in a fight so does the sim. */
  hold: boolean;
  bars: number;
  tape: number;
  freeze: number;
  lines: [at: number, line: string][];
  title?: [from: number, to: number, { text: string; sub: string }];
  /** The title's text as it changes (a name coming out from under its bars). */
  titleAt?: (t: number) => string;
  label?: string;
  saucer?: (t: number) => { beam: number } | null;
  pov?: (t: number) => Pov | null;
  file?: (t: number) => Dossier | null;
  muffle?: number | ((t: number) => number);
  versus?: (t: number) => Stage["versus"];
  film?: (t: number) => Rolling;
  enter?: (t: number) => Entering;
  /** A held scene lets the HUD slide back in from this second (by default only once it ends). */
  hudAt?: number;
}

/** Seconds the bars and the tape take to come in and go. */
export const FADE = 0.4;
/** Seconds the fight HUD takes to slide off or back. */
export const HUD_SLIDE = 0.45;

// --- the scenes --------------------------------------------------------------------------------------------------

/** How long the abduction runs. */
export const ABDUCTION = 41;
/** When you wake the second time, on your back in the pines. */
export const PINES = 12.6;
// The words are content/intro.json (`bun run cms`): first in the saucer, then on your back in the pines.
const ABDUCTED: [number, string][] = [...INTRO.inTheSaucer, ...INTRO.inThePines].map((l) => [l.at, l.say]);
/** About how many characters a second people read a caption at. */
const READ = 15;
/** Piecewise-linear through `knots` ([x, y] pairs, x rising), held flat past either end. */
const through = (knots: readonly (readonly [number, number])[], x: number) => {
  const i = knots.findIndex(([k]) => k > x);
  if (i <= 0) return i === 0 ? knots[0]![1] : knots.at(-1)![1];
  const [x0, y0] = knots[i - 1]!, [x1, y1] = knots[i]!;
  return x1 === x0 ? y1 : y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
};
/**
 * The abduction's clock. The scene is choreographed on an ABDUCTION-second script, and each line in content/intro.json
 * has its moment `at` in that script. A line too long to read before the next one comes in stretches its stretch of the
 * script to fit (a second, plus READ characters a second), so the camera slows instead of the words being cut off.
 * `real` turns a script moment into seconds played, `script` the other way, and `seconds` is how long it all plays.
 */
export function introClock(lines: readonly (readonly [number, string])[] = ABDUCTED) {
  const knots: [script: number, real: number][] = [[0, 0]];
  let real = lines[0]?.[0] ?? 0;
  if (lines[0]) knots.push([lines[0][0], real]);
  lines.forEach(([at, line], i) => {
    const next = Math.max(at, lines[i + 1]?.[0] ?? ABDUCTION), words = line.slice(line.indexOf(":") + 1).trim().length;
    real += Math.max(next - at, 1 + words / READ);
    knots.push([next, real]);
  });
  const back = knots.map(([s, r]) => [r, s] as const);
  return { seconds: real, real: (s: number) => through(knots, s), script: (t: number) => through(back, t) };
}
/** Eyelids coming up from `from`: a slow lift, one heavy blink, then open. */
const lift = (t: number, from: number) => {
  const k = smooth((t - from) / 1.8), blink = Math.max(0, 1 - Math.abs(t - from - 0.9) / 0.3);
  return clamp(k * (1 - 0.75 * blink), 0, 1);
};
/**
 * Tape 1, though nobody is filming yet: you come to strapped in a chair in the saucer, the greys panic and put you
 * back under; you come to again flat on your back in the pines with the two of them leaning over you, they tell you how
 * much trouble the planet is in, get called home and go up the beam, the Book falls out of it onto your chest and puts
 * you out, and you wake at dawn, alone with it. src/saucer.ts draws all of it, in its own sets.
 */
export function abduction(): Scene {
  // Everything below runs on the script's clock; `clock` stretches it where a line needs reading time.
  const clock = introClock();
  const pov = (t: number): Pov => t < PINES
    ? { t, where: "ship", lids: t < 9.6 ? lift(t, 1) : 1 - smooth((t - 10.4) / 1.6), blur: t < 9.6 ? 10 * (1 - smooth((t - 1) / 1.8)) : 14 * smooth((t - 10.2) / 1.8), up: 0 }
    : { t, where: "pines", lids: t < 36.3 ? lift(t, PINES + 0.3) * (1 - smooth((t - 36.05) / 0.12)) : lift(t, 36.6), blur: 13 * (1 - smooth((t - PINES - 0.4) / 1.5)) + (t > 36.3 ? 10 * (1 - smooth((t - 36.8) / 1.4)) : 0), up: smooth((t - 32.2) / 3.2) };
  const saucer = (t: number) => t < PINES ? null : { beam: t < 31.8 ? 0 : t < 35.6 ? smooth((t - 31.8) / 0.6) : 1 - smooth((t - 35.6) / 0.4) };
  return {
    id: "abduction", seconds: clock.seconds, skip: true, hold: true, bars: 0, tape: 0, freeze: 0, label: INTRO.label,
    lines: ABDUCTED.map(([at, line]) => [clock.real(at), line]),
    title: [clock.real(37.4), clock.real(40.6), { text: INTRO.title, sub: INTRO.subtitle }],
    pov: (t) => pov(clock.script(t)), saucer: (t) => saucer(clock.script(t)),
  };
}

/**
 * The first time in region n: the parallax slide past you with `view` (the land worth a look, `vista` in
 * @rustybuns/util) far behind, a whip round, and the crane up over your shoulder to reveal it. A narrator's line.
 */
export function arrival(n: number, at: Vec3, view: Vec3): Scene {
  const r = reel([
    { seconds: 3.4, shot: truck(at, view, { side: n % 2 ? 1 : -1, back: 6.5, travel: 10, height: 1.3 }) },
    { seconds: 4.4, shot: crane(at, view, { height: [1.6, 7], back: [2.4, 10] }), into: { whip: 0.45 } },
  ], { handBack: 1 });
  return { id: "arrival", seconds: r.seconds, skip: true, hold: true, bars: 1, tape: 0, freeze: 0, lines: [[0.6, `Narrator: ${cheese("mythic", n - 1)}`]], reel: r };
}

const LOOKOUT = TAPE.lookout;
/** A landmark seen the first time: a push toward it at `view`, a white flash, then a slow-motion turn round you at `at`. */
export function lookout(name: string, at: Vec3, view: Vec3, k = 0): Scene {
  const toward = Math.atan2(view.x - at.x, view.z - at.z) + Math.PI; // behind you, looking at the landmark past you
  const r = reel([
    { seconds: 1.6, shot: truck(at, view, { back: 5, travel: 3, keep: 0.6, side: k % 2 ? 1 : -1, lens: 30 }) },
    { seconds: 5.6, shot: orbit(at, { radius: 5.5, height: 1.3, rise: 2.2, start: toward, lens: 46 }), into: { flash: 0.36 }, slow: 0.3 },
  ], { handIn: 0.5, handBack: 0.9 });
  return { id: "lookout", seconds: r.seconds, skip: true, hold: true, bars: 1, tape: 0, freeze: 0, reel: r,
    lines: [[0.3, LOOKOUT[k % LOOKOUT.length]!.replaceAll("{name}", name)]] };
}

const PINE_TALK = TAPE.pineBarrensTrail;
const TRAIL_TALK = TAPE.laterTrails;
/** Walking into section k of a region's trail: the red light, a line, no hold. */
export function trail(region: string, k: number): Scene {
  const talk = region === "pine-barrens" ? PINE_TALK : TRAIL_TALK;
  return { id: "trail", seconds: 4.5, skip: false, hold: false, bars: 0, tape: 1, freeze: 0, lines: [[0.2, talk[k % talk.length]!]], label: `TAPE ${k + 2} · DAY ${Math.floor(k / 3) + 1}` };
}

const WON_SAYS = TAPE.won;
/** The fight's last moment held still, on the loser at `at`, `tall` metres: won (by `k`, the section), bound by the totem, or the whole line-up down. */
export function freeze(how: "won" | "bound" | "lost", at: Vec3, k: number, tall = 1.5, view: View = PLAIN): Scene {
  const line = how === "bound" ? TAPE.bound : how === "lost" ? TAPE.lost : WON_SAYS[k % WON_SAYS.length]!;
  // The impact: a flash and the frame freezes; then the vertigo, speed lines on a win or a bind.
  const r = reel([{ seconds: 3.2, shot: vertigo({ at, tall, reach: view.reach, yaw: view.yaw }, view), speed: how === "lost" ? 0 : 0.75 }], { handBack: 0.6 });
  return { id: "freeze", seconds: r.seconds, skip: true, hold: true, bars: 1, tape: 0, freeze: 1, lines: [[0.15, line]], reel: r, look: (t) => ({ flash: 1 - smooth(t / 0.25) }) };
}

/** Seconds each line of a found tape holds. */
const TAPE_LINE = 3.8;
/** A found tape (src/world/poi.ts) plays where it lies: `lines` ("Who: what") one after the other, the camera slow round `at`. Any key skips.
 * A sighting board's report (src/world/hunts.ts) plays the same way under its own `label`. */
export function found(title: string, lines: readonly string[], at: Vec3, k: number, label = "FOUND TAPE"): Scene {
  const seconds = 0.6 + TAPE_LINE * lines.length + 0.6;
  return {
    id: "found", seconds, skip: true, hold: true, bars: 1, tape: 1, freeze: 0,
    lines: lines.map((l, i): [number, string] => [0.6 + i * TAPE_LINE, l]),
    label: `${label} · ${title.toUpperCase()}`,
    shot: (t) => sweepShot(t, at, { radius: 6, height: 2.4, seconds, turn: 0.4, start: k * 0.9 }),
    // The tape starts: up out of black.
    look: (t) => ({ dip: 1 - smooth(t / 0.7) }),
  };
}

/** The one-liners, each once a session. */
export const GAGS = TAPE.gags;
export type Gag = keyof typeof GAGS;
export function gag(g: Gag): Scene {
  return { id: "gag", seconds: 3, skip: false, hold: false, bars: 0, tape: g === "hurt" || g === "lastUp" ? 1 : 0, freeze: 0, lines: [[0, GAGS[g]]], label: "TAPE ?" };
}

/** Someone went over the ring's edge: the fight's end holds while they fall, and the page waits for it (#8259). `line`
 *  has the narrator say so, in the shot and not over the page. */
export const overEdge = (line: boolean): Scene => ({ ...gag("ringOut"), seconds: line ? 3 : 1.3, skip: true, hold: true, ...(line ? {} : { lines: [] }) });

/** How long a faceoff runs. */
export const FACEOFF = 3.4;
/** A fight's start: `a` and `b` slide in to meet, and the camera spirals down onto `at` (between them). */
export function faceoff(a: VsCard, b: VsCard, at: Vec3, k = 0): Scene {
  const cards = (t: number) => inOut(t, { inAt: 0.1, inFor: 0.5, outAt: 2.3, outFor: 0.45 });
  const vs = (t: number) => inOut(t, { inAt: 0.5, inFor: 0.25, outAt: 2.2, outFor: 0.3 });
  return {
    id: "faceoff", seconds: FACEOFF, skip: true, hold: true, bars: 1, tape: 0, freeze: 0, lines: [], hudAt: 2.5,
    versus: (t) => ({ a, b, in: cards(t), vs: vs(t) }),
    // In from white, and speed lines while VS slams.
    look: (t) => ({ flash: 1 - smooth(t / 0.3), speed: 0.8 * vs(t) }),
    shot: (t) => spiralShot(t, at, { seconds: FACEOFF, from: [38, 22], to: [11, 3.5], turns: 0.85, start: k * 1.3, handBack: 0.7 }),
  };
}

// --- the director ------------------------------------------------------------------------------------------------

const QUIET: Stage = { bars: 0, tape: 0, freeze: 0, caption: null, seat: "", title: null, label: "", timecode: "", shot: null, saucer: null, pov: null, file: null, muffle: 0, versus: null, film: null, enter: null, hud: 1,
  dip: 0, flash: 0, whip: 0, speed: 0, slow: 1 };

/** A hand on the camera: a slow wander, the same for the same clock. */
const wobble = (t: number, s: number) => Math.sin(t * 1.7 + s) * 0.6 + Math.sin(t * 3.1 + s * 2) * 0.3 + Math.sin(t * 7.3 + s * 3) * 0.1;

export class Director extends Base<Scene> {
  stage: Stage = { ...QUIET };
  private told = new Set<Gag>();
  private eased = { bars: 0, tape: 0, freeze: 0, hud: 1, slow: 1 };
  private label = "";
  /** What waits behind an entrance (its case file, the fighters' cards), in order: the shared director keeps one waiting, not three. */
  private after: Scene[] = [];

  constructor() { super(FADE); }

  /** Plays a scene (the shared director's rule: a held one waits, or cuts off a passing line); its caption starts clear. */
  override play(s: Scene): boolean {
    const was = this.now;
    if (!super.play(s)) {
      if (!s.hold || (was?.s.id !== "entrance" && this.next?.id !== "entrance" && !this.after.length)) return false;
      this.after.push(s);
      return true;
    }
    if (this.now !== was) this.stage.caption = null;
    return true;
  }
  /** A gag, the first time only. */
  gag(g: Gag): boolean {
    if (this.told.has(g)) return false;
    if (!this.play(gag(g))) return false;
    this.told.add(g);
    return true;
  }
  /** The end of a ring-out, with the narrator's line the first time you win by one. */
  edge(won: boolean): boolean {
    const line = won && !this.told.has("ringOut");
    if (line) this.told.add("ringOut");
    return this.play(overEdge(line));
  }
  /** Cuts whatever is playing (and what waits) without a word: leaving the fight or the world. */
  override cut() { super.cut(); this.after = []; this.eased = { bars: 0, tape: 0, freeze: 0, hud: 1, slow: 1 }; this.stage = { ...QUIET }; }
  /** Jumps the scene playing to second `t`; the bars and the tape snap to it. */
  override seek(t: number): boolean {
    const s = this.now?.s;
    if (s) this.eased = { ...this.eased, bars: s.bars, tape: s.tape, freeze: s.freeze, hud: s.hold ? 0 : 1 };
    return super.seek(t);
  }

  /** dt real seconds on; `skip` is a key pressed this frame. */
  override step(dt: number, skip = false) {
    const f = super.step(dt, skip), s = f.scene, t = f.t, out = f.out;
    dt = f.dt;
    if (!this.next && this.after.length) this.play(this.after.shift()!);
    // In and out over FADE, gone by the scene's end; a freeze frame cuts in, it doesn't fade.
    const ease = (k: "bars" | "tape" | "freeze") => {
      const want = (s?.[k] ?? 0) * out;
      this.eased[k] = k === "freeze" && want > this.eased[k] ? want : this.eased[k] + clamp(want - this.eased[k], -dt / FADE, dt / FADE);
      return this.eased[k];
    };
    const bars = ease("bars"), tape = ease("tape"), frozen = ease("freeze");
    const hud = this.eased.hud = follow(this.eased.hud, !s?.hold || (s.hudAt !== undefined && t >= s.hudAt) ? 1 : 0, 1 / HUD_SLIDE, dt);
    if (s?.label) this.label = s.label;
    let shot = f.shot;
    const slow = this.eased.slow = follow(this.eased.slow, f.look.slow, 3, dt || 1);
    // On tape the camera is in somebody's hands.
    if (shot && tape > 0) {
      const c = f.clock, k = 0.15 * tape;
      shot = { ...shot, from: { x: shot.from.x + wobble(c, 1) * k, y: shot.from.y + wobble(c, 2) * k, z: shot.from.z + wobble(c, 3) * k },
        at: { x: shot.at.x + wobble(c, 4) * k * 2, y: shot.at.y + wobble(c, 5) * k * 2, z: shot.at.z + wobble(c, 6) * k * 2 } };
    }
    const shown = s?.title && t >= s.title[0] && t < s.title[1] ? s.title[2] : null;
    const title = shown && s?.titleAt ? { ...shown, text: s.titleAt(t) } : shown;
    const tc = Math.floor(f.clock * 30), ff = tc % 30, ss = Math.floor(tc / 30) % 60, mm = Math.floor(tc / 1800) % 60;
    const here = s?.pov?.(t) ?? null;
    this.stage = {
      bars, tape, freeze: frozen, title, shot, saucer: s?.saucer?.(t) ?? null, pov: here, file: s?.file?.(t) ?? null, muffle: (typeof s?.muffle === "function" ? s.muffle(t) : s?.muffle ?? 0) * out,
      caption: f.line, seat: here && f.line ? seat(f.line.who) || (here.t < 31 ? "high" : "") : "", versus: s?.versus?.(t) ?? null, film: s?.film?.(t) ?? null, enter: s?.enter?.(t) ?? null, hud: smooth(hud),
      dip: f.look.dip, flash: f.look.flash, whip: f.look.whip, speed: f.look.speed * out, slow: s ? slow : 1,
      label: this.label, timecode: `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}:${String(ff).padStart(2, "0")}`,
    };
    return f;
  }
}

// --- every scene by name -----------------------------------------------------------------------------------------

/** Where a scene is played from a name: where you stand, the land worth a look, the region's number, a variant, a place's name.
 *  A memory played back (src/memories.ts) brings what it was: a tape's lines and label, the creature a bind identified. */
export interface Where { at: Vec3; view: Vec3; n: number; k: number; name: string; lines?: readonly string[]; label?: string; creature?: string }
const SAMPLE_CARD = (name: string, tier: string): VsCard => ({ name, sub: "Lv 5", art: null, tier });
/**
 * Every scene the director has, playable anywhere from a name: the page's mm_scene command and an agent's harness
 * use it to look at one, and a new scene goes here so they can.
 */
export const SCENES = {
  abduction: () => abduction(),
  arrival: (w: Where) => arrival(w.n, w.at, w.view),
  lookout: (w: Where) => lookout(w.name, w.at, w.view, w.k),
  trail: (w: Where) => trail("pine-barrens", w.k),
  faceoff: (w: Where) => faceoff(SAMPLE_CARD("You", "common"), SAMPLE_CARD(w.name, "rare"), w.at, w.k),
  freeze: (w: Where) => freeze("won", w.at, w.k),
  bound: (w: Where) => freeze("bound", w.at, w.k),
  lost: (w: Where) => freeze("lost", w.at, w.k),
  found: (w: Where) => found(w.name, w.lines ?? ["Gary: Is this thing on?", "You: It's on. It's always on."], w.at, w.k, w.label),
  identified: (w: Where) => identified(w.creature ?? "jersey-devil", w.name, Math.max(1, w.n), w.at),
  // a mythic's films: "champ-entrance", "champ-bind", "champ-loss", and "champ-entrance-short" for the two-second one
  ...Object.fromEntries(STARS.flatMap((id) => partsOf(id).flatMap((part) => [[`${id}-${part}`, () => film(id, part)], [`${id}-${part}-short`, () => film(id, part, true)]]))),
} satisfies SceneTable<Where, Scene>;
export type SceneName = keyof typeof SCENES;
