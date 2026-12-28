// A fighter's body is a beast: modelled by blender/beast.py from its sheet in beasts/, given bones and skin
// weights by auto-rig's voxel rigger (scripts/beasts.ts writes public/models/<id>.rig.json), and driven here
// by closed-chain IK. The root rides the fighter, the feet plant on the ground and step when they're left
// behind, the head looks at the other fighter, the tail lags the turns, and the fighter's state poses the body:
// an attack coils the other way through its wind-up and snaps into the strike by how the move looks (a lunge on
// a slam, a rear on a rising strike or a nova, a thrust on a jab or beam), sized by the archetype's style, with
// the body pitching and twisting about the hips, the wings snapping and the tail whipping along; a hit throws
// the body back, a guard and a charge crouch, a dash leans in, flight banks, a landing squashes. The limbs that
// hang (arms, fins, the tail's own bones) trail the body's turns, lunges and hits and swing back; everything else
// (spikes, horns) follows its bones.
import { Tile, type Pip } from "./tiles.ts";
import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { arr, check, int, num, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { getJson } from "@rustybuns/util/http";
import { clamp01 } from "@rustybuns/util";
import { rigFromWire, type RigResult } from "@rustybuns/rig";
import { DAMP, IkRig } from "@rustybuns/rig/ik";
import { loadGlb, type Model } from "@rustybuns/rig/model";
import { bakedLoader, bakedPath, DETAILS, type Detail } from "./baked.ts";
import { drawnEyes, EYE_PART, eyeLookFor, eyeMaterial, type EyeUniforms, eyeUniforms, type Face, drops, lidMaterial, pupils, rounder, shadeFace, SOFT, takeNostrils } from "./eyes.ts";
import { Secondary } from "./secondary.ts";
import { CARD_COLOR, CARD_FACE, CARD_FRAG_PARS, CARD_LIGHT, CARD_NORMAL, CARD_VERT, CARD_VERT_PARS, LOOSE_PARS, LooseLag, looseVert, cardParts, looseParts, reachOf, rootOf, soundNormals, tipOf } from "./loose.ts";
import { BARE, type Coat, coatFor, coatMesh, coatUniforms, type CoatUniforms, FUR_COLOR, FUR_FRAG_PARS, FUR_VERT, FUR_VERT_PARS, lengths, ROOT_COLOR, ROOT_FRAG_PARS, ROOT_VERT, ROOT_VERT_PARS } from "./fur.ts";
import { seat } from "./seat.ts";
import { smoothNormals } from "./smooth.ts";
import { hideDetail, realDetail, type RealSkin, realSkin, surfaceFor, surfaceOf, type Surface } from "./hide.ts";
import type { Archetype, Body, Move } from "./roster.ts";
import type { Motion } from "./moves.ts";
import { FX_TIME, fieldLook, type FieldLook } from "./effects.ts";
import type { Field } from "./fields.ts";
import { jointed } from "./knees.ts";
import { ArmSwing } from "./arms.ts";
import { HOP, type Hop, hopAt, type HopKind, HOPS, type HopWay } from "./hop.ts";
import { bend, type Fold, foldOf } from "./leg.ts";
import { Clear, solidFor } from "./solid.ts";
import { bellies, MUSCLE_VERT, Muscles, muscleVertPars } from "./muscle.ts";
import { ARENA, HANG, held, poise, RISE, swingOf, type Fighter } from "./sim.ts";
import { tellOf } from "./tells.ts";

const B64 = str(1 << 24, { min: 0, re: /^[A-Za-z0-9+/=]*$/ });
/** The rig sidecar: auto-rig's result over the wire, plus which tips are feet. The model is normalized
 * (standing on y = 0, bounding box diagonal 2, facing +x), so `height` and `extent` are in that space. A baked copy's
 * sidecar (scripts/baked-rigs.ts) adds the original's box to fit by (`fitTo`) and the original GLB's hash (`from`). */
export const BeastRig = obj({
  joints: B64, parents: B64, skinIndex: B64, skinWeight: B64,
  grid: obj({ dims: arr(num(1, 4096), 3, { min: 3 }), h: num(0, 10), origin: arr(num(-10, 10), 3, { min: 3 }), solid: num(0, 1e9) }),
  timings: obj({ voxelize: num(0, 1e6), distance: num(0, 1e6), skeleton: num(0, 1e6), weights: num(0, 1e6) }),
  tips: arr(int(0, 1023), 64), feet: arr(int(0, 1023), 8), wings: arr(int(0, 1023), 8), height: num(0.01, 2), extent: num(0.01, 2),
  fitTo: opt(arr(num(-1e4, 1e4), 6, { min: 6 })), from: opt(str(32)),
  /** Each joint's name, on a rig taken from the beast's sheet (scripts/sheet-bones.ts): `head`, `jaw`, `l_elbow`. */
  names: opt(arr(str(40), 1024)),
  /** On such a rig, how far the skin goes forward, along and across: its joints stop inside the snout and the toes. */
  skin: opt(arr(num(0, 2), 3, { min: 3 })),
});
export type BeastRig = Of<typeof BeastRig>;

/** Tips low enough to stand on: within `frac` of the model's height off the ground. */
export function feetOf(rig: RigResult, tips: number[], height: number, frac = 0.15): number[] {
  return tips.filter((t) => rig.joints[t * 3 + 1] < height * frac);
}

/** Whether the feet stand in pairs: an even count splits half on each side of the centreline (z), none on it.
 * A count alone can't tell a lost hind foot from the low tail tip that took its place; the sides can.
 * An odd count (a tripod, a single hopping foot) passes. */
export function feetPaired(rig: Pick<RigResult, "joints">, feet: number[], extent: number): boolean {
  if (feet.length % 2) return true;
  const z = feet.map((t) => rig.joints[t * 3 + 2]! / extent);
  return z.filter((v) => v > 0.02).length === feet.length / 2 && z.filter((v) => v < -0.02).length === feet.length / 2;
}

/** Tips that are wings: high up and far out to the side. With `count` (the sheet's `wings`), only that many,
 * the furthest out first: long hair, a hydra's outer heads or a wide horn's tips are high and wide too. Wings
 * folded upright over the back (a sphinx) stay near the centreline, so when the wide rule finds fewer than
 * `count`, a mirrored pair of tips in the beast's top half fills in. */
export function wingsOf(rig: Pick<RigResult, "joints">, tips: number[], height: number, extent: number, count?: number): number[] {
  const J = rig.joints;
  const y = (t: number) => J[t * 3 + 1]!, z = (t: number) => J[t * 3 + 2]!;
  const found = tips.filter((t) => y(t) > height * 0.5 && Math.abs(z(t)) > extent * 0.3);
  if (count === undefined) return found;
  const reach = (t: number) => Math.abs(z(t)) / extent + y(t) / height;
  const byReach = (a: number, b: number) => reach(b) - reach(a) || a - b;
  const twin = (t: number) => tips.some((u) => u !== t && Math.abs(J[u * 3]! - J[t * 3]!) < 0.05 * extent && Math.abs(y(u) - y(t)) < 0.05 * height && Math.abs(z(u) + z(t)) < 0.05 * extent);
  const folded = tips.filter((t) => !found.includes(t) && y(t) > height * 0.5 && Math.abs(z(t)) > extent * 0.1 && twin(t));
  return [...found.sort(byReach), ...folded.sort(byReach)].slice(0, count).sort((a, b) => a - b);
}

/** Which of its sheet's tips is a tail reared over the back (a scorpion's), by the model's id. */
const REARED_TAIL: Record<string, number> = { manticore: 5 };

/** The highest of `rest` and the tips around it: horns, ears, a snout. */
function headOf(rig: RigResult, sheet: BeastRig, rest: number[]): number[] {
  const J = rig.joints;
  const top = rest.reduce((a, b) => (J[b * 3 + 1]! > J[a * 3 + 1]! ? b : a));
  const near = 0.35 * Math.max(sheet.height, sheet.extent);
  return rest.filter((t) => Math.hypot(J[t * 3]! - J[top * 3]!, J[t * 3 + 1]! - J[top * 3 + 1]!, J[t * 3 + 2]! - J[top * 3 + 2]!) < near);
}

/** The head (the highest tip that isn't a foot or a wing, and the tips around it: horns, ears, a snout) and
 * the tail (the rearmost tip well behind the root), found from the rig at rest. Either may be missing. */
export function headAndTail(rig: RigResult, sheet: BeastRig, id?: string): { head: number[]; tail: number | null } {
  // a tail reared over the back is the highest tip, and so would pass for the head: the sheet's id names it
  const reared = id !== undefined ? sheet.tips[REARED_TAIL[id] ?? -1] ?? null : null;
  const J = rig.joints, rest = sheet.tips.filter((t) => !sheet.feet.includes(t) && !sheet.wings.includes(t) && t !== reared);
  if (reared !== null) return { head: rest.length ? headOf(rig, sheet, rest) : [], tail: reared };
  if (rest.length === 0) return { head: [], tail: null };
  // a tail held up behind, or a fin on the back, is higher than a head carried low: on a body longer than it is tall, the head
  // is out ahead of the root if anything on its middle line is
  const ahead = (t: number) => (J[t * 3]! - J[0]!) / sheet.extent, long = sheet.extent > sheet.height && rest.some((t) => ahead(t) > 0.25 && Math.abs(J[t * 3 + 2]!) < 0.15 * sheet.extent);
  const head = headOf(rig, sheet, long ? rest.filter((t) => ahead(t) > 0.05) : rest);
  const back = rest.filter((t) => !head.includes(t) && J[t * 3]! < J[0]! - 0.25 * sheet.extent);
  const tail = back.length ? back.reduce((a, b) => (J[b * 3]! < J[a * 3]! ? b : a)) : null;
  return { head, tail };
}

/** How upright the body stands, 0 (hips half its height up, a four-legged beast) to 1 (hips high, a biped): the rig
 * root's height over the body's. A body whose head stands over its hips (a winged biped) is measured to its head, not
 * to wing tips towering over it; wings folded over a back that runs forward (a sphinx's) still count. */
export function uprightOf(rig: Pick<RigResult, "joints">, sheet: Pick<BeastRig, "tips" | "feet" | "wings" | "height">): number {
  const J = rig.joints, y = (t: number) => J[t * 3 + 1]!;
  const body = sheet.tips.filter((t) => !sheet.feet.includes(t) && !sheet.wings.includes(t));
  let height = sheet.height;
  if (body.length && sheet.wings.length) {
    const head = body.reduce((a, b) => (y(b) > y(a) ? b : a));
    const top = Math.max(...sheet.tips.map(y));
    if (Math.abs(J[head * 3]! - J[0]!) < y(head) - J[1]! && y(head) < top) height *= y(head) / top;
  }
  return clamp01((J[1]! / height - 0.45) / 0.25);
}

/** Where an attack is in its pose, 0 to 1 each: `wind` is the coil, pulled back by 40% of the wind-up and held there
 * (the body pulls the other way, long enough to read and answer), `k` the strike that snaps out over the last 25%,
 * holds while the move is live, and eases off through the recovery. */
export function attackPose(f: Fighter): { slot: Move["slot"]; fx: Move["fx"]; k: number; wind: number; motion: Motion | undefined } | null {
  if (f.state !== "attack" || !f.act) return null;
  const fr = swingOf(f), t = f.t, ease = (x: number) => { const e = Math.max(0, Math.min(1, x)); return e * e * (3 - 2 * e); };
  // A charge with its button down stays coiled for as long as it is held: it strikes when it is let go, not before.
  const coiled = t < fr.startup && f.act.move.tempo.kind === "charge" && !!f.act.key && f.prev[f.act.key];
  const u = t / fr.startup;
  const k = coiled ? 0 : t < fr.startup ? ease((u - 0.75) / 0.25) : t < fr.startup + fr.active ? 1 : ease(1 - (t - fr.startup - fr.active) / fr.recovery);
  const wind = t < fr.startup ? ease(u / 0.4) * (1 - k) : 0;
  return { slot: f.act.move.slot, fx: f.act.move.fx, k, wind, motion: f.act.move.motion };
}

/** One pose of a blow, off the body's own stance: the hips ahead and up (`x`, `y`), the nose up (`pitch`), the body turned and
 * leaning (`yaw`, `roll`), and the head ahead, up and aside of the body. Lengths are of the height, angles radians. */
export interface Stand { x: number; y: number; pitch: number; yaw: number; roll: number; headX: number; headY: number; headZ: number }
/** A blow the way a kind of skeleton throws it, as the poses it goes through: `gather` through the wind-up, `hit` as it
 * lands, `past` where its weight carries it on to; then it comes home over the recovery. `brace` is how it stands while its
 * button is held, in place of the gather, a pose only a quick blow can pass through: `feet` is how far back under the body
 * the front feet step for it, one after the other. */
export interface Blow { gather: Stand; hit: Stand; past: Stand; brace?: Stand & { feet: number };
  /** It leaves the ground with the blow, this high (of the height). */
  leap?: number }
export type Blows = Partial<Record<Move["slot"], Blow>>;
/** Who throws which attacks its own way. The hodag's strong one is a rhino's or a bison's: back over its haunches with the
 * horns brought low, a drive from the hinds with them still low, then the head and shoulders heave up under the foe. Its
 * light one is a boar's slash: the head dips to one side, then whips across and up through the foe. */
export const BLOWS: Record<string, Blows> = {
  hodag: {
    light: {
      gather: { x: -0.08, y: -0.02, pitch: -0.04, yaw: 0.34, roll: 0.1, headX: -0.06, headY: -0.22, headZ: -0.42 },
      hit: { x: 0.1, y: 0, pitch: 0.02, yaw: -0.05, roll: 0, headX: 0.14, headY: -0.08, headZ: 0.05 },
      past: { x: 0.1, y: 0.01, pitch: 0.12, yaw: -0.36, roll: -0.1, headX: 0.02, headY: 0.26, headZ: 0.45 },
    },
    heavy: {
      gather: { x: -0.24, y: 0.07, pitch: 0.08, yaw: 0.16, roll: 0.05, headX: -0.1, headY: -0.24, headZ: -0.1 },
      hit: { x: 0.3, y: 0, pitch: -0.08, yaw: 0, roll: 0, headX: 0.2, headY: -0.16, headZ: 0 },
      past: { x: 0.32, y: 0.05, pitch: 0.4, yaw: -0.18, roll: -0.08, headX: 0.12, headY: 0.5, headZ: 0.12 },
    },
    // sat down on its haunches, then off the hinds and up through the foe, the body coming level as it hangs
    launcher: {
      gather: { x: -0.16, y: -0.1, pitch: 0.06, yaw: 0, roll: 0, headX: -0.08, headY: -0.2, headZ: 0 },
      hit: { x: 0.16, y: 0.06, pitch: 0.5, yaw: 0, roll: 0, headX: 0.1, headY: 0.2, headZ: 0 },
      past: { x: 0.12, y: 0.04, pitch: 0.12, yaw: 0, roll: 0, headX: 0.08, headY: 0.3, headZ: 0 },
      leap: 0.6,
    },
  },
};
/** Heavy beasts on four feet with a horn to hook with, which strike as the hodag does. */
const HORNED = new Set(["emela-ntouka", "camahueto"]);
const AT_EASE: Stand = { x: 0, y: 0, pitch: 0, yaw: 0, roll: 0, headX: 0, headY: 0, headZ: 0 };
const STAND_KEYS = Object.keys(AT_EASE) as (keyof Stand)[];
/** When a blow is in which pose: gathered by `GATHERED` of the wind-up, let go at `LOOSED` of it; and how fast (per second) the body follows. */
const GATHERED = 0.5, LOOSED = 0.72, BLOW_EASE = 45;
/** A button still down this many frames into the wind-up is held, not tapped. */
const HELD = 5;
const heldBack = (f: Fighter) => f.t < swingOf(f).startup && f.act?.move.tempo.kind === "charge" && !!f.act.key && !!f.prev[f.act.key];
/** The two poses a blow is between now and how far along (0 to 1): slow into the gather, ever faster into the hit. */
function blowAt(b: Blow, f: Fighter): [Stand, Stand, number] {
  const fr = swingOf(f), t = f.t, u = t / fr.startup, ease = (x: number) => { const e = Math.max(0, Math.min(1, x)); return e * e * (3 - 2 * e); };
  if (t < fr.startup) {
    if (b.brace && f.t >= HELD && heldBack(f)) return [AT_EASE, b.brace, ease(u / GATHERED)];
    if (u < LOOSED || heldBack(f)) return [AT_EASE, b.gather, ease(u / GATHERED)];
    return [b.gather, b.hit, ((u - LOOSED) / (1 - LOOSED)) ** 2];
  }
  const since = t - fr.startup, on = fr.active + 2, held = on + fr.recovery * 0.15;
  return since < held ? [b.hit, b.past, Math.sin(Math.min(1, since / on) * Math.PI / 2)] : [b.past, AT_EASE, ease((since - held) / (fr.active + fr.recovery - held))];
}

/** A leaping blow: it leaves the ground `off` frames before it lands, is highest `top` of the way through its time in the air,
 * and is down again `down` of the way through its recovery. `front` and `hind` are when each pair of legs starts to draw up
 * under the body and how long it takes (seconds): the hinds push to their full stretch and trail before they tuck. */
const LEAP = { off: 5, top: 0.4, down: 0.75, front: [0, 0.12], hind: [0.1, 0.18] } as const;
/** How high through its leap a blow is, 0 to 1: thrown up hard, slowing to the top, and falling. */
function leapAt(f: Fighter): number {
  const fr = swingOf(f), from = fr.startup - LEAP.off, p = (f.t - from) / (LEAP.off + fr.active + fr.recovery * LEAP.down);
  return p <= 0 || p >= 1 ? 0 : 1 - (p < LEAP.top ? 1 - p / LEAP.top : (p - LEAP.top) / (1 - LEAP.top)) ** 2;
}

/** How each archetype throws itself into a move: how big the motion is, how low it crouches to coil, how far it
 * twists at the hips, and whether a slam is a stamp of the front feet. */
const STYLE: Record<Archetype, { amp: number; crouch: number; twist: number; stomp: number }> = {
  skirmisher: { amp: 1.1, crouch: 0.09, twist: 0.3, stomp: 0 },
  flyer: { amp: 0.9, crouch: 0.05, twist: 0.15, stomp: 0 },
  tank: { amp: 0.75, crouch: 0.04, twist: 0.1, stomp: 0.22 },
  bruiser: { amp: 1.2, crouch: 0.07, twist: 0.45, stomp: 0.08 },
};

/** How loosely a hanging limb rides its body, by archetype (a fraction of the head's spring), and the furthest it
 * swings off its pose, in radians: a tank's arms are heavy and slow, a skirmisher's quick. */
const LIMB_SOFT: Record<Archetype, number> = { tank: 0.5, bruiser: 0.45, flyer: 0.6, skirmisher: 0.35 };
const LIMB_SWING = 0.55;
/** The most a limb trailing the body changes its swing in a frame (radians): a body stopped dead threw it right over in one. */
const LIMB_QUICK = 0.2;
/** How steeply a tail or an arm climbs off ground it starts below (the sine): a short bone after a thinner one stood straight up. */
const LAID = { climb: 0.5, quick: 0.35 } as const;
/** A flyer's arms in flight: the way they sweep to in the body's own frame (back, down, out), how much of the way
 * (0 to 1), and how far past LIMB_SWING (radians) the sweep may turn the shoulder. */
const FLY_TUCK = { back: -1, down: -0.45, out: 0.2, amount: 0.8, reach: 0.9 } as const;

/** The bones of a tail alone, root first (none that also carries a foot, a wing or a head), with how far the skin hangs below
 * each joint at rest: no further than the joint stands off the ground, so a tail that rests on it still may. */
function tailLineOf({ model, rig }: Beast, tail: number, others: readonly number[]): { j: number; to: number; thick: number }[] {
  const shared = new Set<number>([0]), J = rig.joints, line: { j: number; to: number; thick: number }[] = [];
  for (const o of others) for (let j = o; j >= 0; j = rig.parents[j]!) shared.add(j);
  for (let to = tail, j = rig.parents[to]!; j >= 0 && !shared.has(to); to = j, j = rig.parents[j]!) line.unshift({ j, to, thick: 0 });
  const below = new Map(line.map((l) => [l.to, [] as number[]]));
  for (const { geometry, start, count } of model.parts) {
    const at = geometry.getAttribute("position");
    for (let i = 0; i < count; i++) {
      const v = (start + i) * 4;
      let top = 0;
      for (let n = 1; n < 4; n++) if (rig.skinWeight[v + n]! > rig.skinWeight[v + top]!) top = n;
      const j = rig.skinIndex[v + top]!, under = J[j * 3 + 1]! - at.getY(i);
      if (under > 0) below.get(j)?.push(under);
    }
  }
  for (const l of line) { const d = below.get(l.to)!.sort((a, b) => a - b); l.thick = Math.min(d[Math.floor(d.length * 0.9)] ?? 0, Math.max(0, J[l.to * 3 + 1]!)); }
  return line;
}

/** The limbs that hang from the body: tips that aren't a foot, a wing or the head (the tail is one: its tip rides a
 * goal, and its own bones swing on top), each with the top of the bones it owns alone (up from the tip until a bone a
 * foot, wing or head also hangs from). A limb that owns no bone (a horn on the head) has nothing to swing; a hand
 * with fingers swings once, from its furthest tip. */
export function hangingLimbs(rig: RigResult, sheet: BeastRig, head: number[]): { top: number; tip: number }[] {
  const P = rig.parents, J = rig.joints, held = [...sheet.feet, ...sheet.wings, ...head];
  const shared = new Set<number>([0]);
  for (const t of held) for (let j = P[t]!; j >= 0; j = P[j]!) shared.add(j);
  const far = new Map<number, number>();
  const d = (a: number, b: number) => Math.hypot(J[a * 3]! - J[b * 3]!, J[a * 3 + 1]! - J[b * 3 + 1]!, J[a * 3 + 2]! - J[b * 3 + 2]!);
  for (const t of sheet.tips) {
    if (held.includes(t)) continue;
    let top = -1;
    for (let j = P[t]!; j > 0 && !shared.has(j); j = P[j]!) top = j;
    if (top < 0) continue;
    const had = far.get(top);
    if (had === undefined || d(t, top) > d(had, top)) far.set(top, t);
  }
  return [...far].map(([top, tip]) => ({ top, tip }));
}

/** How much of the body's weight a move throws into it: a jab barely shifts it, a slam drops it. */
const WEIGHT: Record<Move["slot"], number> = { light: 0.25, heavy: 1, launcher: 0.7, special: 0.3, beam: 0.4, ultimate: 1.2 };

/** `knees`: the joints `jointed` gave it that bend one way. */
export interface Beast { model: Model; rig: RigResult; sheet: BeastRig; knees?: readonly number[] }
/** How many beasts stay loaded: 70-odd species at ~0.3 MB each would hold 20 MB on a phone, so a long walk lets the oldest go. */
export const BEAST_CAP = 12;
/** How many stay loaded now: a page that draws more at once than a match does (scripts/matrix.ts) raises it, or it would lose textures it is still drawing. */
export const KEPT = { most: BEAST_CAP };
// A Map keeps insertion order, so the first key is the beast used longest ago: a hit moves its key to the end.
const cache = new Map<string, Promise<Beast | null>>();
const settled = new Set<string>(); // ids whose load finished; a load in flight is never evicted
const stale = new Set<string>();
const rebuilt = new Set<string>(); // ids rebuilt since the page opened: their baked copies are older, so the originals load

/** Each loose part's reach per vertex (loose.ts `reachOf`), worked out once per beast: how far out from the body (every
 * part that isn't loose) it sits. */
const REACH = new WeakMap<Beast, Map<number, Float32Array>>();
function reachFor(beast: Beast, part: number, gains: readonly number[]): Float32Array {
  let byPart = REACH.get(beast);
  if (!byPart) REACH.set(beast, (byPart = new Map()));
  let r = byPart.get(part);
  if (!r) {
    const parts = beast.model.parts, own = parts[part]!.geometry.getAttribute("position").array;
    const body: number[] = [];
    parts.forEach((p, i) => { if (!gains[i]) { const a = p.geometry.getAttribute("position").array; for (let k = 0; k < a.length; k++) body.push(a[k]!); } });
    r = reachOf(own, body, beast.sheet.height, gains[part]!);
    byPart.set(part, r);
  }
  return r;
}

/** A baked hide map's mean colour (linear), which beast.py writes into the body material's extras. */
const HideMean = arr(num(0, 1), 3, { min: 3 });
/** Each card part's shading per vertex, worked out once per beast: how far along the card (loose.ts `tipOf`, its reach
 * from the coat) and the coat's colour at its root (`rootOf`: the coat's vertex colour times its material and baked
 * hide's mean). The coat is the mapped part (the biggest with no map); a card's reach is from every part that isn't one. */
type Card = { tip: Float32Array; root: Float32Array; normal: Float32Array };
const CARDS = new WeakMap<Beast, Map<number, Card>>();
function cardFor(beast: Beast, part: number, cards: readonly boolean[]): Card {
  let byPart = CARDS.get(beast);
  if (!byPart) CARDS.set(beast, (byPart = new Map()));
  let c = byPart.get(part);
  if (!c) {
    const parts = beast.model.parts, mat = (i: number) => { const m = parts[i]!.material; return (Array.isArray(m) ? m[0] : m) as THREE.MeshStandardMaterial; };
    let coat = parts.findIndex((_, i) => !!mat(i).map);
    if (coat < 0) parts.forEach((p, i) => { if (coat < 0 || p.count > parts[coat]!.count) coat = i; });
    const own = parts[part]!.geometry.getAttribute("position").array, rest: number[] = [];
    parts.forEach((p, i) => { if (!cards[i]) { const q = p.geometry.getAttribute("position").array; for (let k = 0; k < q.length; k++) rest.push(q[k]!); } });
    const cg = parts[coat]!.geometry, pos = cg.getAttribute("position"), col = cg.getAttribute("color"), m = mat(coat);
    const mean = (m.map ? check(HideMean, m.userData.hide_mean) : null) ?? [1, 1, 1];
    const colour = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { colour[i * 3] = col ? col.getX(i) : 1; colour[i * 3 + 1] = col ? col.getY(i) : 1; colour[i * 3 + 2] = col ? col.getZ(i) : 1; }
    const nrm = cg.getAttribute("normal");
    c = { tip: tipOf(reachOf(own, rest, beast.sheet.height, 1)), root: rootOf(own, pos.array, colour, [m.color.r * mean[0]!, m.color.g * mean[1]!, m.color.b * mean[2]!]),
      normal: soundNormals(nrm ? rootOf(own, pos.array, nrm.array, [1, 1, 1]) : Float32Array.from(parts[part]!.geometry.getAttribute("normal").array)) };
    byPart.set(part, c);
  }
  return c;
}

/** A beast's skin merged into one geometry (Puppet's `merged`), built once and shared. */
const MERGED = new WeakMap<Beast, THREE.BufferGeometry>();
/** Frees a beast's geometry and every texture its materials hold (puppets clone the geometry and materials, not the textures). */
function release(b: Beast | null) {
  if (!b) return;
  for (const part of b.model.parts) {
    part.geometry.dispose();
    for (const m of Array.isArray(part.material) ? part.material : [part.material]) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  }
}
const sources = new Map<string, string>(); // each loaded beast's files, by cache key: its GLB's path
function drop(key: string) {
  const p = cache.get(key);
  cache.delete(key); settled.delete(key); sources.delete(key);
  void p?.then(release);
}
const keyOf = (id: string, detail: Detail) => (detail ? `${id}.lod${detail}` : id);
/** The ids loaded now, least recently used first (the test reads it to check the cap). */
export const loadedBeasts = (): string[] => [...cache.keys()];
/** Each loaded beast's GLB, by id (and `.lodN` for a lower-detail copy): baked/models/... or models/... (the probe reads it). */
export const beastSources = (): Record<string, string> => Object.fromEntries(sources);

/** Forget a beast so the next `loadBeast` fetches its files again (scripts/beasts.ts --watch rebuilt it). */
export function forgetBeast(id: string) { for (const d of DETAILS) drop(keyOf(id, d)); stale.add(id); rebuilt.add(id); }

/** A beast's GLB and rig sidecar at `base` (a path without .glb or .rig.json); null when either is missing. */
async function fetchBeast(id: string, base: string, q = "", loader?: GLTFLoader): Promise<Beast | null> {
  const [glb, sheet] = await Promise.all([fetch(`/${base}.glb${q}`), getJson(`/${base}.rig.json${q}`, BeastRig)]);
  if (!glb.ok || !sheet) return null;
  const model = await loadGlb(await glb.arrayBuffer(), id, undefined, { loader, fitTo: sheet.fitTo });
  smoothNormals(model.parts.map((p) => p.geometry));
  if (!eyeLookFor(id)) seat(model);   // the ones with eyes of their own (eyes.ts) are placed there
  const three = (a: number[]): [number, number, number] => [a[0]!, a[1]!, a[2]!];
  const rig = rigFromWire({ ...sheet, grid: { ...sheet.grid, dims: three(sheet.grid.dims), origin: three(sheet.grid.origin) } });
  return KNEES.on ? jointed({ model, rig, sheet }) : { model, rig, sheet };
}
/** Off only in the studio (`?knees=0`), to see a beast on the legs its files give it. */
export const KNEES = { on: true };

/** The beast's model and rig, fetched once per id and detail (the last BEAST_CAP used stay); null when its files are
 * missing. Once main.ts has handed over its renderer (baked.ts `useBaked`), the baked copy loads: `detail` 1 and 2 are
 * the lower-detail ones. Before that, or for a beast rebuilt since the page opened, the original loads, and a lower
 * detail is null. */
export function loadBeast(id: string, bust = "", detail: Detail = 0): Promise<Beast | null> {
  const key = keyOf(id, detail);
  let p = cache.get(key);
  if (p) { cache.delete(key); cache.set(key, p); return p; }
  p = (async () => {
    const fresh = stale.delete(id), q = bust || (fresh ? `?t=${Date.now()}` : "");
    const loader = q || rebuilt.has(id) ? null : bakedLoader();
    const from = async (base: string, q = "", l?: GLTFLoader) => {
      const b = await fetchBeast(id, base, q, l);
      if (b && cache.get(key) === p) sources.set(key, `${base}.glb`);
      return b;
    };
    if (loader) {
      const b = await from(bakedPath(id, detail), "", loader).catch((e) => { console.warn("[beasts] baked", id, detail, e); return null; });
      if (b) return b;
    }
    return detail ? null : from(`models/${id}`, q);
  })().catch((e) => { console.warn("[beasts]", id, e); return null; });
  cache.set(key, p);
  void p.then(() => {
    if (cache.get(key) !== p) return; // forgotten or reloaded while it loaded
    settled.add(key);
    for (const old of cache.keys()) {
      if (cache.size <= KEPT.most) break;
      if (old !== key && settled.has(old)) drop(old);
    }
  });
  return p;
}

/** Forget a beast's cached files and fetch them again past the browser cache (the dev server just rebuilt them). */
export function reloadBeast(id: string): Promise<Beast | null> {
  for (const d of DETAILS) drop(keyOf(id, d));
  rebuilt.add(id);
  return loadBeast(id, `?v=${Date.now()}`);
}

/**
 * Per-material shading in the style of a GameCube-era fighter, patched into the standard material so the
 * lights, shadows and skinning stay three.js's own (no extra pass): TF2's "Illustrative Rendering" (Mitchell,
 * Francke, Eng, 2007) half-Lambert warped diffuse so the unlit side stays soft rather than black, a cool
 * sky fill in shadow against the warm sun, a view-dependent rim, and a value gradient dark at the feet to
 * bright at the head. `top` is the model's height, shared by every material of one beast.
 */
const SHADE_KEY = "beast-shade-v4";
/** How much each material is flashing now (0 or 1), as its shader reads it: a flash sits on the edges of the body, so a
 * charging beast keeps its own colours. Over the whole hide it washed out to cream. */
const flashing = new WeakMap<THREE.Material, { value: number }>();
const flashOf = (m: THREE.Material) => { let u = flashing.get(m); if (!u) flashing.set(m, u = { value: 0 }); return u; };
/** A spot on a model whose normals cancel out has none to normalize: a NaN pixel, which the bloom spreads into a black block
 * over most of the screen. There it faces the camera instead. (`!( x > y )` is also true of a NaN.) */
const WHOLE_NORMAL = "if ( !( dot( normal, normal ) > 0.5 ) ) normal = normalize( vViewPosition );";
function stylize(m: THREE.MeshStandardMaterial, top: { value: number }, name: string, fx: FieldLook | null = null, amt: { value: number } = { value: 1 }, surface: Surface = "hide", loose: LooseLag["uniforms"] | null = null, card = false, coat: { u: CoatUniforms; layer: boolean } | null = null, real: RealSkin | null = null, flex: Muscles["flex"] | null = null) {
  // a hide baked into a map (beast.py `hide`) already draws its grain; the shader's own on top washed it out
  // a card is too thin and flat for the grain: its bump tore along the edges and its tips lightened toward white (#5199)
  const kind = m.map || card || real ? null : surfaceFor(name, surface), hd = real ? realDetail(real, coat ? "vFurL * uFurStand * ( 1.0 - uFurThin )" : "0.0") : kind ? hideDetail(kind) : null;
  const hard = /horn|claw|spike|tooth|teeth|beak|talon|tusk|fang|bone/.test(name);
  if (hard) m.roughness = Math.min(m.roughness, 0.32);
  else if (m.roughnessMap) m.roughness = 1; // a baked hide's roughness map says where it shines (wet skin, a scale's crown)
  else m.roughness = Math.max(0.78, Math.min(m.roughness, 0.9)); // hide, fur and scale take light softly: no vinyl sheen
  if (card || coat) { m.roughness = 1; m.metalness = 0; }
  if (coat || real) { m.roughness = 1; m.roughnessMap = null; } // hair doesn't shine; a real skin says itself where it is damp
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTop = top; sh.uniforms.uFlash = flashOf(m);
    if (fx) { sh.uniforms.uFxTime = FX_TIME; sh.uniforms.uFxAmt = amt; }
    sh.vertexShader = "varying float vBeastY;\nuniform float uTop;\n" + (fx ? "varying vec3 vFxPos;\n" : "") + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + (fx ? "vFxPos = position / max(uTop, 1e-4);\n" : "") + "vBeastY = clamp(position.y / max(uTop, 1e-4), 0.0, 1.0);" + (hd ? hd.vert : ""));
    if (hd) sh.vertexShader = "varying vec3 vHideP;\n" + sh.vertexShader;
    if (flex) {
      sh.uniforms.uFlex = flex;
      sh.vertexShader = muscleVertPars(flex.value.length) + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + MUSCLE_VERT);
    }
    if (loose) {
      Object.assign(sh.uniforms, loose);
      sh.vertexShader = LOOSE_PARS + sh.vertexShader.replace("#include <skinning_vertex>", "#include <skinning_vertex>\n" + looseVert(card));
    }
    if (card) {
      sh.vertexShader = CARD_VERT_PARS + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + CARD_VERT).replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n" + CARD_NORMAL);
    }
    if (coat) {
      Object.assign(sh.uniforms, coat.u);
      sh.vertexShader = (coat.layer ? FUR_VERT_PARS : ROOT_VERT_PARS) + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + (coat.layer ? FUR_VERT : ROOT_VERT));
    }
    // half-Lambert squared: a surface turned from the light keeps a soft share of it
    // only the diffuse term is wrapped: the specular BRDF divides by the true N.L and blows up on the dark side
    const pars = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
      "reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );",
      "float wrap = saturate( dot( geometryNormal, directLight.direction ) * 0.5 + 0.5 );\n\tfloat band = mix( wrap * wrap, smoothstep( 0.3, 0.7, wrap ), 0.6 );\n\treflectedLight.directDiffuse += band * directLight.color * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );");
    sh.fragmentShader = "varying float vBeastY;\nuniform float uFlash;\n" + sh.fragmentShader
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= mix( 1.0, 0.12 + 2.4 * pow( 1.0 - saturate( abs( dot( normalize( normal ), normalize( vViewPosition ) ) ) ), 2.2 ), uFlash );")
      .replace("#include <lights_physical_pars_fragment>", pars)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        // How much edge light this surface takes (the rim below and a field look's sheen, effects.ts), 0 to 1. A slick
        // hide (low roughness, from its map) already shines at the edge through its own specular, so the rim backs off
        // rather than stacking on it. And a pale hide has no dark to set a light edge against: a full rim on it glazed the
        // whole silhouette into glass (#4265).
        float beastLum = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
        float beastRim = ${coat ? "0.12" : "0.4"} * mix( 0.35, 1.0, smoothstep( 0.35, 0.8, roughnessFactor ) ) * ( 1.0 - 0.6 * smoothstep( 0.15, 0.6, beastLum ) );
        {
          vec3 wN = inverseTransformDirection( normal, viewMatrix );
          float sky = wN.y * 0.5 + 0.5;
          float grad = mix( 0.7, 1.1, smoothstep( 0.0, 0.9, vBeastY ) );
          reflectedLight.directDiffuse *= vec3( 1.04, 1.0, 0.94 ) * grad;
          reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * grad + diffuseColor.rgb * mix( vec3( 0.07, 0.07, 0.12 ), vec3( 0.14, 0.15, 0.2 ), sky );
          float rim = 1.0 - saturate( dot( normalize( normal ), normalize( vViewPosition ) ) ); rim = rim * rim * rim;
          reflectedLight.indirectSpecular += mix( vec3( 0.5, 0.55, 0.7 ), vec3( 1.0, 0.95, 0.85 ), sky ) * rim * ( 0.2 + 0.45 * sky ) * ( 1.0 - beastLum ) * beastRim * ( 1.0 - 0.5 * metalnessFactor );
        }
        ${fx?.frag ?? ""}
        ${card ? CARD_LIGHT : ""}`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>\n${WHOLE_NORMAL}\nnonPerturbedNormal = normal;`)
      .replace("#include <clearcoat_normal_fragment_begin>", `${WHOLE_NORMAL}\n#include <clearcoat_normal_fragment_begin>`);
    if (hd) sh.fragmentShader = hd.pars + sh.fragmentShader.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + hd.frag);
    if (card) sh.fragmentShader = CARD_FRAG_PARS + sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" + CARD_COLOR).replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\n" + CARD_FACE);
    if (coat) sh.fragmentShader = (coat.layer ? FUR_FRAG_PARS : ROOT_FRAG_PARS) + sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" + (coat.layer ? FUR_COLOR : ROOT_COLOR));
    if (fx) sh.fragmentShader = "varying vec3 vFxPos;\nuniform float uFxTime;\nuniform float uFxAmt;\n" + fx.helpers + sh.fragmentShader;
  };
  m.customProgramCacheKey = () => SHADE_KEY + (fx ? ":" + fx.key : "") + (hd ? ":" + hd.key : "") + (loose ? ":loose" : "") + (flex ? `:flex${flex.value.length}` : "") + (card ? ":card" : "") + (coat ? (coat.layer ? ":fur" : ":roots") : "");
}

/** How long the coat is at each vertex of a beast's part (fur.ts), worked out once a beast. */
const furs = new WeakMap<Beast, Map<number, Float32Array>>();
function furFor(beast: Beast, part: number, coat: Coat): Float32Array {
  let m = furs.get(beast); if (!m) furs.set(beast, m = new Map());
  let f = m.get(part);
  if (!f) {
    const parts = beast.model.parts;
    f = lengths(parts[part]!.geometry.getAttribute("position"), parts.filter((p) => BARE.test(nameOf(p))).map((p) => p.geometry.getAttribute("position")), beast.sheet.height, coat.bare);
    m.set(part, f);
  }
  return f;
}

const nameOf = (p: Model["parts"][number]) => (Array.isArray(p.material) ? p.material[0] : p.material)?.name ?? "";
const NOSTRIL = /^(dark|nostril)$/;

const CONTACT_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
/** Black, opaque in the middle and falling to nothing at the rim: the contact shadow's alpha. */
const CONTACT = (() => {
  const N = 64, data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.min(1, Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2)), i = (y * N + x) * 4;
    data[i + 3] = Math.round(255 * (1 - d * d) ** 2);
  }
  const t = new THREE.DataTexture(data, N, N);
  t.needsUpdate = true;
  return t;
})();

interface Foot { tip: number; home: THREE.Vector3; planted: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; t: number; swing: number;
  /** Where the leg hangs from at rest, and how long it is when straight: a goal further off than that can't be reached, so the leg would fold itself up trying. */
  hip: THREE.Vector3; reach: number;
  /** How far ahead of (`fore`) and behind (`aft`) its home the leg can hold its foot on the ground, the body at rest (model
   * units, #7222). Asked of the solver once, at load: the joint limits, and legs that all hang from one joint, stop most
   * legs well short of what their straight length says. */
  fore: number; aft: number;
  /** The ankle (the joint the foot's own bone turns on), and the rest foot from the toe back to it; -1 for a leg with no knee above it. */
  ankle: number; heel: THREE.Vector3;
  /** Its place in a footfall pattern: 0 left hind, 1 left front, 2 right hind, 3 right front; -1 or -2 for the two sets of a body with other than two or four feet. */
  place: number;
  /** Its home and room before `Legs` moves them. */
  plain: { x: number; z: number; fore: number; aft: number };
  /** On the clock, how far past home (m) this step lands: it goes on being aimed there as the body turns or slows. 0: it lands where it was sent. */
  ahead: number;
  /** The leg couldn't reach its spot last frame: it lifts now rather than drag its foot. */
  short: boolean;
  /** How far the foot is tipped onto its toe now (radians, below 0 heel up): rolling off the ground behind the body, or swinging. */
  roll: number;
  /** Which way the heel lies from the toe (-1 behind, 1 ahead: the mapinguari's feet point back), and how much foot (model
   * units) lies past the toe's joint: what the foot rolls over. */
  back: number; nose: number;
  /** The leg's joints, hip down, that turn for this foot alone: what `closeLegs` bends to put it exactly on its spot. */
  chain: number[];
  /** How the leg bends (leg.ts); null for one with no joint of its own. */
  fold: Fold | null;
  /** How far its knee is swung out to the side now, to clear the body (radians). */
  splay: number;
  /** How long it is from hip to ankle as built (STOUT). */
  long: number;
  /** Each joint's turn a frame ago: a leg swings fast, never from one frame to the next. */
  was: THREE.Quaternion[];
  /** How its foot was turned a frame ago, in the model's space, and whether a blow still has it easing level. */
  sole?: THREE.Quaternion; laying?: boolean;
  /** Standing on a hock: the leg above it, and how far its shank may lean from upright (radians). */
  hock: { upper: Fold; lean: number } | null;
  /** A leg with no joint of its own (the rig hangs its ankle straight off the body): from the top of the leg to its toe, at rest,
   *  and from the joint the rig hangs it on up to there. In the open world it swings from there in one piece, as an elephant's does (#8254); null for a leg that bends. */
  peg: THREE.Vector3 | null; top: THREE.Vector3;
  /** Where a peg leg's toe is to be this frame (model units): the solver isn't asked for it, or it would bend the back to help. */
  spot: THREE.Vector3 }

/** The hit's twist spring: stiffness (a swing of about 0.6 s), damping ratio, and the kick a full blow gives it (it peaks
 * near 0.55 of a turn unit about 0.12 s on, swings about 0.2 the other way by 0.45 s, and is under 0.05 by 0.9 s). */
const TURN = { k: 110, damp: 0.28, kick: 8 } as const;
/** A beast's own walk (#7198). `bob`: how high the hips rise over the standing leg mid-step (of the height); `roll`: how
 * far the body rolls onto it (radians); `sink`: how far the hips may drop to keep the planted feet down; `stride`: the
 * step's length, times the plain one; `hunch`: how far the body pitches forward at a walk (radians); `crouch`: how far the hips drop at a walk, knees bent (of the height); `shoulder`: how
 * far the upper body turns with the arm that swings forward (radians); `arms`: how far each arm swings fore and aft
 * with the far leg's step (radians); `reach`: how far the arms reach forward and down at a walk, the knuckles to the
 * ground (radians); `hose`: 0 to 1, rubber-hose arms that hang slack, swing past where a bone would stop and curl
 * along their length as they trail. */
export interface Gait { bob: number; roll: number; sink: number; stride: number; hunch: number; crouch: number; shoulder: number; arms: number; reach: number; hose: number }
const GAIT: Gait = { bob: 0.03, roll: 0.05, sink: 0.06, stride: 1, hunch: 0, crouch: 0, shoulder: 0, arms: 0, reach: 0, hose: 0 };
/** An ape's walk, after a baboon's and a chimpanzee's (Muybridge's plate 747): low on bent knees, the body pitched forward over the
 * arms, the weight rolling side to side onto the standing leg with the shoulders rolling against it, the long arms
 * swung out and planted ahead, each with the far leg. */
const APE: Gait = { bob: 0.045, roll: 0.11, sink: 0.08, stride: 0.7, hunch: 0.14, crouch: 0.06, shoulder: 0.14, arms: 0.4, reach: 0.45, hose: 0 };
/** Footfall patterns (#7224): when in the stride's cycle (0 to 1) each foot lifts, by its place, left hind, left front,
 * right hind, right front (Muybridge's walking dog, trotting dog and galloping horse), and how much of the cycle a foot
 * is in the air. A walk lifts one foot at a time, a quarter apart, the hind before the front on each side; a trot lifts
 * the diagonal pairs together; a gallop lands the hinds, then the fronts, each pair a little apart. A biped's two feet
 * take the hinds' places; any other number of feet lift in two alternating sets. */
export const FOOTFALL = {
  walk: { at: [0, 0.25, 0.5, 0.75], air: 0.3 },
  trot: { at: [0, 0.5, 0.5, 0], air: 0.45 },
  gallop: { at: [0, 0.45, 0.1, 0.55], air: 0.55 },
  /** A hare's bound (#7291, Muybridge's rabbit): the fronts land one just after the other, then the hinds swing past
   * them together and push off as a pair. */
  bound: { at: [0.5, 0, 0.5, 0.12], air: 0.5 },
} as const;
export type Footfall = keyof typeof FOOTFALL;
/** Which pattern at a pace: a walk below `trot` heights a second, a trot below `gallop`, a gallop past it. */
const PACES = { trot: 1.1, gallop: 2.4 } as const;
/** Two feet keep one down: each is in the air at most this share of the cycle. */
const TWO_AIR = 0.42;
/** The share of a straight leg a planted foot may sit off its hip (the IK lifts a foot past 0.96). */
const LEG_FLAT = 0.9;
/** The same out in the open world, where the hips come down to meet a straight leg: `past` how straight it stands, up to
 * `most`. Legs that stand straight (the qilin's
 * fronts, the dover demon's) reached no ground by the figure above, and only tapped it (#8277). */
const LEG_OUT = { past: 0.05, most: 0.96 } as const;
/** A foot further than this (of the height) from the spot it was asked to stand on is past what its leg reaches (#7222). */
const HOLD_MISS = 0.02;
/** The share of the room a leg holds its foot down in (`Foot.fore` + `Foot.aft`) a stance may use. */
const HOLD_USE = 0.85;
/** The shortest a step may be, of the stride: short legs take quick steps rather than plant a foot past what they hold. */
const SPAN_MIN = 0.25;
/** The same for feet that go in two alternating sets (two feet, six): they can't give a short leg a longer swing, and
 * shorter steps than this had the ushi-oni's tripods scurrying a step every few frames. */
const SET_SPAN_MIN = 0.6;
/** The most of the cycle a leg short of room may spend in the air, its stance cut to what it holds. */
const AIR_MAX = 0.8;
/** Moving slower than this (m/s), the feet step only when the body has left them behind, not on the clock. */
const CLOCK_MIN = 0.25;
/** One front foot this far (of the height) ahead of the other turns the shoulders all the way after it. */
const AHEAD = 0.3;
/** How a beast stands between moves (#7224). `breath`: how deep it breathes, times its archetype's; `shift`: how far
 * (radians) its weight rocks slowly from side to side as it stands; `crouch`: how far its hips sit down at rest (of the
 * height). */
export interface Idle { breath: number; shift: number; crouch: number }
const IDLE: Idle = { breath: 1, shift: 0, crouch: 0 };
/** Squared up: how low the hips go (of the height) and how far the body turns side-on (radians). */
const STANCE = { low: 0.07, turn: 0.5 } as const;
/** Seconds one slow rock of the standing weight takes, there and back. */
const SHIFT_PERIOD = 4.5;
/** The four-legged kinds (#7224), each split as the references are, its walk and its stand. The footfall order is
 * `FOOTFALL`'s for all of them; these set how the body rides on it.
 * - canine (Muybridge's dog, plate 704): a light, springy walk, the head carried low, a little bounce each step.
 * - feline (the cat, plate 720; the lion, 722): low and smooth, a long reach, the shoulder blades rolling; it stands
 *   settled on its haunches and breathes slow.
 * - hoofed (the horse, 574; the deer, 676): stiff-legged and level, the head up, hardly any roll.
 * - heavy (the elephant, 733; the ox, 676; bear and hippo): long slow steps, two to four feet always down, a deep roll onto each leg, the hips sinking to
 *   meet the ground; it stands rocking its weight and breathes deep.
 * - sprawl (the alligator, a lizard): the legs out to the sides, the belly low, the spine swinging side to side with
 *   each step toward the front foot that reaches (Marey's lizard and gecko), the body hardly rising; it lies low at rest. */
export type Quad = "canine" | "feline" | "hoofed" | "heavy" | "sprawl";
/** How a beast throws a blow (#7291): wind-up, strike, follow-through. `coil`: how deep it sinks into the wind-up,
 * times its archetype's crouch; `rear`: how far its front rises through the wind-up (radians; below 0 it flattens);
 * `reach`: the lunge, times the plain one; `twist`: the spine's swing, times its archetype's; `follow`: how far the
 * strike carries past its pose, times the plain overshoot; `tail`: how far the tail swings across against the wind-up
 * and whips back through the strike past rest (of the height), on a loose spring of its own. */
export interface Strike { coil: number; rear: number; reach: number; twist: number; follow: number; tail: number }
const STRIKE: Strike = { coil: 1, rear: 0, reach: 1, twist: 1, follow: 1, tail: 0.05 };
/** How a beast takes a blow and a fall (#7291): recoil, stagger, landing, getting up. `flinch`: how far a blow pitches
 * it back, times the plain; `shove`: how far a big blow pushes it, times the plain; `sink`: how deep it sits into its
 * legs, stunned, times the plain; `land`: how deep a landing squashes it, times the plain; `rise`: seconds it takes,
 * once the stun is over, to get its legs back under it (the hips come up from low). */
export interface Hit { flinch: number; shove: number; sink: number; land: number; rise: number }
const HIT: Hit = { flinch: 1, shove: 1, sink: 1, land: 1, rise: 0.2 };
/** How far down (of the height) the hips start as a beast gets up from a stun. */
const RISE_DIP = 0.07;
export const QUADS: Record<Quad, { gait: Gait; idle: Idle; strike: Strike; hit: Hit }> = {
  // a dog snaps in fast and long, head low, and is knocked about and back up quickly
  canine: { gait: { ...GAIT, bob: 0.04, roll: 0.06, stride: 1.05, hunch: 0.04, shoulder: 0.04 }, idle: { breath: 1.2, shift: 0.01, crouch: 0 },
    strike: { coil: 1, rear: 0, reach: 1.25, twist: 0.8, follow: 1.2, tail: 0.06 }, hit: { flinch: 1.2, shove: 1.3, sink: 0.8, land: 0.8, rise: 0.18 } },
  // a cat gathers low on its haunches, its front lifting for the pounce, and lands soft and deep
  feline: { gait: { ...GAIT, bob: 0.015, roll: 0.09, sink: 0.07, stride: 1.15, hunch: 0.02, crouch: 0.05, shoulder: 0.06 }, idle: { breath: 0.8, shift: 0.008, crouch: 0.04 },
    strike: { coil: 1.8, rear: 0.12, reach: 1.4, twist: 0.7, follow: 1, tail: 0.1 }, hit: { flinch: 0.9, shove: 1, sink: 1.3, land: 1.4, rise: 0.14 } },
  // a horse goes up on its hind legs and strikes down, stiff; a blow flings its head up
  hoofed: { gait: { ...GAIT, bob: 0.025, roll: 0.025, sink: 0.04, stride: 1.1, hunch: -0.04, shoulder: 0.015 }, idle: { breath: 1, shift: 0.006, crouch: 0 },
    strike: { coil: 0.6, rear: 0.3, reach: 0.8, twist: 0.5, follow: 0.8, tail: 0.01 }, hit: { flinch: 1.3, shove: 1.1, sink: 0.6, land: 0.6, rise: 0.3 } },
  // a heavy beast sinks a long way into its coil and its mass carries on past the strike; a blow hardly moves it, and
  // it lands deep and gets up slow
  heavy: { gait: { ...GAIT, bob: 0.02, roll: 0.16, sink: 0.09, stride: 1.1, hunch: 0.04, crouch: 0.03, shoulder: 0.03 }, idle: { breath: 1.5, shift: 0.03, crouch: 0.02 },
    strike: { coil: 1.4, rear: 0, reach: 0.7, twist: 0.6, follow: 1.6, tail: 0.05 }, hit: { flinch: 0.5, shove: 0.5, sink: 0.7, land: 1.6, rise: 0.55 } },
  // a reptile stays flat and swings its whole spine into the bite, the tail whipping round the other way; struck, it
  // flattens onto its belly
  sprawl: { gait: { ...GAIT, bob: 0.008, roll: 0.05, sink: 0.08, stride: 0.8, crouch: 0.07, shoulder: 0.13 }, idle: { breath: 0.7, shift: 0, crouch: 0.06 },
    strike: { coil: 0.8, rear: -0.05, reach: 0.9, twist: 2, follow: 1.2, tail: 0.18 }, hit: { flinch: 0.7, shove: 0.8, sink: 1.4, land: 1.2, rise: 0.4 } },
};
/** Each four-footed beast's kind, by the animal its legend draws on. One left out walks the plain way (the trout on
 * legs) or bounds (the hopping hares, `HARES`). */
const FOURS: Record<string, Quad> = {
  "black-shuck": "canine", cadejo: "canine", gevaudan: "canine", lobizon: "canine", "beast-of-bray-road": "canine",
  "ozark-howler": "canine", kyubi: "canine", ahuizotl: "canine", teakettler: "canine",
  "wampus-cat": "feline", splintercat: "feline", "yule-cat": "feline", manticore: "feline", sphinx: "feline",
  chimera: "feline", nian: "feline", nue: "feline", raiju: "feline",
  kelpie: "hoofed", puca: "hoofed", qilin: "hoofed", camahueto: "hoofed", squonk: "hoofed",
  tarasque: "heavy", "mokele-mbembe": "heavy", "emela-ntouka": "heavy", bunyip: "heavy", "drop-bear": "heavy",
  hodag: "heavy", grootslang: "heavy", nessie: "heavy", champ: "heavy",
  zmey: "sprawl", "red-dragon": "sprawl", tatzelwurm: "sprawl", hydra: "sprawl", "ninki-nanka": "sprawl", afanc: "sprawl",
};
export function quadOf(id: string): Quad | null { return FOURS[id] ?? null; }
/** The two-legged kinds (#7352), each after a public-domain motion study, its walk, stand, blow and fall. The apes walk
 * their own way (`APE`); the winged ones are their own family.
 * - upright (Muybridge's man walking, plate 1, and a man striking a blow): tall over the hips, the shoulders turning
 *   against the hips and the arms swinging with the far leg; the weight rests on one leg at a time as it stands.
 * - hopper (the frog, a kangaroo's hop): squat on folded legs, both feet leaving and landing together, the arms held
 *   forward; it springs from a deep crouch and lands deep.
 * - birdleg (an ostrich's and a cassowary's stride; a goat on its hind legs): the body pitched forward over long legs
 *   that bend back at the hock, long steps, the head carried level; it rears up and kicks. */
export type Biped = "upright" | "hopper" | "birdleg";
export const BIPEDS: Record<Biped, { gait: Gait; idle: Idle; strike: Strike; hit: Hit }> = {
  // a man turns his shoulders into a punch and follows through; a blow knocks him back about as much as anyone
  upright: { gait: { ...GAIT, bob: 0.03, roll: 0.05, stride: 1.15, hunch: 0.01, shoulder: 0.08, arms: 0.35, reach: 0.04 }, idle: { breath: 1, shift: 0.008, crouch: 0 },
    strike: { coil: 1, rear: 0.04, reach: 1.1, twist: 1.4, follow: 1.1, tail: 0.03 }, hit: { flinch: 1.1, shove: 1, sink: 1, land: 1, rise: 0.25 } },
  // a frog gathers deep on its folded legs and springs the whole body at it; light, it is thrown far and lands deep
  hopper: { gait: { ...GAIT, bob: 0.12, roll: 0.02, sink: 0.08, stride: 1.2, hunch: 0.08, crouch: 0.1, reach: 0.4 }, idle: { breath: 1.4, shift: 0, crouch: 0.07 },
    strike: { coil: 2, rear: 0.14, reach: 1.5, twist: 0.4, follow: 0.9, tail: 0.05 }, hit: { flinch: 1, shove: 1.3, sink: 1.2, land: 1.5, rise: 0.15 } },
  // a long-legged biped rears back on its hocks and kicks forward, its tail swinging to balance it
  birdleg: { gait: { ...GAIT, bob: 0.02, roll: 0.03, stride: 1.25, hunch: 0.12, crouch: 0.04, shoulder: 0.02, arms: 0.15, reach: 0.25 }, idle: { breath: 1, shift: 0.005, crouch: 0.03 },
    strike: { coil: 0.8, rear: 0.22, reach: 1.2, twist: 0.6, follow: 1.15, tail: 0.08 }, hit: { flinch: 1.2, shove: 1.1, sink: 0.8, land: 0.9, rise: 0.22 } },
};
/** Each two-footed walker's kind, by the body its legend gives it. */
const TWOS: Record<string, Biped> = {
  curupira: "upright", dokkaebi: "upright", "dover-demon": "upright", "fresno-nightcrawler": "upright", hidebehind: "upright",
  leshy: "upright", mapinguari: "upright", minotaur: "upright", oni: "upright", tanuki: "upright", troll: "upright",
  yeti: "upright", gryla: "upright",
  chupacabra: "hopper", kappa: "hopper", "loveland-frogman": "hopper",
  "lizard-man": "birdleg", rougarou: "birdleg", tikbalang: "birdleg", krampus: "birdleg", kallikantzaros: "birdleg",
};
export function bipedOf(id: string): Biped | null { return TWOS[id] ?? null; }
/** The winged kinds (#7352), each after a public-domain motion study: how its wings beat in flight, and how it walks,
 * stands, strikes and falls on the ground. `Flap`: `beat`, the stroke's rate, times the plain one; `sweep`, how far the
 * tips travel up and down, times the plain; `fold`, how far the wings draw in on the upstroke (of their span); `heave`,
 * how far each downstroke lifts the body, times the plain.
 * - bat (the bat and the pterosaur; Muybridge shot no bat, so his pigeon, plate 755, is the nearest): quick, deep strokes,
 *   the membrane folded close on the way up; on the ground it crawls hunched on folded wings.
 * - bird (Muybridge's pigeon and cockatoo, plates 755 to 762): a long, strong downstroke, the wing half folded coming up;
 *   on the ground it strides pitched forward, the head carried level, and rears up to kick or peck.
 * - soarer (Muybridge's vulture, plates 765 to 768): slow, wide beats that hardly fold, a heavy heave each stroke; on the ground it
 *   lumbers, rolling onto each foot. */
export interface Flap { beat: number; sweep: number; fold: number; heave: number }
const FLAP: Flap = { beat: 1, sweep: 1, fold: 0.22, heave: 1 };
export type Winged = "bat" | "bird" | "soarer";
export const WINGED: Record<Winged, { flap: Flap; gait: Gait; idle: Idle; strike: Strike; hit: Hit }> = {
  // a bat drops on its prey off a short rise and is knocked about like any light body
  bat: { flap: { beat: 1.2, sweep: 1.1, fold: 0.45, heave: 0.9 },
    gait: { ...GAIT, bob: 0.025, roll: 0.08, stride: 0.75, hunch: 0.16, crouch: 0.06, shoulder: 0.05, arms: 0.1, reach: 0.2 }, idle: { breath: 1.3, shift: 0.006, crouch: 0.05 },
    strike: { coil: 1.3, rear: 0.2, reach: 1.2, twist: 0.8, follow: 1.1, tail: 0.06 }, hit: { flinch: 1.2, shove: 1.3, sink: 1, land: 1.2, rise: 0.2 } },
  // a bird rears back on its legs and kicks or pecks forward, the tail fanning to balance it
  bird: { flap: { beat: 1, sweep: 1, fold: 0.3, heave: 1 },
    gait: { ...GAIT, bob: 0.02, roll: 0.03, stride: 1.1, hunch: 0.1, crouch: 0.03, shoulder: 0.02 }, idle: { breath: 1.1, shift: 0.004, crouch: 0.02 },
    strike: { coil: 0.9, rear: 0.25, reach: 1.15, twist: 0.6, follow: 1.1, tail: 0.07 }, hit: { flinch: 1.2, shove: 1.1, sink: 0.8, land: 1, rise: 0.22 } },
  // a great bird gathers slow and comes down with its whole weight behind the blow; a blow hardly shifts it
  soarer: { flap: { beat: 0.55, sweep: 2.2, fold: 0.12, heave: 1.3 },
    gait: { ...GAIT, bob: 0.02, roll: 0.1, stride: 0.85, hunch: 0.08, crouch: 0.03, shoulder: 0.03 }, idle: { breath: 1.4, shift: 0.015, crouch: 0.02 },
    strike: { coil: 1.2, rear: 0.3, reach: 1, twist: 0.6, follow: 1.3, tail: 0.05 }, hit: { flinch: 0.7, shove: 0.6, sink: 0.8, land: 1.4, rise: 0.4 } },
};
/** Each winged beast's kind, by the wings its legend gives it. The wolpertinger bounds like a hare on the ground. */
const WINGS: Record<string, Winged> = {
  kongamato: "bat", ropen: "bat", sasabonsam: "bat", "jersey-devil": "bat", mothman: "bat",
  tengu: "bird", snallygaster: "bird", wolpertinger: "bird",
  roc: "soarer",
};
export function wingedOf(id: string): Winged | null { return WINGS[id] ?? null; }
export function flapOf(id: string): Flap { const w = wingedOf(id); return w ? WINGED[w].flap : FLAP; }
/** The legless kinds (#7352): with no feet to step, the body itself travels, on a clock run by the ground it covers.
 * `Crawl`: `length`, the ground one wave covers (of the height); `wave`, how far the head and tail swing side to side
 * against each other (of the height); `twist`, how far the body yaws with the wave (radians); `surge`, how far it
 * stretches long and bunches short (of its length); `lift`, how far the bunched part humps up (of the height).
 * - serpentine (an adder's lateral undulation, Marey's fig. 189: waves a fifth of its length wide): waves run back down the body, head and tail swinging across
 *   each other, never bunching.
 * - concertina (a snake in a narrow run): the body draws up into folds behind the head, then the head reaches out ahead
 *   while the folds hold; little sway.
 * - worm (an earthworm's push): rings of the body squeeze long and thin, then bunch short and fat, one after another;
 *   no sway at all. */
export interface Crawl { length: number; wave: number; twist: number; surge: number; lift: number }
export type Legless = "serpentine" | "concertina" | "worm";
export const LEGLESS: Record<Legless, { crawl: Crawl; gait: Gait; idle: Idle; strike: Strike; hit: Hit }> = {
  // a snake draws its head back into an S and shoots it out, long, then gathers again
  serpentine: { crawl: { length: 0.9, wave: 0.22, twist: 0.2, surge: 0, lift: 0 },
    gait: { ...GAIT, bob: 0, roll: 0.02, sink: 0, stride: 1, crouch: 0.02 }, idle: { breath: 0.8, shift: 0.01, crouch: 0.02 },
    strike: { coil: 1.6, rear: 0.18, reach: 1.5, twist: 1.4, follow: 1, tail: 0.12 }, hit: { flinch: 0.8, shove: 1, sink: 1.2, land: 1.2, rise: 0.3 } },
  // a heavy serpent bunches and throws its front forward with the folds behind it
  concertina: { crawl: { length: 0.6, wave: 0.04, twist: 0.04, surge: 0.1, lift: 0.025 },
    gait: { ...GAIT, bob: 0, roll: 0.02, sink: 0, stride: 1, crouch: 0.02 }, idle: { breath: 1, shift: 0.006, crouch: 0.02 },
    strike: { coil: 1.4, rear: 0.12, reach: 1.3, twist: 0.8, follow: 1.2, tail: 0.1 }, hit: { flinch: 0.7, shove: 0.8, sink: 1.2, land: 1.3, rise: 0.4 } },
  // a worm squeezes itself short and drives its whole length at the blow; struck, it bunches up
  worm: { crawl: { length: 0.5, wave: 0, twist: 0, surge: 0.14, lift: 0.03 },
    gait: { ...GAIT, bob: 0, roll: 0, sink: 0, stride: 1 }, idle: { breath: 1.4, shift: 0, crouch: 0 },
    strike: { coil: 1.8, rear: 0.05, reach: 1.2, twist: 0.3, follow: 1.1, tail: 0.04 }, hit: { flinch: 0.6, shove: 0.9, sink: 1.4, land: 1.5, rise: 0.35 } },
};
/** Each legless beast's kind. The Flatwoods monster glides in its skirt, swelling long and drawing in the way a worm pushes, with no sway. */
/** How the wave runs down each legless kind's own bones, on top of its `Crawl`: how far each bone turns side to side (`yaw`) and up and down (`hump`), radians, and how many waves fit in the body. */
const WAVE: Record<Legless, { yaw: number; hump: number; waves: number }> = {
  serpentine: { yaw: 0.55, hump: 0.04, waves: 1.3 }, concertina: { yaw: 0.36, hump: 0.16, waves: 1.6 }, worm: { yaw: 0.04, hump: 0.26, waves: 1.1 },
};
/** The hoop snake takes its tail in its mouth and rolls after you. */
const HOOPS = new Set(["hoop-snake"]);
const NOLEGS: Record<string, Legless> = {
  "hoop-snake": "serpentine", imugi: "serpentine", boitata: "serpentine",
  "lambton-worm": "concertina",
  "olgoi-khorkhoi": "worm", "flatwoods-monster": "worm",
};
export function leglessOf(id: string): Legless | null { return NOLEGS[id] ?? null; }
export function crawlOf(id: string): Crawl | null { const l = leglessOf(id); return l ? LEGLESS[l].crawl : null; }
/** The six-legged kind (#7352), after an insect's walk: three feet down at a time (the front and hind on one side, the
 * middle on the other; a spider's legs go in the same alternating sets), the body carried level and low, hardly bobbing; it rears up on its hind feet to strike. */
const SIX = { gait: { ...GAIT, bob: 0.01, roll: 0.02, sink: 0.04, stride: 0.9, hunch: 0.02, crouch: 0.04 }, idle: { breath: 0.9, shift: 0, crouch: 0.03 },
  strike: { coil: 1.2, rear: 0.22, reach: 1.1, twist: 0.7, follow: 1.1, tail: 0.04 }, hit: { flinch: 0.8, shove: 0.8, sink: 1.1, land: 1.1, rise: 0.3 } };
const SIXES = new Set(["ushi-oni"]);
function kindOf(id: string) {
  const q = quadOf(id), b = bipedOf(id), w = wingedOf(id), l = leglessOf(id);
  return q ? QUADS[q] : b ? BIPEDS[b] : w ? WINGED[w] : l ? LEGLESS[l] : SIXES.has(id) ? SIX : null;
}
/** Who walks their own way; the rest walk the plain way. The agropelter's arms are rubber hoses on purpose (the owner, #7198). */
/** A hare's bound (#7291, Muybridge's rabbit): each step a hop, the back arched over the hinds, the body hardly rolling. */
const HARE: Gait = { ...GAIT, bob: 0.08, roll: 0.02, sink: 0.05, stride: 1.2, hunch: 0.06, crouch: 0.04 };
/** The hopping hares: they bound at every pace past a step. */
const HARES = new Set(["jackalope", "wolpertinger"]);
export function bounds(id: string): boolean { return HARES.has(id) || bipedOf(id) === "hopper"; }
const GAITS: Record<string, Gait> = { sasquatch: APE, agropelter: { ...APE, hose: 1 }, jackalope: HARE, wolpertinger: HARE };
export function gaitOf(id: string): Gait { return GAITS[id] ?? kindOf(id)?.gait ?? GAIT; }
export function idleOf(id: string): Idle { return kindOf(id)?.idle ?? IDLE; }
export function strikeOf(id: string): Strike { return kindOf(id)?.strike ?? STRIKE; }
export function hitOf(id: string): Hit { return kindOf(id)?.hit ?? HIT; }
/** How a four-footed beast's front and hind legs share a pace going ahead: the hinds drive from behind, narrow, and roll off
 * their toes; the fronts stand broad, carry the weight and swing out and round. Lengths are of the height, angles radians.
 * `square`: how much of the fight's side-on stance it keeps. `roll`, `bend`: the gait's `roll` and `shoulder` at this pace.
 * `shift`: how far the hips move over the standing side. `tip`, `turn`, `nod`: how far the bones the legs hang from may roll,
 * turn and pitch to help a foot reach (free, they tipped the shoulders up with every step). `back`: how far behind their
 * plain place the hinds step. `narrow`, `wide`: the hinds' and fronts' breadth, times the plain one. `out`: how far a front
 * foot swings out. `liftF`, `liftH`, `toeF`, `toeH`: a front and a hind foot's height and its roll onto the toe, times the
 * plain ones. `slow`: how much longer a foot takes through its swing. `lean`: the run's lean forward, times the plain one
 * (below 0 it leans away). */
export interface Legs { square: number; roll: number; bend: number; shift: number; tip: number; turn: number; nod: number; back: number; narrow: number; wide: number; out: number; liftF: number; liftH: number; toeF: number; toeH: number; slow: number; lean: number }
const PLAIN: Legs = { square: 1, roll: 0, bend: 0, shift: 0, tip: 0.9, turn: 0.9, nod: 0.9, back: 0, narrow: 1, wide: 1, out: 0, liftF: 1, liftH: 1, toeF: 1, toeH: 1, slow: 1, lean: 1 };
const LEG_KEYS = Object.keys(PLAIN) as (keyof Legs)[];
/** Its legs at each pace going ahead, and whatever the pace, going backward (`back`) and sideways (`side`). A beast with
 * `back` legs backs up on diagonal pairs however fast it goes: no animal gallops backward. */
export type Paces = Partial<Record<Footfall | "back" | "side", Legs>>;
/** The hodag's legs once it is past a walk: a longer push behind, the fronts still broad. */
const HODAG_RUN: Legs = { square: 0, roll: 0.04, bend: 0.1, shift: 0.02, tip: 0.05, turn: 0.4, nod: 0.3, back: 0.1, narrow: 0.75, wide: 1.05, out: 0.04, liftF: 0.45, liftH: 0.4, toeF: 0.5, toeH: 1, slow: 1.15, lean: 1 };
/** Who walks on legs of two kinds, at which paces. The hodag's walk is timed after a bear's: a foot down about 0.65 of the time. */
const LEGS: Record<string, Paces> = {
  hodag: {
    walk: { square: 0, roll: 0.05, bend: 0.12, shift: 0.05, tip: 0.05, turn: 0.4, nod: 0.12, back: 0.12, narrow: 0.75, wide: 1.05, out: 0.06, liftF: 0.45, liftH: 0.3, toeF: 0.4, toeH: 0.7, slow: 1.35, lean: 1 },
    trot: HODAG_RUN, gallop: HODAG_RUN,
    // giving ground: short low steps, the hinds reaching back, its face and weight on the foe
    back: { square: 0, roll: 0.03, bend: 0.08, shift: 0.03, tip: 0.05, turn: 0.4, nod: 0.2, back: 0.04, narrow: 0.85, wide: 1.05, out: 0.03, liftF: 0.4, liftH: 0.4, toeF: 0.4, toeH: 0.4, slow: 1.1, lean: -0.4 },
    // going round a foe: less side-on than the plain stance, so no leg has to cross under it
    side: { square: 0.3, roll: 0.03, bend: 0.05, shift: 0.03, tip: 0.05, turn: 0.4, nod: 0.2, back: 0.04, narrow: 0.95, wide: 1.05, out: 0, liftF: 0.4, liftH: 0.4, toeF: 0.4, toeH: 0.4, slow: 1.15, lean: 0 },
  },
};
/** A pace's legs, and how the same kind runs, backs off and circles: the shorter, lower steps of giving ground and going round. */
const pacesOf = (walk: Legs, run: Partial<Legs>): Paces => ({
  walk, trot: { ...walk, ...run }, gallop: { ...walk, ...run },
  back: { ...walk, roll: walk.roll * 0.6, bend: walk.bend * 0.6, shift: walk.shift * 0.6, back: walk.back * 0.4, narrow: Math.min(1, walk.narrow + 0.1), out: walk.out / 2, liftF: walk.liftF * 0.9, liftH: walk.liftF * 0.9, toeH: walk.toeF, slow: 0.85, lean: -0.4 },
  side: { ...walk, square: Math.max(0.3, walk.square), roll: walk.roll * 0.6, bend: walk.bend * 0.4, shift: walk.shift * 0.6, back: walk.back * 0.4, narrow: 0.95, out: 0, liftF: walk.liftF * 0.9, liftH: walk.liftF * 0.9, toeH: walk.toeF, slow: 1.15, lean: 0 },
});
/** Each four-footed kind's legs, on the hodag's plan (the shoulders held still, the hinds pushing, the fronts carrying), by the
 * animal it is built on: a dog's light, straight step; a cat's paws set down almost in one line, the shoulders rolling; a
 * horse's stiff back and high knees; a bear's broad, heavy sway; a lizard's legs flung out round, the spine doing the work. */
const QUAD_LEGS: Record<Quad, Paces> = {
  canine: pacesOf({ square: 0, roll: 0.025, bend: 0.06, shift: 0.02, tip: 0.05, turn: 0.35, nod: 0.12, back: 0.07, narrow: 0.8, wide: 0.92, out: 0.02, liftF: 0.65, liftH: 0.5, toeF: 0.6, toeH: 0.9, slow: 1.2, lean: 1 }, { nod: 0.3, back: 0.08, toeH: 1, slow: 1.1 }),
  feline: pacesOf({ square: 0, roll: 0.04, bend: 0.1, shift: 0.03, tip: 0.06, turn: 0.4, nod: 0.12, back: 0.09, narrow: 0.62, wide: 0.75, out: 0.03, liftF: 0.5, liftH: 0.4, toeF: 0.55, toeH: 0.8, slow: 1.2, lean: 1 }, { roll: 0.03, nod: 0.2, slow: 1.1 }),
  hoofed: pacesOf({ square: 0, roll: 0.015, bend: 0.02, shift: 0.015, tip: 0.03, turn: 0.2, nod: 0.1, back: 0.05, narrow: 0.88, wide: 0.92, out: 0, liftF: 0.85, liftH: 0.6, toeF: 0.8, toeH: 1, slow: 1.15, lean: 1 }, { nod: 0.2, liftF: 1, slow: 1.05 }),
  heavy: LEGS.hodag!,
  sprawl: pacesOf({ square: 0, roll: 0.03, bend: 0.18, shift: 0.04, tip: 0.05, turn: 0.45, nod: 0.08, back: 0.04, narrow: 1.05, wide: 1.1, out: 0.09, liftF: 0.4, liftH: 0.35, toeF: 0.4, toeH: 0.6, slow: 1.15, lean: 0.6 }, { nod: 0.15, bend: 0.14, slow: 1.05 }),
};
/** A two-footed beast keeps its kind's own sway; its hips are held as a four-footed one's shoulders are, its feet come in under it. */
const twoLegs = (own: Legs): Paces => pacesOf({ ...own, shift: 0.03, tip: 0.08, turn: 0.4, nod: 0.12, narrow: 0.85, liftH: 0.7, slow: 1.15 }, { nod: 0.2, shift: 0.015, liftH: 0.9, slow: 1.05 });
/** How a beast's legs go at each pace: its own way (LEGS), or its kind's. Null for one of no kind, or that bounds, crawls, goes on six, or has a whole walk of its own (GAITS: the apes). */
function legsOf(id: string, feet: number, plain: Legs): Paces | null {
  if (LEGS[id]) return LEGS[id];
  if (!KNEES.on || bounds(id) || GAITS[id]) return null;
  const quad = quadOf(id);
  return feet === 4 ? quad ? QUAD_LEGS[quad] : null : feet === 2 ? twoLegs(plain) : null;
}
/** How far (radians) hips or shoulders roll about the spine, at the most. The solver rolled a hydra's hips right over (51 degrees)
 * to reach its feet; the legs reach for themselves (leg.ts). */
const ROLLS = 0.3;
const about = new THREE.Quaternion();
function untwist(q: THREE.Quaternion) {
  const roll = 2 * Math.atan2(q.x * Math.sign(q.w || 1), Math.abs(q.w)), kept = ROLLS * Math.tanh(roll / ROLLS);
  q.multiply(about.set(Math.sin((kept - roll) / 2), 0, 0, Math.cos((kept - roll) / 2)));
}
/** Turns a joint less the nearer it comes to `most` (radians), which it never passes: a hard stop there jerked the whole back. */
function stiffen(q: THREE.Quaternion, most: number) {
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const s = Math.hypot(q.x, q.y, q.z), to = most * Math.tanh((2 * Math.atan2(s, q.w)) / most), k = s < 1e-6 ? 0 : Math.sin(to / 2) / s;
  if (k) q.set(q.x * k, q.y * k, q.z * k, Math.cos(to / 2));
}
/** The furthest (radians) a four-legged body bows forward over its front legs. */
const BOWS = 0.3;
/** The most a leg joint turns in a frame, radians: in the air, and with its foot down. */
const QUICK = { up: 0.55, down: 0.8 } as const;
/** The same for short legs under a deep belly (STOUT): kept nearly straight, they jerk at a small move of the foot. */
const STOUT_QUICK = { up: 0.4, down: 0.5 } as const;
/** Short legs under a deep belly, that folded up into it. `hold`: the shortest a leg folds with its foot down, of its
 * built length, the body riding up over it; `back`: how far (radians) the back may bend to help a foot reach, which
 * swung the thighs in under it. */
interface Stout { hold: number; back: number }
const STOUT: Record<string, Stout> = {
  squonk: { hold: 0.95, back: 0.25 },
  nue: { hold: 0.95, back: 0.25 },
  wolpertinger: { hold: 0.92, back: 0.15 },
  teakettler: { hold: 0.92, back: 0.15 },
};
/** The most a foot turns in a frame while a blow has it (radians). */
const SOLE = 0.4;
/** The most waves a second a legless body crawls with, however fast it goes: past that it buzzes. */
const CRAWL_MOST = 3;
/** The most of its cycle a walking foot is off the ground, however short the leg: past that it steps quicker. */
const WALK_AIR = 0.35;
/** But no quicker than this much of its usual step, or a short leg patters. */
const WALK_QUICK = 0.75;
/** A run on two feet: the most of its cycle each foot is off the ground, how much more flat out, and from how much of its top speed. */
const TWO_RUN = { air: 0.47, skim: 0.13, from: 0.65 } as const;
/** The four-legged kinds that strike with a paw. */
const PAWS: ReadonlySet<string> = new Set(["feline", "heavy"]);
/** The most a folded leg holds its hip up over where the pose has it, of its height. */
const HOLD_UP = 0.3;
/** How a beast dodges (hop.ts), by its kind of body. */
const hopOf = (id: string, feet: number): HopWay => HOPS[(bounds(id) ? "hare" : leglessOf(id) || !feet ? "legless" : quadOf(id) ?? (wingedOf(id) ? "winged" : feet === 2 ? "biped" : "plain")) satisfies HopKind];
/** How fast (per second) the legs take up a pace's ways and leave them. */
const LEGS_EASE = 6;
/** A rubber-hose arm: how much looser its spring is (times the archetype's), how much further than a bone it may swing,
 * and how much of its trail (the spring's lag, not the walk's reach) the bones below the shoulder take again, shared
 * out between them, so the arm curls behind the shoulder rather than swinging stiff. */
const HOSE = { soft: 0.45, swing: 0.9, curl: 1.2 } as const;
/** In full stride, how much of the way an ape's arm is drawn to where the walk aims it (the rest is its own pose and swing). */
const ARM_PULL = 0.75;
/** A rubber-hose throw (the owner, #7198): the wind-up loops the throwing arm up and back over the shoulder (`back`,
 * a direction in the body's frame, +x ahead, +y up), the strike whips it through to forward and down (`through`);
 * `swing` is how much further than a bone it may turn, `curl` how much more of that the bones below take again. */
const THROW = { back: [-0.55, 0.85, 0.2], through: [0.95, -0.2, 0.1], swing: Math.PI, curl: 0.25 } as const;
/** Giving ground off the other body: the most (in the body's own radii) and how fast it eases (per second). */
const GIVE = { most: 1.2, rate: 10 } as const;
const SWING = 0.14;      // seconds a step takes at a walk; a sprint's steps are quicker
const STEP = 0.22;       // how far (as a fraction of the model's height) a foot is left behind before it steps
const LIFT = 0.12;       // how high a stepping foot lifts, as a fraction of the model's height

/** A beast skinned to its skeleton and posed by IK each frame to follow a fighter. */
/** How a fighter leaves the ledge onto the ring, and how long (s) the puppet takes to get from the lip to its spot. */
export type LedgeOff = "climb" | "roll" | "swing";
export const LEDGE_OFF: Record<LedgeOff, number> = { climb: 0.24, roll: 0.36, swing: 0.18 };

/** Which way a fighter that was on the ledge last frame left it: onto the ring swinging, rolling or climbing, or null (let go). */
export function ledgeOff(f: Pick<Fighter, "state" | "onGround" | "invuln" | "b">): LedgeOff | null {
  if (f.state === "ledge" || !f.onGround) return null;
  return f.state === "attack" ? "swing" : f.invuln > f.b.dodge + HANG.climb ? "roll" : "climb";
}

/** The ground of the open world under a walker (#8226): its height anywhere, so each foot lands on its own, and how the body
 *  rides it (radians): nose up a slope, tipped across one, banked into a turn. */
export interface Footing { at: (x: number, z: number) => number; pitch: number; roll: number; bank: number }
/** The ring's floor, level at 0: a fight's bodies plant their feet on it as the open world's do on its ground (#8288). */
export const RING: Footing = { at: () => 0, pitch: 0, roll: 0, bank: 0 };
/** How much of a slope an upright body leaves to its legs, standing straight on it. */
const STANDS = 0.75;
/** A swinging foot keeps aiming at where it will be wanted for this share of its swing. */
const AIMS = 0.75;
/** Standing in the open world, a foot this share of a stride out of place takes one more step to stand square. */
const SQUARE = 0.4;
/** A pace holds on this share past where it changes, so a body moving right at the change doesn't flicker between two. */
const PACE_HOLD = 0.08;
/** How fast (per second, twice over) the joints follow the solver in the open world: enough to still its shiver, not to
 *  dull a stride, or a wing's faster beat. */
const FOLLOW = { walk: 40, fly: 90 } as const;
/** An ankle this far (of the height) off the ground is a hock: its beast stands on its toes. */
const HOCK = 0.07;
/** How far a shank above the toes may lean from upright (radians): this much past how it is built, between the least and the most. */
const SHANK = { more: 0.45, least: 0.85, most: 1.2 } as const;
/** A knee with the body against it swings out: how far at most (radians), how much of the leg's length its knee stands off the line from hip to foot, and how fast (per second). */
const SPLAY = { most: 0.7, arm: 0.25, rate: 18 } as const;
/** How far a foot off the ground hangs toe down from its ankle (radians). */
const DANGLE = 0.45;
/** How far (of the height) a leg's last bone may stretch to keep its foot down. */
const GIVES = 0.08;
/** A leg that swings in one piece (`Foot.peg`): how far to each side of upright (radians), as an elephant's in Muybridge's
 *  plate 733; how much of that its foot tips with it; and how far (of the height) its ankle may leave where the rig hangs it. */
const PEG = { swing: 0.42, foot: 0.3, gives: 0.3 } as const;
/** The quickest stride (seconds) of a beast a metre tall, by the square root of its height, and the shortest and longest that
 *  gives: a hare strides about four times a second flat out, a horse a little over two. Going faster than its legs hold the
 *  ground for, it flies further between steps, up to `air` of the stride, rather than scurrying a step every few frames. */
const STRIDE_TIME = { tall: 0.34, least: 0.25, most: 0.6, air: 0.9 } as const;
/** How fast (per second) the hips follow the feet's bob and sway in the open world. */
const RIDE = 22;
/** Through its swing a foot tips toe-down (radians), the heel leaving first and the sole coming level to land. */
const TOE_DOWN = 0.4;
/** The furthest a foot rolls up onto its toe as it leaves the ground (radians). */
const ROLL_OFF = 1.1;
/** How high a swinging foot is, 0 to 1, by how far through its swing: up quickly, then a long reach down to the ground, still at both ends. */
const arc = (t: number) => Math.sin(Math.PI * t ** 0.75) ** 2;
const ACROSS = new THREE.Vector3(0, 0, 1);
const smooth = (t: number) => t * t * (3 - 2 * t);

export class Puppet {
  readonly group = new THREE.Group();
  readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly top = { value: 1 };
  /** Called when a foot comes down after a step: where, and how fast the body was going. */
  onStep: ((at: THREE.Vector3, speed: number) => void) | null = null;
  /** Each material's own glow from the model (eyes, flames), put back when a flash ends. */
  private readonly glow: { color: THREE.Color; intensity: number }[] = [];
  private readonly bones: THREE.Bone[] = [];
  private readonly ik: IkRig;
  private readonly feet: Foot[];
  private readonly wings: { tip: number; rest: THREE.Vector3 }[];
  /** Each wing's bones from the shoulder out (not the tip, not a bone both wings share), how far out each sits
   * (0 to 1), its side (+1 or -1 in z), the stroke's speed last frame and the tip's goal height a frame ago. */
  private readonly wingBones: { tip: number; joints: number[]; out: number[]; side: number; v: number; y: number | null; long: number }[];
  private wingsHeld = false;
  private anklesHeld = false;
  /** What keeps its legs out of its body and the body off the floor (solid.ts), and how far (model units) the floor holds it up now. */
  private readonly clear: Clear;
  private readonly stout: Stout | null;
  private held = 0;
  private readonly headParts = new Set<number>();
  private readonly arms: ArmSwing;
  /** A cat or a bear jabs with a front paw, the other one each time. */
  private readonly paws = new ArmSwing([{ side: -1, long: 1 }, { side: 1, long: 1 }]);
  private readonly swipes: boolean;
  private pawing: Foot | null = null;
  /** The flesh on its limbs (muscle.ts). */
  readonly muscles: Muscles;
  private readonly gq = new THREE.Quaternion();
  private readonly fq = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()] as const;
  private readonly fv = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  /** The head's tips, each with its rest and which way a shake swings it (`side`, +1 or -1). */
  private readonly head: { tip: number; rest: THREE.Vector3; side: number }[];
  private readonly tail: { tip: number; rest: THREE.Vector3; lag: THREE.Vector3 } | null;
  private tailSet = false;
  /** A solid tail's bones from its root out: each one, the one it carries, and how thick the skin under that one is. */
  /** What hangs off it and is solid, each from its root out: its tail, its arms and what they hold. */
  private hangs: { j: number; to: number; thick: number; way: THREE.Quaternion; was: THREE.Quaternion | null; laid: boolean }[][] = [];
  /** The hips' and shoulders' bones on four legs or more, past the root. */
  private readonly girdle = new Set<number>();
  private readonly stiffened = new Map<number, THREE.Quaternion>();
  /** The legs with no knee to fold: the floor holds the body up by them. */
  private readonly stiffParts = new Set<number>();
  /** The limbs that hang (an upright beast's arms, a fin, a second tail): the top bone of each, the tip it swings. */
  private readonly limbs: { top: number; tip: number }[];
  /** How each limb was swung last frame: an axis in the model's space, as long as its angle. */
  private readonly swung: THREE.Vector3[];
  /** Per hanging limb: +1 or -1 for an arm (its side), 0 for a limb that isn't one. Flying, the arms sweep back. */
  private readonly armSide: number[];
  /** How far the arms are swept back for flight, 0 to 1, eased in and out (#5185 round 11). */
  private tuck = 0;
  /** How far (m) the whole body has given ground off the other to keep its front out of it (#5185 round 13), eased. */
  private give = 0;
  /** How far the hips are let down so the planted legs reach the ground (#5185 round 12), eased. */
  private sink = 0;
  private sunk = 0;
  private readonly trail = new THREE.Vector3();
  private readonly look = new THREE.Vector3();
  private readonly sec: Secondary;
  /** The loose cards and spikes' springs, one a bone (loose.ts); null when no part is loose or the skin is merged. */
  private readonly loose: LooseLag | null = null;
  private looseClock = 0;
  private readonly soft = { x: 0, y: 0, z: 0 };
  private readonly lids: { m: THREE.MeshStandardMaterial; open: THREE.Color; shut: THREE.Color }[] = [];
  private readonly pupilMeshes: THREE.Object3D[] = [];
  /** The starters' drawn eyes (eyes.ts): their lids and where they look. */
  private eyes: EyeUniforms | null = null;
  private readonly face: Face = { sockets: [], holes: [] };
  private readonly rest: THREE.Vector3;
  private readonly scale: number;
  /** The body's lean, pitched, rolled and twisted about the hips: the frame the skin hangs in. */
  private readonly pivot = new THREE.Group();
  private readonly inner = new THREE.Group();
  private readonly inv = new THREE.Matrix4();
  private readonly m = new THREE.Matrix4();
  private readonly pm = new THREE.Matrix4();
  private readonly tmp = new THREE.Vector3();
  private readonly tmp2 = new THREE.Vector3();
  private readonly q = new THREE.Quaternion();
  private readonly qw = new THREE.Quaternion();
  private readonly style: (typeof STYLE)[Archetype];
  private readonly archetype: Archetype;
  /** This beast's walk, and last frame's: how far into a walk (0 to 1) and the weight's side (-1 to 1, from the feet). */
  private readonly gait: Gait;
  /** How it stands between moves, and the clock its weight rocks on. */
  private readonly idle: Idle;
  private idleT = 0;
  /** How it throws a blow and takes one, and whether it bounds. */
  private readonly strike: Strike;
  private readonly hit: Hit;
  private readonly bound: boolean;
  /** How its wings beat in flight; how a legless body crawls (null on legs), the crawl's clock (0 to 1, run by the ground
   * covered) and how far the body is stretched long by it this frame. */
  private readonly flap: Flap;
  private readonly crawl: Crawl | null;
  private crawlT = 0;
  /** A legless body's bones from the head down to the tail, each with its place along it (0 to 1). */
  private readonly spine: { j: number; at: number }[] = [];
  private readonly wave: { yaw: number; hump: number; waves: number } | null;
  /** A hoop's roll so far (radians), how much it is rolling now (0 to 1), and its middle's height over the hips (model units). */
  private readonly hoop: { turned: number; on: number; mid: number } | null;
  /** How far (radians) a flier noses down from the way it stands to lie along the wind. */
  private readonly prone: number;
  private stretch = 0;
  /** The tail's follow-through: a loose spring chasing the strike (less the wind-up), so it lags, overshoots, swings back. */
  private tailS = 0;
  private tailV = 0;
  /** Getting up: seconds left until the legs are back under it after a stun, and whether it was stunned last frame. */
  private riseT = 0;
  /** Seconds since a launcher took it off the ground (0 on it), and how far up what it leaps for was. */
  private airT = 0;
  private over = 0;
  private wasStun = false;
  private planted = 0;   // 0 to 1: planted behind a swing's armour (sim poise)
  /** Its own attacks (`Blow`), in place of the plain ones; and the pose of one the body is in now. */
  blows: Blows;
  private readonly stand: Stand = { ...AT_EASE };
  private stepped = false;   // whether its front feet have left for its own blow under way
  private readonly met = new THREE.Vector3();   // how far its own blow slid it to meet the foe
  private bared = 0;     // 0 to 1: reared back over something it will throw, chest open to a jab
  private spent = 0;     // 0 to 1: sagging through a big swing's recovery, nothing left to answer with
  private walk = 0;
  private sway = 0;
  /** A hose-armed beast's throw: how far into the wind-up (0 to 1) and the strike, and which hanging limb throws. */
  private throwWind = 0;
  private throwK = 0;
  private readonly thrower: number;
  /** Where the feet are in their cycle (0 to 1), run by the ground covered. */
  private cycle = 0;
  /** Feet whose turn on the clock came while they couldn't lift yet. */
  private readonly waiting = new Set<Foot>();
  /** Each hanging limb's bones between its top and its tip, top down: what a rubber-hose arm curls. */
  private readonly hose: number[][];
  /** How upright the body stands, 0 (hips half its height up, a four-legged beast) to 1 (hips high, a biped). */
  private readonly upright: number;
  private landed = false;
  /** On the ledge last frame, and where it hung: the way off it (climb, roll or swing-up) starts from there. */
  private hung = false;
  private readonly hang = new THREE.Vector3();
  private off: { kind: LedgeOff; t: number } | null = null;
  private vy = 0;        // last frame's fall speed, so a landing knows how hard it was
  private squash = 0;    // the dip after a landing, easing back up
  private jolt = 0;      // a hit's squash-and-stretch: 1 on the blow, ringing back to rest
  private joltV = 0;
  /** A blow's squash along the body (front to back), slower and bigger than the jolt: -1 flattened, rebounding past 0. */
  private blow = 0;
  private blowV = 0;
  /** The whiplash: the head and chest thrown back off a blow, fast (it peaks on the next frame or two), before the slower curl folds the body over it. */
  private snap = 0;
  private snapV = 0;
  /** The recoil (#4740 round 26): the whole body's answer to a blow, held long enough to read in a still. `recoilK` is
   * the blow's size, easing off over the stun; `recoil` chases it on a fast spring (it lands in two or three frames) and
   * throws the chest back, twists the body away on `recoilSide`, puts the weight on the far legs and whips the head. */
  private recoil = 0;
  private recoilV = 0;
  private recoilK = 0;
  private recoilSide = 1;
  /** The recoil's twist (#5185 round 10): kicked on the blow, it swings the body away from it, rings back past square
   * and settles inside a second, rather than riding the recoil's slow hold and staying turned. */
  private turn = 0;
  private turnV = 0;
  private hits = 0;
  private prevStun = 0;
  private stagger = 0;   // a big hit's shove back: 1 on a heavy blow, easing off while the body rocks away from it
  /** The knockback: a blow throws the body back off the striker (metres along `kbDir`) and it skids back to where the sim has it. */
  private kb = 0;
  private kbV = 0;
  private readonly kbDir = new THREE.Vector3();
  /** A blow just landed on the ground: the next foot pass steps the far feet back to catch the shove. */
  private reel = false;
  private lean = 0;
  private leanV = 0;
  /** The strike's follow-through: a spring chasing the strike's extent that overshoots it as it snaps out. */
  private ks = 0;
  private ksV = 0;
  /** Last frame's strike was stopped at the contact line (so the jar comes once, on the frame it meets). */
  private blocked = false;
  /** How far the body's front (its furthest-forward tip) is ahead of the model's origin, at rest. */
  private readonly front: number;
  private readonly tmp3 = new THREE.Matrix4();
  private readonly tmp4 = new THREE.Vector3();
  /** Out in the open world: the ground's height under the body, where the contact shadow lies (the ring's floor is 0 and ends at its edge). */
  ground: number | null = null;
  /** The ground it stands on: the ring's flat floor, or the open world's when it walks there. Null only for the studio's look at the old legs, which the solver alone poses. */
  footing: Footing | null = RING;
  /** How far back under the body the front feet stand while a blow is held (`Blow.brace`), in heights. */
  private braced = 0;
  private bracing = 0;
  private readonly tilt = new THREE.Quaternion();
  private readonly tiltE = new THREE.Euler(0, 0, 0, "YZX");
  /** The last pace's footfall, and the clock the body's side to side swing runs on. */
  private paced: Footfall = "walk";
  /** This beast's own legs at each pace (LEGS), the plain ones, and how they go now, eased between the two. */
  legs: Paces | null; private readonly plain: Legs; private readonly leg: Legs;
  private snakeT = 0;
  private readonly ride: [number, number, number, number] = [0, 0, 0, 0];
  /** The joints' turns eased after the solver's, twice over (x, y, z, w a joint, then again), and whether they are set. */
  private readonly eased: [Float64Array, Float64Array];
  private easedSet = false;
  /** Struck, and not yet free with its feet on the ground again. */
  private knocked = false;
  private readonly m3 = new THREE.Matrix3();
  /** The last two poses (each bone's place and turn, then the body's turn and stretch), for a walker posed every few frames. */
  private readonly poses: [Float32Array, Float32Array] = [new Float32Array(0), new Float32Array(0)];
  /** The field tile on the floor under the body (src/tiles.ts), if one was asked for. */
  tile: Tile | null = null;
  /** Squaring up (#8261): 1 while the other is out of reach in a fight, 0 anywhere else. The body goes low and side-on. */
  square = 0;
  private squared = 0;
  /** Which shoulder leads, -1 to 1: the one on the side it steps round to. */
  private shoulder = 1;
  private shoulderTo = 1;
  private radius = 1;
  private readonly contact: THREE.Mesh;      // pitch, smoothed so a hit's recoil and a dash's lean don't snap

  /** `merged`: the whole skin as one mesh with one material, each part's colour baked into its vertices (pupils and all), for a
   * beast in a friend's line-up: about 2 draw calls in place of 7, at the cost of the eyes' blink and gloss and each part's own
   * finish (#3796). */
  constructor(readonly beast: Beast, b: Body, archetype: Archetype = "bruiser", fields: readonly Field[] = [], fxAmount = 1, opts: { merged?: boolean } = {}) {
    const { model, rig, sheet } = beast;
    // a beast with a real skin keeps its own colours: its fields' tint muddied them (orange patches on a green hodag), and the tile at its feet says them
    const look = realSkin(model.name, "hide") ? null : fieldLook(fields), amt = { value: fxAmount };
    this.top.value = sheet.height;
    this.style = STYLE[archetype];
    this.archetype = archetype;
    this.gait = gaitOf(model.name);
    this.blows = BLOWS[model.name] ?? (KNEES.on && HORNED.has(model.name) ? BLOWS.hodag! : {});
    this.plain = { ...PLAIN, roll: this.gait.roll, bend: this.gait.shoulder }; this.leg = { ...this.plain };
    this.stout = STOUT[model.name] ?? null;
    this.legs = legsOf(model.name, sheet.feet.length, this.plain);
    this.idle = idleOf(model.name);
    this.swipes = KNEES.on && PAWS.has(quadOf(model.name) ?? "");
    this.hopWay = hopOf(model.name, sheet.feet.length);
    this.strike = strikeOf(model.name);
    this.hit = hitOf(model.name);
    this.bound = bounds(model.name);
    this.flap = flapOf(model.name);
    this.crawl = crawlOf(model.name);
    const legless = leglessOf(model.name);
    this.wave = legless && KNEES.on && !HOOPS.has(model.name) ? WAVE[legless] : null;
    this.hoop = KNEES.on && HOOPS.has(model.name) ? { turned: 0, on: 0, mid: sheet.height / 2 - rig.joints[1]! } : null;
    // Fit the hurtbox: as tall as the body says, and no wider than the ring it fights in.
    this.radius = b.radius;
    this.scale = Math.min(b.height / sheet.height, (b.radius * 4) / sheet.extent);
    const J = rig.parents.length;
    for (let j = 0; j < J; j++) {
      const bone = new THREE.Bone();
      const p = rig.parents[j]!;
      if (p < 0) bone.position.set(rig.joints[0]!, rig.joints[1]!, rig.joints[2]!);
      else bone.position.set(rig.joints[j * 3]! - rig.joints[p * 3]!, rig.joints[j * 3 + 1]! - rig.joints[p * 3 + 1]!, rig.joints[j * 3 + 2]! - rig.joints[p * 3 + 2]!);
      this.bones.push(bone);
      if (p >= 0) this.bones[p]!.add(bone);
    }
    const inner = this.inner;
    inner.add(this.bones[0]!);
    inner.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(this.bones);
    const surface = surfaceOf(model.parts.flatMap((p) => (Array.isArray(p.material) ? p.material : [p.material]).map((m) => m.name)));
    const gains = opts.merged ? [] : looseParts(model.parts.map((p) => ({ name: (Array.isArray(p.material) ? p.material[0] : p.material)?.name ?? "", count: p.count })));
    const cards = opts.merged ? [] : cardParts(model.parts.map((p) => { const m = Array.isArray(p.material) ? p.material[0] : p.material; return { name: m?.name ?? "", count: p.count, mapped: m instanceof THREE.MeshStandardMaterial && !!m.map }; }));
    if (gains.some((x) => x > 0)) this.loose = new LooseLag(rig.parents.length, archetype);
    this.muscles = new Muscles(beast);
    if (opts.merged) inner.add(this.mergedSkin(model, rig, skeleton, look, amt, surface));
    else if (eyeLookFor(model.name)) this.drawEyes(rig, skeleton, look, amt, surface);
    if (!opts.merged) for (const [pi, part] of model.parts.entries()) {
      if (this.eyes && EYE_PART.test(nameOf(part))) continue;
      let g = part.geometry.clone();
      const reach = gains[pi] ? reachFor(beast, pi, gains) : null;
      if (reach) g.setAttribute("aLoose", new THREE.BufferAttribute(reach, 1));
      const card = !!cards[pi], push = bellies(beast).slice(part.start * 2, (part.start + part.count) * 2), fleshed = !card && push.some((x, i) => i % 2 === 1 && x > 1e-4 * sheet.height);
      if (fleshed) g.setAttribute("aMuscle", new THREE.BufferAttribute(push, 2));
      if (card) { const c = cardFor(beast, pi, cards); g.setAttribute("aTip", new THREE.BufferAttribute(c.tip, 1)); g.setAttribute("aRoot", new THREE.BufferAttribute(c.root, 3)); g.setAttribute("aRootN", new THREE.BufferAttribute(c.normal, 3)); }
      g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(rig.skinIndex.slice(part.start * 4, (part.start + part.count) * 4), 4));
      g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(rig.skinWeight.slice(part.start * 4, (part.start + part.count) * 4), 4));
      const mats = Array.isArray(part.material) ? part.material : [part.material];
      if (this.eyes) { // the rest of the face goes with the eyes: holes for nostrils, drops for tears, a round tongue
        if (NOSTRIL.test(nameOf(part))) takeNostrils(g, sheet.height);
        else if (nameOf(part) === "tear") g = drops(g, g.getAttribute("skinIndex").array, g.getAttribute("skinWeight").array);
        else if (SOFT.test(nameOf(part))) g = rounder(g);
      }
      const own = mats.map((m) => m.clone());
      const name = mats[0]?.name ?? "", coat = card || own.length > 1 ? null : coatFor(model.name, name, surface), coatU = coat && coatUniforms(coat, sheet.height);
      if (coat) g.setAttribute("aFur", new THREE.BufferAttribute(furFor(beast, pi, coat), 1));
      const isEye = own.length === 1 && own[0]!.name === "eye";
      for (const m of own) if (m instanceof THREE.MeshStandardMaterial) {
        // an eye is wet and glossy with a glow behind it, not a lamp; flames and markings keep the colour they were given
        if (isEye) { this.lids.push({ m, open: m.color.clone(), shut: m.color.clone().multiplyScalar(0.12) }); m.roughness = 0.08; m.metalness = 0; m.emissiveIntensity = Math.min(m.emissiveIntensity, 1.2); }
        else if (m.emissiveIntensity > 0 && m.emissive.getHex() !== 0) m.toneMapped = false;
        else stylize(m, this.top, m.name, look, amt, surface, reach && this.loose ? this.loose.uniforms : null, card, coatU && { u: coatU, layer: false }, realSkin(model.name, name), fleshed ? this.muscles.flex : null);
        if (this.eyes && /^(hide|skin|fur|nose)$/.test(name)) shadeFace(m, this.face, name === "nose" ? [1, 1, 1] : eyeLookFor(model.name)!.socket);
        this.materials.push(m); this.glow.push({ color: m.emissive.clone(), intensity: m.emissiveIntensity }); }
      const sm = new THREE.SkinnedMesh(g, own.length === 1 ? own[0]! : own);
      sm.bind(skeleton, new THREE.Matrix4());
      sm.frustumCulled = false;
      sm.castShadow = true;
      inner.add(sm);
      const skin = mats[0];
      if (coatU && skin instanceof THREE.MeshStandardMaterial) {
        const m = skin.clone();
        stylize(m, this.top, name, look, amt, surface, reach && this.loose ? this.loose.uniforms : null, false, { u: coatU, layer: true }, null, fleshed ? this.muscles.flex : null);
        if (this.eyes) shadeFace(m, this.face, eyeLookFor(model.name)!.socket);
        this.materials.push(m); this.glow.push({ color: m.emissive.clone(), intensity: m.emissiveIntensity });
        inner.add(coatMesh(sm, m, coatU, sheet.height, coat!));
      }
      const pupil = isEye ? pupils(g, g.getAttribute("skinIndex").array, g.getAttribute("skinWeight").array) : null;
      if (pupil) {
        const pm = new THREE.SkinnedMesh(pupil, new THREE.MeshStandardMaterial({ color: 0x0a0806, roughness: 0.05 }));
        pm.bind(skeleton, new THREE.Matrix4());
        pm.frustumCulled = false;
        inner.add(pm);
        this.pupilMeshes.push(pm);
      }
    }
    // Joints turn only so far: a spine bends like a spine and a knee like a knee, not the 144 degrees any joint
    // may take by default (that folded legs through bodies and snapped spines on a big move). Legs: the joints
    // below the hips; the rest of the body (spine, neck, tail) is stiffer near the root and looser out along it.
    const legJoints = new Set<number>();
    for (const ft of sheet.feet) for (let j = ft, y0 = rig.joints[1]!; j >= 0 && rig.joints[j * 3 + 1]! < y0 - 0.05; j = rig.parents[j]!) legJoints.add(j);
    const hinge = new Set(beast.knees);   // a knee bends one way: fore and aft
    this.ik = new IkRig(rig.joints, rig.parents, (j) => (hinge.has(j) ? { min: [0, 0, -1.6], max: [0, 0, 1.6] } : legJoints.has(j) ? 0.85 : 0.9));
    const isFoot = new Set(sheet.feet);
    for (const t of this.ik.tips) if (!isFoot.has(t)) this.ik.setPinned(t, false);
    this.rest = new THREE.Vector3(...this.ik.worldPosition(0));
    this.upright = uprightOf(rig, sheet);
    // the skin hangs in `inner` (the model's own space, scaled to the body), which leans inside `pivot` about the hips
    const s = this.scale;
    inner.scale.setScalar(s);
    inner.position.copy(this.rest).multiplyScalar(-s);
    this.pivot.position.copy(this.rest).multiplyScalar(s);
    this.pivot.rotation.order = "YZX";
    this.pivot.add(inner);
    this.group.add(this.pivot);
    // a soft dark pool right under the body: the light the ground doesn't get there, which the sun's shadow misses
    this.contact = new THREE.Mesh(CONTACT_GEO, new THREE.MeshBasicMaterial({ map: CONTACT, color: 0x000000, transparent: true, opacity: 0.7, depthWrite: false }));
    this.contact.scale.set(b.radius * 2.8, 1, b.radius * 2.8);
    this.contact.renderOrder = 1;
    this.group.add(this.contact);
    this.wings = sheet.wings.map((tip) => ({ tip, rest: new THREE.Vector3(...this.ik.worldPosition(tip)) }));
    // the bones a wing's membrane hangs from: up from the tip until a bone the other wing shares (the shoulders)
    const up = (t: number) => { const c: number[] = []; for (let j = rig.parents[t]!; j > 0; j = rig.parents[j]!) c.push(j); return c; };
    this.wingBones = sheet.wings.map((tip) => {
      const shared = new Set(sheet.wings.filter((o) => o !== tip).flatMap(up));
      const joints = up(tip).filter((j) => !shared.has(j)).reverse();
      const span = Math.abs(rig.joints[tip * 3 + 2]!) || 1;
      return { tip, joints, out: joints.map((j) => Math.min(1, Math.abs(rig.joints[j * 3 + 2]!) / span)), side: Math.sign(rig.joints[tip * 3 + 2]!) || 1, v: 0, y: null, long: [...joints, tip].slice(1).reduce((a, j) => a + Math.hypot(...[0, 1, 2].map((k) => rig.joints[j * 3 + k]! - rig.joints[rig.parents[j]! * 3 + k]!)), 0) };
    });
    // the head and tail get goals of their own: the head turns to look, the tail is dragged behind the turns
    const { head, tail } = headAndTail(rig, sheet, beast.model.name);
    // a shake swings each tip of a many-headed beast out to its own side of the group, so the heads part and
    // close; by order alone the two outer heads of three would swing together
    const rests = head.map((tip) => new THREE.Vector3(...this.ik.worldPosition(tip)));
    const mid = rests.reduce((a, v) => a + v.z, 0) / (rests.length || 1);
    this.head = head.map((tip, i) => ({ tip, rest: rests[i]!, side: rests[i]!.z < mid ? -1 : 1 }));
    const solid = solidFor(beast); for (const t of head) this.headParts.add(solid.part[t]!);
    this.front = Math.max(...sheet.tips.map((t) => this.ik.worldPosition(t)[0]));
    this.tail = tail === null ? null : { tip: tail, rest: new THREE.Vector3(...this.ik.worldPosition(tail)), lag: new THREE.Vector3() };
    const ends = [...new Set([...sheet.tips, ...(tail === null ? [] : [tail])])].filter((t) => ![...sheet.feet, ...sheet.wings, ...head].includes(t));
    this.hangs = ends.flatMap((t) => { const line = tailLineOf(beast, t, [...sheet.feet, ...sheet.wings, ...head, ...ends.filter((o) => o !== t)]).map((l) => ({ ...l, way: new THREE.Quaternion(), was: null, laid: false })); return line.length ? [line] : []; });
    this.limbs = hangingLimbs(rig, sheet, head); this.swung = this.limbs.map(() => new THREE.Vector3());
    if (this.wave) {
      const line = (t: number | undefined) => { const c: number[] = []; for (let j = t ?? 0; j > 0; j = rig.parents[j]!) c.push(j); return c; };
      // from the head down to the root, then out along the other end (the tail, or the furthest tip that isn't the head's)
      const fore = line(head[0]), other = tail ?? sheet.tips.filter((t) => !head.includes(t) && !line(t).some((j) => fore.includes(j)))[0], body = [...fore.slice(1), ...line(other).slice(1).reverse()];
      body.forEach((j, i) => this.spine.push({ j, at: (i + 1) / (body.length + 1) }));
    }
    const nose = head[0], rump = tail ?? 0, lie = nose === undefined ? 0 : Math.atan2(rig.joints[nose * 3 + 1]! - rig.joints[rump * 3 + 1]!, rig.joints[nose * 3]! - rig.joints[rump * 3]!);
    this.prone = KNEES.on && sheet.wings.length && this.upright < 0.5 ? Math.max(0, Math.min(0.75, lie - 0.12)) : 0;
    // an arm: a limb hung from the upper body (over a third of the height up; the rigs put the root joint at the chest on
    // some flyers), off the centreline (a second tail or a fin hangs from lower down or the middle)
    this.armSide = this.limbs.map((l) => rig.joints[l.top * 3 + 1]! > 0.35 * sheet.height && Math.abs(rig.joints[l.top * 3 + 2]!) > 0.02 * sheet.height ? Math.sign(rig.joints[l.top * 3 + 2]!) : 0);
    this.arms = new ArmSwing(this.limbs.map((l, i) => {
      const J = rig.joints, h = sheet.height, y = J[l.top * 3 + 1]! / h, long = Math.hypot(J[l.tip * 3]! - J[l.top * 3]!, J[l.tip * 3 + 1]! - J[l.top * 3 + 1]!, J[l.tip * 3 + 2]! - J[l.top * 3 + 2]!) / h;
      // it hangs from a shoulder and doesn't reach past the crown: a horn does
      return { side: this.armSide[i]!, long: y > 0.4 && y < 0.8 && J[l.tip * 3 + 1]! < 0.95 * h && !head.some((t) => t === rig.parents[l.top] || rig.parents[t] === rig.parents[l.top]) ? long : 0 };
    }));
    this.sec = new Secondary(archetype, head.length, rig.parents.length, this.limbs.length);
    this.hose = this.limbs.map((l) => { const c: number[] = []; for (let j = rig.parents[l.tip]!; j > l.top && j >= 0; j = rig.parents[j]!) c.unshift(j); return c; });
    // the throwing arm: the longest arm chain, the one that runs on into what it holds (the agropelter's branch)
    this.thrower = this.limbs.reduce((b, _, i) => (this.armSide[i] && (b < 0 || this.hose[i]!.length > this.hose[b]!.length) ? i : b), -1);
    for (const t of [...head, ...(tail === null ? [] : [tail])]) this.ik.setPinned(t, true);
    this.eased = [new Float64Array(J * 4), new Float64Array(J * 4)];
    // every joint that carries another foot, a wing, a head or the tail: the body's, not one leg's
    const others = (tip: number) => new Set([...sheet.feet, ...sheet.wings, ...head, ...(tail === null ? [] : [tail])].filter((o) => o !== tip).flatMap((o) => { const c: number[] = []; for (let j = o; j >= 0; j = rig.parents[j]!) c.push(j); return c; }));
    /** How far the skin of a foot reaches past its toe's joint. */
    const noseOf = (tip: number, ankle: number, ahead: number) => {
      let far = 0;
      for (const { geometry, start, count } of model.parts) {
        const at = geometry.getAttribute("position");
        for (let i = 0; i < count; i++) {
          const v = (start + i) * 4;
          let top = 0;
          for (let n = 1; n < 4; n++) if (rig.skinWeight[v + n]! > rig.skinWeight[v + top]!) top = n;
          const j = rig.skinIndex[v + top]!;
          if (j === tip || j === ankle) far = Math.max(far, (at.getX(i) - rig.joints[tip * 3]!) * ahead);
        }
      }
      return Math.min(far, 0.12 * sheet.height);
    };
    const midX = sheet.feet.reduce((a, f) => a + rig.joints[f * 3]!, 0) / (sheet.feet.length || 1);
    this.feet = sheet.feet.map((tip) => {
      const [x, , z] = this.ik.worldPosition(tip);
      const home = new THREE.Vector3(x, 0, z);
      let top = tip, reach = 0;
      for (let j = tip; j >= 0 && legJoints.has(j); j = rig.parents[j]!) {
        const q = rig.parents[j]!;
        reach += Math.hypot(rig.joints[j * 3]! - rig.joints[q * 3]!, rig.joints[j * 3 + 1]! - rig.joints[q * 3 + 1]!, rig.joints[j * 3 + 2]! - rig.joints[q * 3 + 2]!);
        top = q;
      }
      const hip = new THREE.Vector3(rig.joints[top * 3]!, rig.joints[top * 3 + 1]!, rig.joints[top * 3 + 2]!);
      // an ankle worth holding: a leg joint with a knee above it, on this foot alone
      const a = rig.parents[tip]!, knee = a >= 0 ? rig.parents[a]! : -1;
      const held = legJoints.has(a) && legJoints.has(knee) && sheet.feet.filter((o) => rig.parents[o] === a).length === 1 ? a : -1;
      // a hock well up off the ground (a cat's, a horse's, a bird's) isn't a heel: the shank below it bends with the leg, on its toes
      const ankle = held >= 0 && rig.joints[a * 3 + 1]! - rig.joints[tip * 3 + 1]! > HOCK * sheet.height ? -1 : held;
      const chain: number[] = [];
      for (let j = rig.parents[ankle < 0 ? tip : ankle]!; j > 0 && !others(tip).has(j); j = rig.parents[j]!) chain.unshift(j);
      const heel = ankle < 0 ? new THREE.Vector3() : new THREE.Vector3(rig.joints[a * 3]! - x, rig.joints[a * 3 + 1]! - rig.joints[tip * 3 + 1]!, rig.joints[a * 3 + 2]! - z);
      const on = rig.parents[ankle < 0 ? tip : ankle]!, joint = (j: number) => new THREE.Vector3().fromArray(rig.joints, j * 3);
      const peg = chain.length || on < 0 ? null : joint(tip).sub(hip).setX(0), socket = on < 0 ? hip.clone() : hip.clone().setX(x).sub(joint(on));
      // a leg that bends is as long as its own bones, from its own hip: what it hangs from belongs to the back
      const fold = chain.length ? foldOf(chain, ankle < 0 ? tip : ankle, joint, sheet.feet.length === 4 && x > midX) : null;
      if (fold) { hip.copy(joint(chain[0]!)); reach = fold.way.reduce((a, w) => a + w.length(), heel.length()); }
      const front = sheet.feet.length === 4 && x > midX, shank = fold && ankle < 0 && chain.length > 2 ? fold.way[fold.way.length - 1]! : null;
      const hock = shank && -shank.y > 0.6 * shank.length() ? { upper: foldOf(chain.slice(0, -1), chain[chain.length - 1]!, joint, front), lean: Math.min(SHANK.most, Math.max(SHANK.least, Math.acos(-shank.y / shank.length()) + SHANK.more)) } : null;
      return { tip, home, planted: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, was: [], swing: SWING, hip, reach, fore: 0, aft: 0, ankle, heel, place: 0, ahead: 0, short: false, roll: 0, back: heel.x > 0 ? 1 : -1, nose: ankle < 0 ? 0 : noseOf(tip, ankle, heel.x > 0 ? -1 : 1), chain, peg, top: socket, fold, splay: 0, long: fold ? joint(ankle < 0 ? tip : ankle).sub(hip).length() : 0, hock, spot: new THREE.Vector3(), plain: { x, z, fore: 0, aft: 0 } };
    });
    for (const ft of this.feet) if (!ft.fold) this.stiffParts.add(solid.part[ft.tip]!);
    if (this.feet.length > 3) for (const ft of this.feet) for (let j = rig.parents[ft.chain[0] ?? ft.tip]!; j > 0; j = rig.parents[j]!) this.girdle.add(j);
    this.clear = new Clear(solidFor(beast), rig.parents, rig.joints, this.feet.filter((ft) => ft.fold).map((ft) => [...ft.chain, ft.ankle < 0 ? ft.tip : ft.ankle]));
    // each foot's place in the footfall: the front pair is the two furthest forward (some rigs stand the front feet behind
    // the root), the side is which way off the middle it stands
    const midZ = this.feet.reduce((a, ft) => a + ft.home.z, 0) / (this.feet.length || 1);
    const byX = [...this.feet].sort((a, b) => b.home.x - a.home.x);
    for (const ft of this.feet) {
      const right = ft.home.z > midZ ? 2 : 0;
      if (this.feet.length === 4) ft.place = right + (byX.indexOf(ft) < 2 ? 1 : 0);
      else if (this.feet.length === 2) ft.place = right;
      else {
        // any other number: two alternating sets, by each foot's row along its own side, the rows alternating down the
        // side and the sides across each row (#7352), so six feet go as an insect's two tripods, front and hind on one
        // side with the middle on the other. Ranked over all the feet, both of a front pair could fall in one set.
        const row = byX.filter((o) => (o.home.z > midZ) === (ft.home.z > midZ)).indexOf(ft);
        ft.place = (row + (right ? 1 : 0)) % 2 ? -2 : -1;
      }
    }
    for (const ft of this.feet) { ft.fore = this.holds(ft, 1); ft.aft = this.holds(ft, -1); ft.plain = { x: ft.home.x, z: ft.home.z, fore: ft.fore, aft: ft.aft }; }
    this.ik.reset();
  }

  /** How far (model units) the leg holds its foot on the ground ahead of home (`dir` 1) or behind it (-1), the body at
   * rest: halving the gap between a spot the solver reaches and one it can't (#7222). */
  private holds(ft: Foot, dir: 1 | -1): number {
    const h = this.beast.sheet.height;
    if (ft.fold) {
      // its ankle over the flat foot, the hips down by as much as its gait lets them
      const long = 0.97 * (ft.reach - ft.heel.length()), up = ft.hip.y - ft.heel.y - this.gait.sink * h, wide = ft.home.z + ft.heel.z - ft.hip.z;
      return Math.max(0, Math.sqrt(Math.max(0, long * long - up * up - wide * wide)) - dir * (ft.home.x + ft.heel.x - ft.hip.x));
    }
    let lo = 0, hi = 0.8 * h;
    for (let i = 0; i < 7; i++) {
      const d = (lo + hi) / 2, x = ft.home.x + dir * d;
      this.ik.reset();
      this.ik.moveGoal(ft.tip, x, 0, ft.home.z);
      this.ik.solve(16);
      const [px, py, pz] = this.ik.worldPosition(ft.tip);
      if (Math.hypot(px - x, py, pz - ft.home.z) < HOLD_MISS * h) lo = d; else hi = d;
    }
    return lo;
  }

  /** A foot's home (where it rests under the body) in the world: it follows the fighter's place and heading but
   * not the body's lean, so a pitched body still stands on the ground. */
  /** The IK solver's iterations a frame (`IkRig.solve`): fewer for a walker in a crowd (walker3d.ts's `lod`). */
  ikIterations = 6;
  /** Between two poses: only carry the body to where the fighter stands now, the limbs as they were (walker3d.ts's `lod`). */
  follow(f: Fighter) {
    const g = this.group;
    g.position.set(f.pos.x, f.pos.y, f.pos.z);
    g.rotation.y = -f.yaw;
    g.updateMatrixWorld(true);
  }
  /** Remember the pose just made (walker3d.ts, posed every few frames); `afresh` drops the one before, after a jump. */
  keepPose(afresh = false) {
    const n = this.bones.length * 7 + 7;
    if (this.poses[1].length !== n) { this.poses[0] = new Float32Array(n); this.poses[1] = new Float32Array(n); afresh = true; }
    this.poses.reverse();
    const to = this.poses[1];
    this.bones.forEach((b, j) => { b.position.toArray(to, j * 7); b.quaternion.toArray(to, j * 7 + 3); });
    this.pivot.quaternion.toArray(to, n - 7); this.pivot.scale.toArray(to, n - 3);
    if (afresh) this.poses[0].set(to);
  }
  /** Draw the body `t` (0 to 1) of the way from the pose before to the last one. */
  between(t: number) {
    const [a, b] = this.poses, n = a.length;
    if (!n) return;
    const turn = (q: THREE.Quaternion, i: number) => q.fromArray(a, i).slerp(this.q.fromArray(b, i), t);
    this.bones.forEach((bone, j) => { bone.position.fromArray(a, j * 7).lerp(this.tmp.fromArray(b, j * 7), t); turn(bone.quaternion, j * 7 + 3); });
    turn(this.pivot.quaternion, n - 7); this.pivot.scale.fromArray(a, n - 3).lerp(this.tmp.fromArray(b, n - 3), t);
  }
  /** The eyes this beast has of its own, in place of the sheet's: the balls and their lids, two draws. */
  private drawEyes(rig: RigResult, skeleton: THREE.Skeleton, look: FieldLook | null, amt: { value: number }, surface: Surface) {
    const { model } = this.beast, l = eyeLookFor(model.name)!, named = (n: RegExp) => model.parts.find((p) => !Array.isArray(p.material) && n.test(p.material.name));
    const src = named(/^white$/) ?? named(/^eye$/), hide = named(/^(hide|skin|fur)$/);
    if (!src || !(hide?.material instanceof THREE.MeshStandardMaterial)) return;
    const own = (a: ArrayLike<number> & { slice(a: number, b: number): ArrayLike<number> }) => a.slice(src.start * 4, (src.start + src.count) * 4);
    const g = drawnEyes(src.geometry, l, own(rig.skinIndex), own(rig.skinWeight), hide.geometry);
    if (!g) return;
    this.face.sockets.push(...g.sockets);
    for (const p of model.parts) if (NOSTRIL.test(nameOf(p))) this.face.holes.push(...takeNostrils(p.geometry.clone(), this.beast.sheet.height));
    const u = (this.eyes = eyeUniforms(l)), skin = hide.material.clone();
    skin.side = THREE.DoubleSide;
    skin.normalMap = skin.roughnessMap = null; // a lid takes one spot of the map, which has no slope to read a bump from
    stylize(skin, this.top, skin.name, look, amt, surface, null, false, null, realSkin(model.name, skin.name));
    for (const [geometry, m] of [[g.ball, eyeMaterial(l, u)], [g.lids, lidMaterial(skin, l, u)]] as const) {
      const sm = new THREE.SkinnedMesh(geometry, m);
      sm.bind(skeleton, new THREE.Matrix4());
      sm.frustumCulled = false;
      this.inner.add(sm);
      this.materials.push(m); this.glow.push({ color: m.emissive.clone(), intensity: m.emissiveIntensity });
    }
  }

  /** Every part of the skin in one SkinnedMesh: each part's material colour (with a little of its glow) baked into a colour
   * attribute, the pupils in black, under one stylized vertex-coloured material. */
  private mergedSkin(model: Model, rig: RigResult, skeleton: THREE.Skeleton, look: FieldLook | null, amt: { value: number }, surface: Surface): THREE.SkinnedMesh {
    const pieces: THREE.BufferGeometry[] = [], c = new THREE.Color(), c2 = new THREE.Color();
    /** One part: its own vertex colour (the builder's tone and paint) times its material's colour, plus `glow`. */
    const piece = (g: THREE.BufferGeometry, si: ArrayLike<number>, sw: ArrayLike<number>, color: THREE.Color, glow = new THREE.Color(0, 0, 0)) => {
      const out = new THREE.BufferGeometry(), n = g.getAttribute("position").count, cols = new Float32Array(n * 3), own = g.getAttribute("color");
      for (let i = 0; i < n; i++) {
        const k = own && own.itemSize >= 3 ? [own.getX(i), own.getY(i), own.getZ(i)] : [1, 1, 1];
        cols[i * 3] = color.r * k[0]! + glow.r; cols[i * 3 + 1] = color.g * k[1]! + glow.g; cols[i * 3 + 2] = color.b * k[2]! + glow.b;
      }
      out.setAttribute("position", g.getAttribute("position").clone());
      out.setAttribute("normal", g.getAttribute("normal")?.clone() ?? (() => { const k = g.clone(); k.computeVertexNormals(); return k.getAttribute("normal"); })());
      out.setAttribute("skinIndex", new THREE.BufferAttribute(Uint16Array.from(si), 4));
      out.setAttribute("skinWeight", new THREE.BufferAttribute(Float32Array.from(sw), 4));
      out.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      if (g.index) out.setIndex(g.index.clone());
      pieces.push(out);
    };
    if (!MERGED.has(this.beast)) for (const part of model.parts) {
      const si = rig.skinIndex.slice(part.start * 4, (part.start + part.count) * 4), sw = rig.skinWeight.slice(part.start * 4, (part.start + part.count) * 4);
      const m = (Array.isArray(part.material) ? part.material[0] : part.material) as THREE.MeshStandardMaterial;
      const glow = m.emissiveIntensity > 0 ? m.emissive.clone().multiplyScalar(Math.min(m.emissiveIntensity, 1.2) * 0.6) : undefined;
      // a baked hide (beast.py `hide`) is drawn here without its map: its mean colour, from the GLB's extras, stands in
      const mean = m.map ? check(HideMean, m.userData.hide_mean) : null;
      piece(part.geometry, si, sw, mean ? c.copy(m.color).multiply(c2.setRGB(mean[0]!, mean[1]!, mean[2]!)) : c.copy(m.color), glow);
      const pupil = m.name === "eye" ? pupils(part.geometry, si, sw) : null;
      if (pupil) piece(pupil, pupil.getAttribute("skinIndex").array, pupil.getAttribute("skinWeight").array, c.setHex(0x0a0806));
    }
    // merged once per beast and shared by every puppet of it (a skinned mesh binds its own skeleton to shared geometry)
    let geo = MERGED.get(this.beast);
    if (!geo) {
      geo = mergeGeometries(pieces.every((p) => p.index) ? pieces : pieces.map((p) => (p.index ? p.toNonIndexed() : p)))!;
      MERGED.set(this.beast, geo);
    }
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    stylize(mat, this.top, "hide", look, amt, surface);
    this.materials.push(mat); this.glow.push({ color: mat.emissive.clone(), intensity: 0 });
    const sm = new THREE.SkinnedMesh(geo, mat);
    sm.bind(skeleton, new THREE.Matrix4());
    sm.frustumCulled = false;
    sm.castShadow = true;
    return sm;
  }

  /** Frees what this puppet cloned (geometry, materials); the textures belong to the cached Beast. */
  dispose() {
    this.group.removeFromParent();
    const shared = MERGED.get(this.beast); // other puppets of this beast still draw it
    this.group.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry !== shared) o.geometry.dispose(); });
    for (const m of this.materials) m.dispose();
    this.loose?.dispose();
  }
  /** Ease the body into its own blow's pose, or out of it. */
  private stepBlow(f: Fighter, dt: number, on: Blow | null) {
    const [a, b, k] = on ? blowAt(on, f) : [AT_EASE, AT_EASE, 0], follow = 1 - Math.exp(-BLOW_EASE * dt);
    for (const n of STAND_KEYS) this.stand[n] += (a[n] + (b[n] - a[n]) * k - this.stand[n]) * follow;
    return this.stand;
  }
  /** Ease the legs toward their own ways (`Legs`) for the way the body goes: `ahead` from 1 through 0 (sideways) to -1
   * (backward), or null when it isn't walking, which takes them back to the plain ones. */
  private stepLegs(dt: number, ahead: number | null) {
    if (!this.legs) return;
    const L = this.leg, P = this.plain, W = this.legs, a = ahead ?? 0, side = ahead === null ? 0 : 1 - Math.abs(a), k = 1 - Math.exp(-LEGS_EASE * dt), h = this.beast.sheet.height;
    for (const n of LEG_KEYS) {
      const own = (l: Legs | undefined, share: number) => (l ? (l[n] - P[n]) * share : 0);
      L[n] += (P[n] + own(W[this.paced], Math.max(0, a)) + own(W.back, Math.max(0, -a)) + own(W.side, side) - L[n]) * k;
    }
    for (const ft of this.feet) {
      const front = ft.place % 2, back = front ? 0 : L.back * h, was = ft.plain;
      ft.home.x = was.x - back; ft.home.z = was.z * (front ? L.wide : L.narrow); ft.fore = was.fore + back; ft.aft = Math.max(0, was.aft - back);
      const hung = this.ik.parents[ft.chain[0] ?? -1];
      if (hung) this.ik.limit(hung, [L.tip, L.turn, L.nod]);
    }
  }
  /** Which feet stand on the ground now, in `feetWorld`'s order: not one mid-step, however low it swings, nor any on the way up over the ledge. */
  feetDown() { return this.feet.map((ft) => this.landed && this.airT <= 0 && !this.skidding && !this.off && ft.t >= 1); }
  private homeWorld(ft: Foot, out: THREE.Vector3) { out.copy(ft.home); if (ft.place % 2) out.x -= this.braced * this.beast.sheet.height; return this.onLand(out.multiplyScalar(this.scale).applyMatrix4(this.group.matrixWorld)); }
  /** Put a spot in the world on the ground there (in the ring, at the body's own height, as it is). */
  private onLand(at: THREE.Vector3) { if (this.footing) at.y = this.footing.at(at.x, at.z); return at; }
  /** Aim a foot on the clock at where home will be in `secs`, and `ft.ahead` past it the way the body goes. */
  private aim(ft: Foot, f: Fighter, speed: number, secs: number, out: THREE.Vector3) {
    const on = secs + ft.ahead / Math.max(speed, 0.1);
    this.homeWorld(ft, out);
    out.x += f.vel.x * on; out.z += f.vel.z * on;
    out.y = f.pos.y;
    return this.onLand(out);
  }

  /** Lay a field tile under the body, with a matchup pip (0 none, 1 strong against the other, 2 resisted by it). */
  wearTile(fields: readonly Field[], pip: Pip = 0) {
    if (this.tile) this.group.remove(this.tile.mesh);
    this.tile = new Tile(fields, this.radius, pip);
    this.group.add(this.tile.mesh);
  }

  /** Pose for this frame: the fighter's position and heading, then the feet plant, step or hang, the head
   * looks at `look` (the other fighter, in the world) and the state poses the body: an attack coils and snaps
   * by its look and the archetype's style, a hit throws it back, a guard and a charge crouch, a dash leans in,
   * flight banks, and a landing squashes. */
  update(f: Fighter, dt: number, tick: number, look?: { x: number; y: number; z: number }, foeRadius?: number) {
    FX_TIME.value = performance.now() / 1000;
    const g = this.group, h = this.beast.sheet.height, s = this.scale, A = this.style;
    const grounded = f.onGround && !f.flying;
    const speed = Math.hypot(f.vel.x, f.vel.z);
    const pose = attackPose(f);
    // The pose follows how the move looks: a slam, rampage or breath throws the body forward, a rising strike,
    // nova or rain rears up to call it down, a jab, orb or beam thrusts the head. Each first coils the other way.
    const blow = grounded && pose ? this.blows[pose.slot] ?? null : null, plain = !!pose && !blow, thrown = this.stepBlow(f, dt, blow);
    this.braced = blow?.brace && f.t >= HELD && heldBack(f) ? blow.brace.feet : 0;
    const forward = plain && (pose.fx === "slam" || pose.fx === "rampage" || pose.fx === "breath" || pose.fx === "wave");
    const upward = plain && (pose.fx === "rise" || pose.fx === "nova" || pose.fx === "rain");
    const thrust = plain && (pose.fx === "jab" || pose.fx === "orb" || pose.fx === "beam");
    const k = pose ? pose.k * A.amp : 0, wind = pose ? pose.wind : 0;
    const mo = pose?.motion, mk = pose ? pose.k : 0, wk = Math.max(wind, mk);   // a signature's own motion, by wind-up and strike
    const S = this.strike, H = this.hit;
    const lunge = forward ? k * S.reach : 0, rear = (upward || mo === "shriek") && grounded ? k : 0, jab = thrust ? k : 0;
    // the coil before a strike, back and down, big enough to read from the stands: what the other fighter (and the
    // player) sees coming
    const back = (forward ? wind : thrust ? wind * 0.6 : 0) * 1.6;
    let pitch = 0, roll = 0, twist = 0, dip = 0;
    if (forward) { pitch = -(k * 0.16 - wind * 0.18); dip = wind * A.crouch; twist = (wind * 0.35 - k * 0.15) * A.twist; }
    if (upward) { pitch = grounded ? k * 0.28 : k * 0.22; dip = wind * A.crouch * 1.3; }
    if (thrust) { pitch = -k * 0.05; dip = wind * A.crouch * 0.5; twist = (wind * 0.15 - k * 0.1) * A.twist; }
    if (mo === "shriek") { pitch = grounded ? k * 0.4 : k * 0.3; dip = wind * A.crouch * 1.5; }
    if (mo === "roll") { pitch -= mk * 0.14; dip += (wind * 0.8 + mk * 0.4) * A.crouch * 2; }
    // its kind's wind-up (#7291): how deep it gathers, how far the front lifts (and then strikes down), how far the spine swings
    if (forward || thrust) { dip += wind * A.crouch * (S.coil - 1); pitch += wind * S.rear - mk * S.rear * 0.5; twist *= S.twist; }
    // weight: a heavy move sinks the body into its coil and then leans its whole mass through the swing
    const wt = plain ? WEIGHT[pose.slot] : 0;
    pitch += thrown.pitch; twist += thrown.yaw; roll += thrown.roll;
    dip += wind * wt * 0.06; pitch -= mk * wt * 0.1 * A.amp;
    const stunK = f.state === "stun" ? Math.min(1, f.stun / 20) : 0;
    // a blow sits the body down into its legs for the whole stun, deepest on a heavy one (#4046 round 5: struck bodies
    // stood upright through the burst, so a hit read only as a tint)
    if (stunK) { pitch += 0.24 * stunK * H.flinch; dip += (0.04 + 0.08 * this.stagger) * stunK * H.sink; }
    // getting up (#7291): once the stun is over the hips come up from low, over its kind's time
    const stunned = f.state === "stun";
    if (this.wasStun && !stunned) this.riseT = H.rise;
    this.wasStun = stunned;
    const riseK = H.rise > 0 ? Math.max(0, this.riseT / H.rise) : 0;
    this.riseT = Math.max(0, this.riseT - dt);
    dip += riseK * riseK * RISE_DIP * H.sink;
    if (f.state === "guard") { dip += 0.09; pitch -= 0.08; }
    if (held(f) > 0) { dip += 0.06 + Math.sin(tick * 1.3) * 0.008; roll = Math.sin(tick * 0.9) * 0.02; }
    // what a wind-up is shows in the stance (sim `poise`): planted low and square behind its armour, or reared back with
    // the chest open while it gathers something to throw, which a jab stops
    const stance = poise(f);
    const coil = 1 - (pose?.k ?? 0); // gone as the blow goes out
    this.planted += ((stance === "armour" ? coil : 0) - this.planted) * Math.min(1, dt * 14);
    this.bared += ((stance === "open" && f.act?.move.delivery.shape !== "touch" ? coil : 0) - this.bared) * Math.min(1, dt * 14);
    dip += this.planted * 0.15; pitch -= this.planted * 0.13;
    pitch += this.bared * 0.36; dip -= this.bared * 0.03; roll += Math.sin(tick * 1.7) * 0.05 * this.bared;
    // a big swing spent: head down and heaving for breath until it has its feet again
    this.spent += ((tellOf(f) === "spent" ? 1 : 0) - this.spent) * Math.min(1, dt * 12);
    dip += this.spent * (0.14 + 0.03 * Math.sin(tick * 0.35)); pitch -= this.spent * 0.3;
    // overbalanced by a perfect dodge or thrown back by a perfect guard: it reels, sagging, until it has its feet again
    if (f.open > 0) { const k = Math.min(1, f.open / 12); dip += 0.13 * k; pitch -= 0.28 * k; roll += Math.sin(tick * 0.45) * 0.26 * k; }
    // a dodge: the hop its kind of body makes, the way it goes
    const hop = this.stepHop(f, dt, grounded, speed);
    if (hop) { pitch += hop.pitch; roll += hop.roll; twist += hop.yaw; dip += hop.dip; }
    else if (f.state === "dash") { pitch -= 0.22; dip += 0.05; }
    // the ledge: hanging, the body stands up nose-high under the lip and sways; leaving, it comes up from where it
    // hung (the sim has already put it on the ring), a climb leaning over the lip, a roll tumbling in, a swing-up rearing
    const hanging = f.state === "ledge";
    if (this.hung && !hanging) { const kind = ledgeOff(f); this.off = kind && { kind, t: 0 }; }
    if (hanging) { this.hang.set(f.pos.x, f.pos.y, f.pos.z); this.off = null; }
    this.hung = hanging;
    const lipped = hanging || !!this.off;
    const off = this.off, offK = off ? Math.min(1, off.t / LEDGE_OFF[off.kind]) : 1, offE = offK * offK * (3 - 2 * offK);
    if (off) { off.t += dt; if (offK >= 1) this.off = null; }
    if (hanging) { pitch += 0.6; roll += Math.sin(tick * 0.07) * 0.06; }
    if (off?.kind === "climb") pitch += 0.6 * (1 - offE) - Math.sin(offE * Math.PI) * 0.35;
    if (off?.kind === "swing") pitch += 0.7 * (1 - offE);
    if (off?.kind === "roll") dip += Math.sin(offE * Math.PI) * 0.12;
    // a run leans into its speed; standing, the weight shifts slowly from side to side; a fresh hit shudders
    const run = grounded ? Math.min(1, speed / Math.max(1, f.b.topSpeed)) : 0;
    pitch -= run * 0.1 * this.leg.lean;
    if (grounded && !pose && f.state === "free") roll += Math.sin(tick * 0.031) * 0.018 * (1 - run);
    // the gait (#5185 round 12): the body rises over the standing leg while the other swings and drops as it lands, and
    // rolls onto the standing side, from the feet's own steps (last frame's) rather than a free sine
    let gait = 0, sway = 0;
    this.stepLegs(dt, grounded && !pose && f.state === "free" && speed > CLOCK_MIN ? (f.vel.x * Math.cos(f.yaw) + f.vel.z * Math.sin(f.yaw)) / speed : null);
    const own = this.leg;
    if (grounded) for (const ft of this.feet) if (ft.t < 1) {
      const lift = Math.sin(ft.t * Math.PI) ** (this.footing ? 2 : 1);   // squared, it starts and ends still, so a step doesn't kick the hips
      gait = Math.max(gait, lift);
      sway -= Math.sign(ft.home.z - this.rest.z) * lift;
    }
    const pace = Math.min(1, speed / 3);
    const G = this.gait, F = this.flap;
    sway = Math.max(-1, Math.min(1, sway));
    if (this.footing) {
      // the feet's rhythm reaches the hips through their weight: eased twice, so one foot's lift passing to the next has no corner
      const k = 1 - Math.exp(-RIDE * dt), R = this.ride;
      R[0] += (gait - R[0]) * k; R[1] += (R[0] - R[1]) * k; R[2] += (sway - R[2]) * k; R[3] += (R[2] - R[3]) * k;
      gait = R[1]; sway = R[3];
    }
    roll += sway * own.roll * pace * (0.4 + 0.6 * this.upright);
    // an ape's walk: pitched forward over its arms, the shoulders rolling against the hips with each step
    // how far into its walk, by its own size: a small beast is in full stride at a slower pace than a giant
    const walking = grounded && !pose && f.state === "free" ? Math.min(1, speed / (0.6 * h * s)) : 0;
    pitch -= walking * G.hunch; dip += walking * G.crouch;
    // on four feet out there the shoulders turn after the front foot that reaches ahead, and the head and tail with them, so the
    // spine bends in time with the feet, as Marey's lizard and gecko do (Movement, 1895, figs. 186 and 187): at a trot
    // the diagonal feet's sways cancel, and the bend ran on a clock of its own (#8254)
    const right = this.feet.find((ft) => ft.place === 3), left = this.feet.find((ft) => ft.place === 1);
    const reach = this.footing && right && left ? Math.max(-1, Math.min(1, ((right.planted.x - left.planted.x) * Math.cos(f.yaw) + (right.planted.z - left.planted.z) * Math.sin(f.yaw)) / (AHEAD * h * s))) : null;
    twist += (reach ?? sway) * own.bend * walking;
    // standing between moves: the hips settle to its rest and the weight rocks slowly side to side
    const still = grounded && !pose && f.state === "free" ? 1 - walking : 0;
    this.idleT = (this.idleT + dt) % SHIFT_PERIOD;
    roll += Math.sin((this.idleT / SHIFT_PERIOD) * Math.PI * 2) * this.idle.shift * still;
    dip += this.idle.crouch * still;
    // squared up out of reach (#8261): low and side-on, the shoulder it steps toward leading, and no run's lean
    const facing = grounded && !pose && f.state === "free" ? this.square * own.square : 0;
    this.squared += (facing - this.squared) * (1 - Math.exp(-(facing < this.squared ? 14 : 5) * dt));
    if (this.squared > 0.001) {
      const round = (f.vel.z * Math.cos(f.yaw) - f.vel.x * Math.sin(f.yaw)) / Math.max(1, f.b.topSpeed);
      if (Math.abs(round) > 0.3) this.shoulderTo = Math.sign(round);
      this.shoulder += (this.shoulderTo - this.shoulder) * (1 - Math.exp(-5 * dt));
      dip += STANCE.low * this.squared; pitch += run * 0.1 * own.lean * this.squared;
      twist -= this.shoulder * STANCE.turn * this.squared;
    }
    // a legless body crawls (#7352): no feet to step, so the body itself moves on a clock run by the ground it covers, a
    // wave swinging the head and tail across each other and yawing the body, or the length stretching and bunching with
    // the bunched part humped up
    const C = this.crawl;
    const crawling = C ? Math.min(1, speed / (0.6 * h * s)) : 0;
    this.stretch = 0;
    if (C && grounded) {
      this.crawlT = (this.crawlT + Math.min(CRAWL_MOST, speed / (C.length * h * s)) * dt) % 1;
      const w = Math.sin(this.crawlT * Math.PI * 2);
      if (!this.hoop) {
        twist += w * C.twist * crawling;
        this.stretch = w * C.surge * crawling;
        dip -= Math.max(0, -w) * C.lift * crawling;
      }
    }
    if (hop) this.stretch += hop.stretch;
    this.walk = walking; this.sway = sway;
    // an upright one with arms hits with them; one with a throw of its own (the agropelter) keeps it
    if (KNEES.on && this.feet.length === 2 && !this.gait.hose) this.arms.step(dt, pose && !blow ? pose.slot : null, wind, mk);
    if (this.swipes) this.paws.step(dt, pose && !blow && pose.slot === "light" ? "light" : null, wind, mk);
    this.throwWind = this.gait.hose ? wind : 0; this.throwK = this.gait.hose ? mk : 0;
    if (stunK) roll += Math.sin(tick * 1.7) * 0.07 * stunK;
    // landing: the harder the fall, the deeper the squash, springing back up
    if (grounded && !this.landed) this.squash = Math.min(1.6, (Math.max(0, -this.vy) / 9) * H.land);
    this.squash *= Math.exp(-7 * dt);
    this.vy = f.vel.y;
    // braced to let a held blow go, the pose alone says how low it stands: the crouches it fights in, stacked on it, laid it on its belly
    this.bracing += ((this.braced ? 1 : 0) - this.bracing) * (1 - Math.exp(-14 * dt));
    if (this.braced || this.bracing > 1e-3) { dip *= 1 - this.bracing; pitch += (thrown.pitch - pitch) * this.bracing; }
    dip += this.squash * 0.14;
    // flight: bank into a turn and lean into the flight. An upright body doesn't hang from its wings like a lifted
    // biped: it flies chest down and legs trailing, deeper the faster it goes forward (backing off, it rears)
    if (f.flying) {
      this.tmp.set(f.vel.x, 0, f.vel.z).applyAxisAngle(this.tmp2.set(0, 1, 0), f.yaw);
      const top = Math.max(1, f.b.topSpeed), ahead = Math.max(-1, Math.min(1, this.tmp.x / top));
      roll += Math.max(-1, Math.min(1, this.tmp.z / top)) * 0.35;
      pitch -= (0.1 + 0.6 * this.upright) * (0.85 + 0.15 * ahead) + Math.max(0, ahead) * 0.2 + this.prone * (0.35 + 0.65 * Math.max(0, ahead));
      // the torso follows the flight path: a climb lifts the chest, a dive drops it, and each stroke rocks the
      // body (the heave below is its bob), so it dips at the bottom of the stroke and rises over the top
      pitch += Math.max(-1, Math.min(1, f.vel.y / 8)) * 0.16;
      pitch -= Math.sin(this.stroke(tick)) * (0.05 + 0.05 * this.upright) * F.heave;
    }
    // contact: a fresh hit (stun jumps up) squashes the body along the blow, then it springs back past rest
    if (f.stun > this.prevStun + 1) { this.joltV = -9; this.blowV = -(3 + 5 * Math.min(1, (f.stun - this.prevStun) / 22)); this.snapV = 30 + 20 * Math.min(1, (f.stun - this.prevStun) / 22); }
    if (f.stun > this.prevStun + 8) this.stagger = Math.min(1, (f.stun - this.prevStun) / 22);
    if (f.stun > this.prevStun + 1 && look) {
      const dx = f.pos.x - look.x, dz = f.pos.z - look.z, d = Math.hypot(dx, dz) || 1;
      this.kbDir.set(dx / d, 0, dz / d); this.kbV = 3 + 5 * Math.min(1, (f.stun - this.prevStun) / 22);
      if (grounded && !hanging) this.reel = true;
    }
    if (f.stun > this.prevStun + 1) {
      // the side the body twists to: away from where the striker stands across it, or turn about when it's dead ahead
      let side = this.hits++ % 2 ? -1 : 1;
      if (look) {
        const dx = look.x - f.pos.x, dz = look.z - f.pos.z, c = Math.cos(f.yaw), sn = Math.sin(f.yaw);
        const lx = dx * c + dz * sn, lz = dz * c - dx * sn;   // the striker in the body's own frame (it faces +x)
        if (Math.abs(lz) > 0.25 * Math.abs(lx)) side = lz > 0 ? -1 : 1;
      }
      this.recoilSide = side;
      this.recoilK = Math.max(this.recoilK, 0.45 + 0.55 * Math.min(1, (f.stun - this.prevStun) / 22));
      this.turnV = side * TURN.kick * (0.45 + 0.55 * Math.min(1, (f.stun - this.prevStun) / 22));
    }
    {
      // the twist rings on its own spring, light enough to swing back past square once before it settles
      const tdt = Math.min(dt, 1 / 30) / 4;
      for (let i = 0; i < 4; i++) {
        this.turnV += (-TURN.k * this.turn - 2 * TURN.damp * Math.sqrt(TURN.k) * this.turnV) * tdt;
        this.turn += this.turnV * tdt;
      }
    }
    // held while the stun lasts (half gone in about 0.3 s), let go faster once the body is free
    this.recoilK *= Math.exp(-(f.state === "stun" ? 2.2 : 6) * dt);
    {
      // stiff enough to land in two or three frames, so it steps in eighths of a frame to stay stable at 30 fps
      const rk = 1400, rd = 2 * 0.65 * Math.sqrt(rk), n = 8, rdt = Math.min(dt, 1 / 30) / n;
      for (let i = 0; i < n; i++) {
        this.recoilV += (rk * (this.recoilK - this.recoil) - rd * this.recoilV) * rdt;
        this.recoil = Math.max(0, this.recoil + this.recoilV * rdt);
      }
    }
    const kk = 55, bkdt = Math.min(dt, 1 / 30);
    this.kbV += (-kk * this.kb - 2 * 0.75 * Math.sqrt(kk) * this.kbV) * bkdt;
    this.kb = Math.max(0, this.kb + this.kbV * bkdt);
    this.stagger *= Math.exp(-2.5 * dt); // eases off over about 0.4 s, long enough to see the shove
    this.prevStun = f.stun;
    this.joltV += (-120 * this.jolt - 11 * this.joltV) * dt;
    this.jolt += this.joltV * dt;
    // the blow flattens the body front to back, it bulges out to the sides and up, then rebounds long past rest and
    // rings out: slow enough to read through the hit's flash
    const bdt = Math.min(dt, 1 / 30);
    this.blowV += (-70 * this.blow - 2 * 0.3 * Math.sqrt(70) * this.blowV) * bdt;
    this.blow = Math.max(-0.8, this.blow + this.blowV * bdt);
    this.snapV += (-600 * this.snap - 2 * 0.75 * Math.sqrt(600) * this.snapV) * bdt;
    this.snap = Math.min(1, this.snap + this.snapV * bdt);
    // anticipation: the wind-up squats and widens, the strike stretches tall and thin
    const sq = (wind * (1 - mk) * (0.05 + wt * 0.06) - mk * (0.04 + wt * 0.03)) * A.amp - this.jolt * 0.16;
    this.sec.step(dt);
    const br = this.sec.breath() * this.sec.depth * this.idle.breath;   // the chest swells and settles
    const bl = this.blow * 0.3;
    const st = this.stretch;   // a crawl's stretch: long and thin, then short and fat
    this.pivot.scale.set(1 + sq * 0.5 + br * 0.5 + bl + st, 1 - sq + br - bl * 0.5 - st * 0.5, 1 + sq * 0.5 + br * 0.5 - bl * 0.5 - st * 0.5);
    // the curl: the same blow folds the spine around where it struck, hips punched back, chest hunched over it, head
    // and tail whipped forward into a C; the rebound's stretch then uncurls it. It rides the blow's spring directly
    // (not the lean's), so it lands on the hit's frame instead of easing in behind the flash. When the spring swings
    // back past rest the body overshoots the other way: chest thrown up, hips forward, head and tail lifted (an arch, so
    // the head and tail rise rather than draw in), then it dips into a small hunch again and settles.
    const curl = Math.max(0, -this.blow), rebound = Math.max(0, this.blow);
    const shut = this.sec.lids();
    for (const l of this.lids) l.m.color.lerpColors(l.open, l.shut, shut);
    for (const p of this.pupilMeshes) p.visible = shut < 0.5;
    pitch += this.stagger * 0.2 * H.flinch;
    // the lean rides a spring that overshoots a little: a strike carries the body past its pose and it settles
    // back (the follow-through), and the coil's rock back snaps forward instead of easing
    const lk = 180, ld = 2 * 0.6 * Math.sqrt(lk), ldt = Math.min(dt, 1 / 30);
    // on four feet a body bows only so far over its front legs, or a hard blow drives the nose into the dirt
    if (grounded && this.feet.length > 3 && pitch < 0) pitch = -BOWS * Math.tanh(-pitch / BOWS);
    this.leanV += (lk * (pitch - this.lean) - ld * this.leanV) * ldt;
    this.lean += this.leanV * ldt;
    // a roll is one full tumble forward on top of the lean
    // the recoil rides on top, raw: the chest thrown back, the body twisted away from the blow and tipped onto the far
    // legs (an upright body further: a four-legged one keeps its feet under it)
    const rc = this.recoil, rs = this.recoilSide * rc;
    this.pivot.rotation.set(roll + rs * 0.16 * this.upright, twist + this.turn * (0.1 + 0.3 * this.upright),
      this.lean - curl * 0.32 + rebound * 0.8 + this.snap * 0.25 + rc * (0.2 + 0.2 * this.upright) - (off?.kind === "roll" ? offE * Math.PI * 2 : 0));
    if (this.hoop) this.rollHoop(this.hoop, f, dt, speed);
    const L = this.footing;
    if (L) {
      const k = grounded ? 1 - STANDS * this.upright : 0;
      this.pivot.rotation.x += L.roll * k + L.bank; this.pivot.rotation.z += L.pitch * k;
      this.tilt.setFromEuler(this.tiltE.set(L.roll, 0, L.pitch));
      this.contact.quaternion.copy(this.tilt);
    }
    g.position.set(f.pos.x, f.pos.y, f.pos.z);
    let lift = 0;   // how far (m) a launcher has it off the ground
    // a real meet: the sim lands a melee blow up to a metre short of the other body, so the striker's whole body slides
    // the rest of the way on the strike and holds there while the move is live (the contact stop below then jars it),
    // and slides back through the recovery. A whiff from further off stays where it is.
    if (look && pose && pose.k > 0 && f.act?.move.delivery.shape === "touch") {
      // up to the other body's edge, not into it (it stopped at the striker's own radius from the other's centre, so a
      // wide target swallowed the strike: #4645)
      const dx = look.x - f.pos.x, dz = look.z - f.pos.z, d = Math.hypot(dx, dz), gap = d - (foeRadius ?? this.radius) - this.front * s;
      this.tmp.set(0, 0, 0);
      if (d > 0.01 && gap > 0 && gap < 1.5) this.tmp.set(dx / d, 0, dz / d).multiplyScalar(gap);
      // its own blow stays where it met the foe: measured on after the hit, the gap grew as the foe was knocked away, so
      // the body flew after it and then let go in one frame
      if (blow) { if (f.act.hit) this.tmp.copy(this.met); else this.met.copy(this.tmp); }
      g.position.addScaledVector(this.tmp, pose.k);
      // the launcher leaps to what it hits overhead (sim RISE), instead of landing from the ground
      if (f.act.move.slot === "launcher" && !blow?.leap) lift = Math.min(RISE, Math.max(0, look.y - f.pos.y - f.b.height * 0.7)) * pose.k;
    }
    // one that leaps goes as high as the foe was when it landed, and no higher: it doesn't chase the body it threw
    if (blow?.leap && f.act) {
      if (look && f.t <= swingOf(f).startup) this.over = Math.min(RISE, Math.max(0, look.y - f.pos.y - f.b.height * 0.7));
      lift = Math.max(blow.leap * h * s, this.over) * leapAt(f);
    }
    if (hop) lift = Math.max(lift, hop.lift * h * s);
    g.position.y += lift;
    this.airT = lift > 0.01 * h * s && KNEES.on ? this.airT + dt : 0;
    if (this.kb > 0.001) g.position.addScaledVector(this.kbDir, this.kb);
    if (this.give > 0 && look) {
      const dx = f.pos.x - look.x, dz = f.pos.z - look.z, d = Math.hypot(dx, dz);
      if (d > 0.01) g.position.add(this.tmp.set(dx / d, 0, dz / d).multiplyScalar(this.give));
    }
    if (off) g.position.lerpVectors(this.hang, g.position, offE).y += Math.sin(offE * Math.PI) * 0.25 * f.b.height;
    // the pool stays on the floor and fades as the body rises; gone past the ring's edge, where there's no floor
    const floor = this.ground ?? 0, up = f.pos.y - floor;
    const over = up > -0.3 && (this.ground !== null || Math.hypot(f.pos.x, f.pos.z) < ARENA.radius + 0.2);
    this.contact.visible = over;
    if (over) { this.contact.position.y = 0.025 - up; (this.contact.material as THREE.MeshBasicMaterial).opacity = 0.7 * Math.max(0, 1 - up / 3); }
    this.tile?.place(over, up, f.yaw);
    g.rotation.y = -f.yaw;
    g.updateMatrixWorld(true);
    // the IK works in the model's own space: inner's frame, lean, scale and all
    this.inv.copy(this.inner.matrixWorld).invert();
    // knocked up off its feet and down again by a blow it goes on easing: set afresh, its whole back jumped to the new pose in a frame
    if (f.state === "stun" && this.feet.length === 2 && this.upright > 0.5) this.knocked = true;
    if (grounded !== this.landed && !this.knocked) this.easedSet = false;
    else if (grounded && f.state !== "stun") this.knocked = false;
    if (grounded && !this.landed) for (const ft of this.feet) { this.homeWorld(ft, ft.planted); ft.t = 1; }
    this.landed = grounded;
    if (lipped) {
      // the front limbs grip the lip (the ring's top edge, straight in from the body) as wide as they stand; the rest
      // hang under the body, swinging a little out of step with the sway. A biped with no front pair grips with all.
      const fronts = this.feet.filter((ft) => ft.home.x > this.rest.x).length;
      const r = Math.hypot(f.pos.x, f.pos.z) || 1, lip = (ARENA.radius - 0.08) / r;
      const edge = this.tmp2.set(f.pos.x * lip, 0, f.pos.z * lip).applyMatrix4(this.inv);
      for (const [n, ft] of this.feet.entries()) {
        if (ft.home.x > this.rest.x || fronts === 0) this.tmp.set(edge.x, edge.y, edge.z + ft.home.z);
        else { this.tmp.copy(ft.home).setY(ft.home.y - 0.06 * h); this.tmp.x += Math.sin(tick * 0.07 + n) * 0.05 * h; }
        // coming up over it the grip lets go into where the foot will stand, as the body rises to stand over it: the sim has
        // it on the ring at once, and feet planted up there while the hips were still below folded the legs inside out
        if (off) { this.homeWorld(ft, ft.planted); ft.t = 1; ft.ahead = 0; ft.short = false; this.tmp.lerp(this.tmp4.copy(ft.planted).applyMatrix4(this.inv), offE); }
        this.ik.moveGoal(ft.tip, this.tmp.x, this.tmp.y, this.tmp.z);
      }
    } else if (grounded && this.airT > 0) {
      // leaping: each foot pushes from where it stood until its leg is straight, trails, then draws up under the body for the
      // time in the air; coming down it reaches for the ground under home, so the body lands onto its feet
      const up = smooth(Math.min(1, lift / ((hop ? Math.max(0.02, this.hopWay.high * 0.7) : 0.3) * h * s)));
      this.reel = this.stepped = false;
      for (const ft of this.feet) {
        const front = ft.home.x > this.rest.x, D = hop ? this.hopDir : null;
        // hopping, the feet on the side it goes to draw up first and the far ones push
        const pushes = D ? D.x * (front ? 1 : -1) + D.y * Math.sign(ft.home.z - this.rest.z) < 0 : !front;
        const [from, over] = D ? (pushes ? [0.05, 0.09] : [0, 0.08]) : front ? LEAP.front : LEAP.hind, tucked = smooth(clamp01((this.airT - from) / over));
        ft.t = 1; ft.ahead = 0; ft.short = false;
        // it comes down with its feet out ahead of the way it slides
        if (D) this.skid(ft, f, this.tmp2); else this.homeWorld(ft, this.tmp2);
        ft.planted.lerp(this.tmp2, tucked);
        this.tmp.copy(ft.planted).applyMatrix4(this.inv).sub(ft.hip);
        const most = ft.reach * 0.96;
        // off the ground a hind leg is left stretched out behind, the way it pushed
        if (pushes) this.tmp.lerp(D ? this.tmp2.set(-0.55 * most * D.x, -0.75 * most, this.tmp.z - 0.45 * most * D.y) : this.tmp2.set(-0.7 * most, -0.7 * most, this.tmp.z), up);
        if (this.tmp.length() > most) this.tmp.setLength(most);
        this.tmp.add(ft.hip);
        this.tmp2.set(ft.hip.x + (front ? 0.05 : 0.02) * h, ft.hip.y - ft.reach * 0.45, ft.hip.z + (ft.home.z - ft.hip.z) * 0.8);
        this.tmp.lerp(this.tmp2, tucked * up);
        this.ik.moveGoal(ft.tip, this.tmp.x, this.tmp.y, this.tmp.z);
      }
    } else if (grounded) {
      // a blow moves the feet (#4669 round 21: the head and chest took the hit, the feet stayed planted). The feet on the
      // side away from the striker step back at once, past where the shove carries the body, so it reels onto them; while
      // it rocks the rest follow sooner than a walk's stride, a shuffle to catch the weight.
      if (this.reel) {
        this.reel = false;
        const gx = g.position.x, gz = g.position.z, along = (ft: Foot) => (ft.planted.x - gx) * this.kbDir.x + (ft.planted.z - gz) * this.kbDir.z;
        const back = [...this.feet].sort((a, b) => along(b) - along(a)).slice(0, Math.max(1, Math.floor(this.feet.length / 2)));
        const reach = 0.06 * this.kbV + (0.08 + 0.1 * this.stagger) * h * s;
        for (const ft of back) {
          ft.from.copy(ft.planted);
          this.homeWorld(ft, ft.to).addScaledVector(this.kbDir, reach);
          ft.to.y = f.pos.y;
          ft.swing = 0.13; ft.t = 0; ft.ahead = 0;
        }
      }
      // its own blow is stepped into: as it lets go, the front feet leave the ground and land where the hit will carry it
      const fr = blow ? swingOf(f) : null, loosed = !!fr && pose!.wind < 1 && f.t >= fr.startup * LOOSED && f.t <= fr.startup + 1;
      if (loosed && !this.stepped && blow) {
        const on = blow.hit.x * h * s, c = Math.cos(f.yaw), n = Math.sin(f.yaw), near = look ? Math.hypot(look.x - f.pos.x, look.z - f.pos.z) - (foeRadius ?? this.radius) - this.front * s : 0;
        const far = on + (near < 1.5 ? Math.max(0, near) : 0);
        for (const ft of this.feet) if (ft.place % 2) {
          ft.from.copy(ft.planted);
          this.homeWorld(ft, ft.to); ft.to.x += c * far; ft.to.z += n * far; ft.to.y = f.pos.y; this.onLand(ft.to);
          ft.swing = Math.max(0.05, (fr!.startup - f.t + 1) / 60); ft.t = 0; ft.ahead = 0;
        }
      }
      this.stepped = loosed;
      const reeling = this.stagger > 0.12 || this.kb > 0.05;
      const swinging = this.feet.filter((ft) => ft.t < 1).length;
      // down from a hop it is still going fast: the feet dig in ahead of it and skid until it has slowed
      // and so they do when a blow shoves it, once each has stepped back to catch the weight
      const fast = speed > HOP.stops * h * s, shoved = f.state === "stun" && fast, digging = (!!hop && this.hopT >= HOP.long && fast) || shoved;
      if (digging) for (const ft of this.feet) { if (shoved && ft.t < 1) continue; ft.t = 1; ft.ahead = 0; ft.short = false; ft.planted.lerp(this.skid(ft, f, this.tmp2), 1 - Math.exp(-30 * dt)); }
      this.skidding = digging;
      const due = digging ? [] : this.feet.filter((ft) => ft.t >= 1)
        .map((ft) => ({ ft, d: ft.planted.distanceTo(this.homeWorld(ft, this.tmp)) }))
        .filter(({ ft, d }) => ft.short || (this.braced && ft.place % 2 && d > 0.02 * h * s) || d > this.stride(speed) * (reeling ? 0.45 : this.footing && speed < CLOCK_MIN ? SQUARE : 1)).sort((a, b) => b.d - a.d);
      let budget = (this.braced ? 1 : Math.max(1, Math.floor(this.feet.length / 2))) - swinging;
      const stride = this.stride(speed);
      // moving, the feet keep time (#7224): the cycle runs with the ground covered, one cycle a foot's step, and each foot
      // lifts as the cycle passes its place in the pace's pattern. Slow, turning on the spot or reeling, they step when
      // left behind, as before; on the clock too, a foot left far behind (a sharp turn) steps anyway.
      const clock = speed > CLOCK_MIN && !reeling && !digging;
      const lift = new Set<Foot>();
      if (clock) {
        const tall = h * s, pace = speed / tall;
        const upTo = (p: Footfall, at: number) => pace < at * (this.paced === p ? 1 + PACE_HOLD : 1);
        this.paced = this.bound ? "bound" : upTo("walk", PACES.trot) ? "walk" : upTo("trot", PACES.gallop) ? "trot" : "gallop";
        // which way the walk goes against the heading: going ahead a foot lands toward its `fore`, backing up its `aft`
        const fwd = (f.vel.x * Math.cos(f.yaw) + f.vel.z * Math.sin(f.yaw)) / Math.max(speed, 1e-6);
        if (this.paced === "gallop" && this.legs?.back && fwd < -0.3) this.paced = "trot";
        const ff = FOOTFALL[this.paced];
        // the patterns are for four feet; two feet (or two sets) always alternate, one down while the other swings
        // a two-footed hopper (#7352) lifts both feet together and lands them together, the way a frog does
        const four = this.feet.length === 4, hop = this.bound && !four, air = four || hop ? ff.air : Math.min(ff.air, TWO_AIR);
        // a foot is down for (1 - air) of the span, half ahead of its hip and half behind: short legs take quicker steps
        // rather than plant a foot past what the leg reaches (the hips may sink only so far to meet it). Each leg's room
        // is the solver's, measured at load (#7222): the bones' straight length alone let a stance plant feet past their
        // reach, and the legs dragged them. On four feet (or a hop) a leg with less room than the rest, a hare's short
        // fronts, keeps the same clock but swings longer and stands shorter, up to `AIR_MAX` of the cycle.
        // walking there, the hips ride as low as the gait's crouch and half its sink take them (a quarter of the sink on two feet, which drag past that): from its rest height a
        // straight-legged front reached no ground at all, and only pattered (#8254)
        const low = this.footing ? (this.feet.length === 4 ? walking * G.crouch + G.sink / 2 : G.sink / 4) * h : 0;
        const most = (q: Foot) => (this.footing ? Math.max(LEG_FLAT, Math.min(LEG_OUT.most, q.hip.y / q.reach + LEG_OUT.past)) : LEG_FLAT);
        const flat = (q: Foot) => 2 * Math.sqrt(Math.max(0, (most(q) * q.reach) ** 2 - (q.hip.y - low) ** 2)) * s;
        // in the open world the room is no more than the bones' length gives either: the solver, asked at rest, leans
        // the body to help. Ahead, the leg must reach the ankle of a flat foot; behind, the foot rolls onto its toe
        const room = (q: Foot) => { if (this.footing && q.peg) { const d = Math.min(q.hip.y * Math.tan(PEG.swing), PEG.gives * 0.8 * h); return { fore: d, aft: d }; } const at = flat(q) / 2 / s, lead = Math.sqrt(Math.max(0, (most(q) * (q.reach - q.heel.length())) ** 2 - (q.hip.y - low - q.heel.y) ** 2)); return this.footing ? { fore: Math.max(0, Math.min(q.fore, q.hip.x + lead - q.home.x - q.heel.x)), aft: Math.max(0, Math.min(q.aft, q.home.x - q.hip.x + at)) } : q; };
        const hold = (q: Foot) => { const { fore, aft } = room(q); return Math.min(flat(q), HOLD_USE * (fore + aft) * s); };
        // on two feet one is always down until it nears its top speed, and even flat out it only skims: past that it steps quicker
        const two = this.feet.length === 2 && !hop, walks = this.footing && this.paced === "walk", skims = walks ? WALK_AIR : two ? TWO_RUN.air + TWO_RUN.skim * smooth(clamp01((speed / Math.max(1, f.b.topSpeed) - TWO_RUN.from) / (1 - TWO_RUN.from))) : 1;
        const beat = this.footing ? speed * Math.max(STRIDE_TIME.least, Math.min(STRIDE_TIME.most, STRIDE_TIME.tall * Math.sqrt(tall))) : 0, fly = Math.min(skims, this.footing ? STRIDE_TIME.air : AIR_MAX);
        const quick = two || walks ? Math.min(beat, Math.max(walks ? WALK_QUICK * beat : 0, Math.min(...this.feet.map(hold)) / (1 - skims))) : beat;
        // walking or trotting there, a short leg shortens the stride rather than hang in the air: an elephant's feet are
        // down about 0.7 of the time and a dog's 0.65 (Muybridge's plates 733 and 704), and never all off at once (#8254)
        const airy = this.footing && (this.paced === "walk" || this.paced === "trot") ? air : AIR_MAX;
        const share = four || hop || quick * (1 - air) > Math.min(...this.feet.map(hold));
        const longest = Math.min(...this.feet.map((q) => (share ? Math.min(flat(q) / (1 - air), hold(q) / (1 - airy)) : hold(q) / (1 - air))));
        const span = Math.max((share ? SPAN_MIN : SET_SPAN_MIN) * stride, Math.min(2.2 * stride, longest), quick), was = this.cycle;
        this.cycle = (this.cycle + (speed * dt) / span) % 1;
        const passed = (o: number) => (was <= this.cycle ? o > was && o <= this.cycle : o > was || o <= this.cycle);
        // a hopper's feet leave together, the one that ran out of reach taking the other along (#8254)
        // out there a foot that lands a little past its leg, ahead of the body, stays down: the body is on its way to it.
        // Only one left behind is late (#8277)
        const late = (q: Foot) => q.short && (!this.footing || this.homeWorld(q, this.tmp).sub(q.planted).dot(f.vel) > 0);
        const short = this.feet.some(late);
        // and the beat starts again from there, or it passes while they are up and they stand through the next one
        if (hop && short) this.cycle = 0;
        for (const ft of this.feet) {
          const o = four ? ff.at[ft.place]! : hop ? 0 : ft.place === 0 || ft.place === -1 ? 0 : 0.5;
          if (passed(o) || late(ft) || (hop && short)) this.waiting.add(ft);
        }
        // a due foot already stepping is done; on fewer or more than four feet, it waits until another foot is down
        for (const ft of this.waiting) {
          if (ft.t < 1) this.waiting.delete(ft);
          else if (share || this.feet.some((q) => q !== ft && q.t >= 1 && !lift.has(q))) { lift.add(ft); this.waiting.delete(ft); }
        }
        for (const ft of lift) {
          ft.from.copy(ft.planted);
          // this foot's share of the cycle in the air: the pace's, or longer for a leg that can't stand the whole stance
          // (a hopper's two go by the shorter-reaching one, or they land and leave apart: #8254)
          const by = hop ? this.feet.reduce((a, q) => (hold(q) < hold(a) ? q : a)) : ft;
          const up = share ? Math.min(fly, Math.max(air, 1 - hold(by) / span)) : air, stance = (1 - up) * span;
          ft.swing = Math.max(0.03, Math.min(0.6, ((up * span) / speed) * own.slow));
          // land where home will be when it comes down, half a stance ahead of it, so the foot stands as far ahead of
          // home as behind it while it bears weight, centred in the room the leg holds it in
          const { fore, aft } = room(by);
          const centre = Math.max(-stance / 2, Math.min(stance / 2, ((fwd >= 0 ? fore - aft : aft - fore) * Math.abs(fwd) * s) / 2));
          ft.ahead = stance / 2 + centre;
          this.aim(ft, f, speed, ft.swing, ft.to);
          ft.t = 0;
        }
      } else this.waiting.clear();
      for (const { ft, d } of due) {
        if (lift.has(ft) || (clock && d < 1.8 * stride)) continue;
        if (budget-- <= 0) break;
        ft.from.copy(ft.planted);
        ft.swing = Math.max(0.05, Math.min(SWING, (stride / Math.max(speed, 0.01)) * 0.8));
        // land where home will be when the foot comes down, and a little ahead, the way a stride does
        this.homeWorld(ft, ft.to).add(this.tmp.set(f.vel.x, 0, f.vel.z).multiplyScalar(ft.swing));
        if (speed > 0.1) ft.to.add(this.tmp.set(f.vel.x, 0, f.vel.z).normalize().multiplyScalar(stride * 0.3));
        ft.to.y = f.pos.y;
        this.onLand(ft.to); ft.ahead = 0;
        ft.t = 0;
      }
      const swiping = this.paws.on > 0.06 ? this.feet.find((ft) => ft.fold && ft.place % 2 && Math.sign(ft.home.z - this.rest.z) === this.paws.side) ?? null : null;
      if (this.pawing && this.pawing !== swiping) { const ft = this.pawing; ft.from.copy(ft.planted); this.homeWorld(ft, ft.to).y = f.pos.y; ft.swing = 0.12; ft.t = 0; ft.ahead = 0; }
      this.pawing = swiping;
      for (const ft of this.feet) {
        if (ft === swiping) { this.swipe(ft); continue; }
        if (ft.t < 1) {
          ft.t = Math.min(1, ft.t + dt / ft.swing);
          // the body turns or slows while the foot is up: it goes on being aimed at where it will be wanted
          if (this.footing && ft.ahead && ft.t < AIMS && speed > CLOCK_MIN) ft.to.lerp(this.aim(ft, f, speed, ft.swing * (1 - ft.t), this.tmp), 1 - Math.exp(-14 * dt));
          // there it leaves the ground from still and comes to rest on it, rather than starting and stopping dead (a fight's
          // quick steps keep the plain swing: the solver alone can't follow the eased one's faster middle)
          ft.planted.lerpVectors(ft.from, ft.to, this.footing ? smooth(ft.t) : ft.t);
          ft.planted.y += (this.footing ? arc(ft.t) : Math.sin(ft.t * Math.PI)) * (ft.place % 2 ? own.liftF : own.liftH) * LIFT * h * s;
          if (ft.t >= 1) this.onStep?.(ft.planted, speed);
        }
        this.tmp.copy(ft.planted).applyMatrix4(this.inv);
        const front = ft.home.x > this.rest.x;
        if (ft.t < 1 && ft.place % 2) this.tmp.z += Math.sign(ft.home.z) * own.out * h * Math.sin(Math.PI * ft.t) ** 2;
        // rearing, the front feet come up off the ground and paw the air; a tank's slam is a stamp of them
        if (rear && front) this.tmp.y += rear * 0.16 * h;
        if (forward && front && A.stomp) this.tmp.y += wind * A.stomp * h;
        // a grab reaches the front feet out through the wind-up and rakes them back on the strike, past where a
        // plain strike's overreaching feet already stop, or the rake is lost in the leg's reach
        if (front && mo === "grab") { this.tmp.x += (wind * 0.3 - mk * 0.18) * h; this.tmp.y += wind * 0.12 * h; }
        if (front && mo === "drum") { this.tmp.x -= wk * 0.12 * h; this.tmp.y += wk * (0.12 + Math.abs(Math.sin(tick * 0.9)) * 0.1) * h; }
        this.ik.moveGoal(ft.tip, this.tmp.x, this.tmp.y, this.tmp.z);
      }
    } else {
      // in the air the legs hang at rest, trailing a touch behind the motion; a rising strike tucks them
      for (const ft of this.feet) {
        // rising off a jump the legs tuck up under the body; falling, they reach down for the ground
        const tuck = f.vel.y > 0 ? Math.min(1, f.vel.y / 6) : 0, reach = f.vel.y < 0 ? Math.min(1, -f.vel.y / 8) : 0;
        this.tmp.copy(ft.home).setY(-0.03 * h + (upward ? k * 0.08 * h : 0) + (f.flying ? 0.05 * h - Math.sin(this.stroke(tick) - 1.1) * 0.035 * F.heave * h : tuck * 0.14 * h - reach * 0.04 * h));
        this.tmp.x += (this.rest.x - ft.home.x) * tuck * 0.3;
        if (f.flying) this.tmp.x -= this.upright * 0.1 * h;   // the legs trail the lean
        // lying along the wind the legs stretch out behind, folded a little; hovering, they half hang
        if (f.flying && this.wings.length && KNEES.on) {
          const go = (0.4 + 0.6 * Math.min(1, speed / Math.max(1, f.b.topSpeed))) * (this.feet.length === 4 && ft.place % 2 ? 0.55 : 1), len = ft.reach * 0.86, a = 0.45 + 0.1 * Math.sin(this.stroke(tick) - 1.1);
          this.tmp.lerp(this.tmp2.set(ft.hip.x - Math.cos(a) * len, ft.hip.y - Math.sin(a) * len, ft.hip.z + (ft.home.z - ft.hip.z) * 0.6), go);
        }
        this.tmp2.set(f.vel.x, 0, f.vel.z).applyMatrix4(this.inv.clone().setPosition(0, 0, 0)).multiplyScalar(-0.02 * h * s);
        this.tmp.add(this.tmp2);
        this.ik.moveGoal(ft.tip, this.tmp.x, this.tmp.y, this.tmp.z);
      }
    }
    // wings beat while flying, pulled up and down at their tips, and drive a move: a slam snaps them down, a
    // rising strike or a nova flares them up and out; otherwise they hang from their bones
    const hold = this.wings.length > 0;
    if (hold !== this.wingsHeld) { for (const w of this.wings) this.ik.setPinned(w.tip, hold); this.wingsHeld = hold; }
    // the body's sway this frame (worked out below), so the wings ride it instead of stretching off it
    const bodyY = Math.sin(tick * 0.08) * 0.012 * h, airborne = !f.onGround && !hanging;
    // flying, each downstroke lifts the body and it sinks on the upstroke (the wings stroke from the shoulders, so
    // they ride it); the hanging legs trail the heave a beat late, set just above
    const heave = f.flying ? -Math.sin(this.stroke(tick)) * 0.05 * F.heave * h : 0;
    if (hold) for (const [wi, w] of this.wings.entries()) {
      // flying: a full stroke, fast and wide going down, folded in on the way up, sweeping forward with the
      // downstroke; in a jump, spread to glide with a lazy flap; on the ground, folded in and breathing
      const ph = this.stroke(tick), down = Math.sin(ph);
      let y: number, spread: number, x = 0;
      // its kind's stroke (#7352): how fast, how far the tips travel, how far the wings draw in coming up
      if (f.flying) { y = (down * 0.3 * F.sweep + 0.06) * h; spread = 1 - Math.max(0, Math.cos(ph)) * F.fold; x = -Math.cos(ph) * 0.06 * F.sweep * h; }
      else if (airborne) { y = (0.1 + Math.sin(tick * 0.14) * 0.08) * h; spread = 1.08; }
      else { y = 0.04 * h + bodyY; spread = 0.78 + Math.sin(tick * 0.05) * 0.02; }
      if (forward) y += (wind * 0.25 - k * 0.3) * h;
      if (upward) { y += k * 0.3 * h; spread += k * 0.12; }
      if (thrust) y += wind * 0.1 * h;
      if (mo === "shriek") { y += wk * 0.3 * h; spread += wk * 0.25; }
      this.tmp.set(w.rest.x + x, w.rest.y + y + heave, w.rest.z * spread);
      // in flight the wing rows from its shoulder: out to the side, up over the back and down past the belly
      const from = this.wingBones[wi]!, root = from.joints[0];
      if (this.tuck > 0.01 && root !== undefined && KNEES.on) {
        const J = this.beast.rig.joints, lift = this.stroke(tick), a = 0.2 + Math.sin(lift) * Math.min(1.05, 0.7 * (0.75 + 0.25 * F.sweep)), long = from.long * (0.97 - Math.max(0, Math.cos(lift)) * F.fold);
        this.tmp.lerp(this.tmp2.set(J[root * 3]! - (0.12 + 0.1 * Math.cos(lift)) * from.long, J[root * 3 + 1]! + Math.sin(a) * long + heave, J[root * 3 + 2]! + from.side * Math.cos(a) * long), this.tuck * (forward || upward ? 0.6 : 1));
      }
      this.ik.moveGoal(w.tip, this.tmp.x, this.tmp.y, this.tmp.z);
      // how fast the stroke goes, in heights a second, smoothed: what the membrane and the fingers answer to
      const wb = this.wingBones[wi]!;
      if (wb.y !== null && dt > 0) wb.v += ((y - wb.y) / dt / h - wb.v) * Math.min(1, dt * 14);
      wb.y = y;
    }
    // the body breathes, and bobs with each stride; a strike shifts it, the coil pulls it back and down
    const bob = grounded ? gait * G.bob * h * pace : 0;
    // follow-through: the strike snaps out past its pose and settles back onto it
    const kt = forward || thrust ? k : 0, kdt = Math.min(dt, 1 / 30);
    this.ksV += (400 * (kt - this.ks) - 2 * 0.35 * 20 * this.ksV) * kdt;
    this.ks += this.ksV * kdt;
    const past = Math.max(0, this.ks - kt) * this.strike.follow;
    let rx = (thrown.x + past * 0.18 + lunge * 0.14 + jab * 0.03 - rear * 0.06 - back * 0.08 - stunK * 0.07 - this.stagger * 0.12 * this.hit.shove - curl * 0.14 + rebound * 0.12 - this.recoil * 0.1) * h; // a hit knocks the hips back
    // contact: the bodies meet instead of passing through. Each keeps its front (snout, horns) outside the other's
    // body (taken as wide as its own); a lunge that would cross it stops there, and the stop jars the striker: a squash along
    // the blow, the same spring a hit rings. Already too close, the body leans back from the other, a little.
    let room = Infinity;
    if (look) {
      this.tmp.set(look.x, g.position.y, look.z).applyMatrix4(this.tmp3.copy(g.matrixWorld).invert());
      if (this.tmp.x > 0 && Math.abs(this.tmp.z) < this.radius * 2) {
        room = (this.tmp.x - this.radius) / s - this.front;
        const want = rx;
        rx = Math.max(Math.min(rx, room), want - 0.15 * h);
        const blocked = want > room + 0.01 * h && mk > 0.5;
        if (blocked && !this.blocked) this.joltV = Math.min(this.joltV, -6 * Math.min(1, (want - room) / (0.05 * h)));
        this.blocked = blocked;
      } else this.blocked = false;
    }
    const bounce = mo === "drum" ? Math.sin(tick * 0.9) * 0.05 * wk : 0;
    let ry = bodyY + bob + heave + (thrown.y + rear * 0.12 - lunge * 0.06 - dip - this.recoil * 0.07 * this.upright + bounce) * h;
    // the standing feet stay down: the hips sit no higher than every planted leg reaches (a bob or a sway that lifted them
    // off it stood the body on a lifted foot, or on none), lowered by up to the gait's sink of the height for it
    if (grounded && !lipped && !rear) {
      let cap = Infinity;
      for (const ft of this.feet) {
        if (ft.t < 1) continue;
        const goal = this.ik.goalPosition(ft.tip);
        if (!goal) continue;
        const dx = goal[0] - (ft.hip.x + rx), dz = goal[2] - ft.hip.z, r = ft.reach * 0.96, flat = dx * dx + dz * dz;
        if (flat < r * r) cap = Math.min(cap, goal[1] + Math.sqrt(r * r - flat) - ft.hip.y);
      }
      // eased, so a foot leaving the ground doesn't pop the hips back up in one frame
      const want = ry > cap ? Math.min(ry - cap, G.sink * h) : 0;
      this.sink += (want - this.sink) * (1 - Math.exp(-(want > this.sink ? 30 : 12) * dt));
      // in the open world the drop starts and ends as gently as it goes
      this.sunk += (this.sink - this.sunk) * (1 - Math.exp(-RIDE * dt));
      ry -= this.footing ? this.sunk : this.sink;
    } else this.sink = this.sunk = 0;
    const rz = this.footing && grounded ? sway * own.shift * h : 0;
    this.ik.moveRoot(this.rest.x + rx, this.rest.y + ry, this.rest.z + rz);
    // a foot goal the leg can't reach (the hips lunged away, rose, or dropped) comes up off the floor to the leg's
    // full stretch instead of folding the leg in half chasing it
    for (const ft of this.feet) {
      const g = this.ik.goalPosition(ft.tip);
      if (!g) continue;
      this.tmp.set(g[0] - (ft.hip.x + rx), g[1] - (ft.hip.y + ry), g[2] - ft.hip.z);
      const d = this.tmp.length(), max = ft.reach * 0.96;
      const over = ft.t >= 1 && d > max * 1.03;   // past stretching: it lifts next frame (`closeLegs` adds to this)
      ft.short = over;
      if (d > max) { this.tmp.multiplyScalar(max / d); this.ik.moveGoal(ft.tip, ft.hip.x + rx + this.tmp.x, ft.hip.y + ry + this.tmp.y, ft.hip.z + this.tmp.z); }
    }
    // the foot stays flat on its leg (#4685 round 22): with only the toe as a goal, a blow that stepped a foot back had
    // the solver stand the long flat foot on its toe and fold the shin and ankle down onto the grass, so the foot and its
    // claws lay on the ground apart from the leg. On the ground each ankle is held one rest foot-length behind its toe,
    // level with the ground (turned with the body, not leaned with it), so the leg bends at the knee instead.
    const level = grounded && !lipped;
    if (level !== this.anklesHeld) { for (const ft of this.feet) if (ft.ankle >= 0) this.ik.setPinned(ft.ankle, level); this.anklesHeld = level; }
    if (level) {
      g.getWorldQuaternion(this.gq);
      if (this.footing) this.gq.multiply(this.tilt);   // flat on the slope, not on the level
      this.tmp2.set(0, 0, 0).applyMatrix4(this.inv);
      for (const ft of this.feet) {
        if (this.pegged(ft, rx, ry)) continue;
        const goal = ft.ankle >= 0 ? this.ik.goalPosition(ft.tip) : null;
        if (!goal) continue;
        ft.roll = this.toe(ft, goal, rx, ry) * (ft.place % 2 ? own.toeF : own.toeH);
        this.tmp.copy(ft.heel).multiplyScalar(s).applyAxisAngle(ACROSS, ft.roll).applyQuaternion(this.gq).applyMatrix4(this.inv).sub(this.tmp2);
        // rolled up, the foot stands on its nose, not on the joint behind it
        const up = ft.nose * Math.sin(Math.abs(ft.roll));
        if (up) this.ik.moveGoal(ft.tip, goal[0], goal[1] + up, goal[2]);
        this.ik.moveGoal(ft.ankle, goal[0] + this.tmp.x, goal[1] + up + this.tmp.y, goal[2] + this.tmp.z);
      }
    }
    // the head rides the body and turns a little toward what it looks at, pulls back in the coil and thrusts
    // on the strike; a breath sweeps it side to side, a beam holds it with a tremor, a hit throws it back
    this.look.set(0, 0, 0);
    if (look && this.head.length) {
      this.tmp.set(look.x, look.y, look.z).applyMatrix4(this.inv).sub(this.head[0]!.rest);
      if (this.tmp.x > 0) this.look.set(0, Math.max(-1, Math.min(1, this.tmp.y / (this.tmp.length() || 1))), Math.max(-1, Math.min(1, this.tmp.z / (this.tmp.length() || 1)))).multiplyScalar(0.08 * h);
    }
    if (this.eyes) {
      // the eyes get there before the head does, and never sit quite still: a small dart to a new spot every second or so
      const spot = Math.floor(tick / 70), dart = (k: number) => Math.sin(spot * k) * 0.09;
      const G = this.eyes.uGaze.value, turn = 1 - Math.exp(-22 * dt);
      G.x += (THREE.MathUtils.clamp((this.look.z / (0.08 * h)) * 0.6, -0.34, 0.34) + dart(12.9) - G.x) * turn;
      G.y += (THREE.MathUtils.clamp((this.look.y / (0.08 * h)) * 0.4, -0.2, 0.2) + dart(78.2) * 0.6 - G.y) * turn;
      // narrowed to aim, screwed up when hurt, wide as it strikes
      this.eyes.uShut.value = Math.max(shut, stunK * 0.8, wind * 0.45, f.state === "guard" ? 0.35 : 0) - 0.18 * mk;
    }
    this.look.x += thrown.headX * h; this.look.y += thrown.headY * h; this.look.z += thrown.headZ * h;
    this.look.x += (past * 0.3 + lunge * 0.12 + jab * 0.1 + rear * 0.04 - back * 0.08 - stunK * 0.06 + curl * 0.16 - this.snap * 0.3) * h;
    this.look.y += (this.snap * 0.14 - curl * 0.12 + rebound * 0.25) * h;
    this.look.y += (rear * 0.08 - lunge * 0.04 + (upward && !grounded ? k * 0.1 : 0) + stunK * 0.08 - (f.state === "guard" ? 0.06 : 0)) * h;
    if (pose?.fx === "breath" && pose.k > 0) this.look.z += Math.sin(tick * 0.45) * 0.1 * pose.k * h;
    if (pose?.fx === "beam" && pose.k > 0) this.look.z += Math.sin(tick * 2.1) * 0.012 * h;
    if (mo === "grab") { this.look.x += (wind * 0.2 - mk * 0.1) * h; this.look.y -= wind * 0.05 * h; }
    if (mo === "shriek") { this.look.x -= wk * 0.1 * h; this.look.y += wk * 0.22 * h; }
    if (mo === "roll") this.look.y -= mk * 0.08 * h;
    // held at the top of the coil, the head quivers: the strike is loaded
    if (wind > 0.6) this.look.z += Math.sin(tick * 2.3) * 0.014 * h * (wind - 0.6) * 2.5;
    // the head's thrust stops at the contact line too, past whatever the hips already took of it
    if (room < Infinity) this.look.x = Math.min(this.look.x, Math.max(0, room - rx));
    // (on a clock of its own: read off `tick` at a rate that changes with the speed, its phase leapt with every change)
    this.snakeT = (this.snakeT + dt * 60 * (0.11 + run * 0.08)) % (Math.PI * 2);
    // moving, the body swings side to side through the stride: head one way, tail the other
    const snake = !grounded ? 0 : C ? Math.sin(this.crawlT * Math.PI * 2 + 1.2) * crawling * (C.wave / 0.07) : (reach === null ? Math.sin(this.snakeT) : -reach) * Math.min(1, speed / 2);
    // the head steadies against the stride, and standing it glances about now and then
    this.look.y -= bob * 0.6;
    if (grounded && !pose && f.state === "free") { this.look.z += Math.sin(tick * 0.019) * Math.sin(tick * 0.007) * 0.06 * h * (1 - run); this.look.y += Math.sin(tick * 0.027) * 0.015 * h; }
    this.head.forEach((t, i) => {
      // the tips of a many-headed beast swing apart and together
      const shake = mo === "shake" ? Math.sin(tick * 0.7) * t.side * 0.3 * wk * h : 0;
      // the look and the stride's sway go through a spring, so an idle glance reaches the solver smoothly; a
      // shake is the move itself, a deliberate fast swing, and stays raw
      const sf = this.soft;
      this.sec.follow(i, this.look.x, this.look.y, this.look.z + snake * 0.05 * h, dt, h, sf);
      // the recoil's head whip goes straight to the solver, past the look's spring, so it lands with the blow
      const rh = this.recoil * h;
      this.ik.moveGoal(t.tip, t.rest.x + rx + sf.x - rh * 0.14, t.rest.y + ry + sf.y + rh * 0.08, t.rest.z + sf.z + shake + this.recoilSide * rh * 0.14);
    });
    // the tail is dragged: a point in the world that eases toward where the tail rests, held within reach;
    // a swinging move coils it to one side and whips it across, a wave slaps it down
    const tl = this.tail;
    if (tl) {
      this.tmp.copy(tl.rest).applyMatrix4(this.inner.matrixWorld);
      if (!this.tailSet) { tl.lag.copy(this.tmp); this.tailSet = true; }
      tl.lag.lerp(this.tmp, 1 - Math.exp(-6 * dt));
      this.tmp.copy(tl.lag).applyMatrix4(this.inv).sub(tl.rest);
      if (this.tmp.length() > 0.18 * h) this.tmp.setLength(0.18 * h);
      this.tmp.x += curl * 0.14 * h; this.tmp.y += (rebound * 0.2 - curl * 0.08) * h;
      if (forward) { this.tmp.z += (wind * 0.12 - k * 0.12) * h; if (pose?.fx === "wave") this.tmp.y -= k * 0.1 * h; }
      // a volley rears the tail up over the back through the wind-up, then flicks it forward on the strike
      if (mo === "volley") { this.tmp.y += (wind * 0.5 - mk * 0.15) * h; this.tmp.x += (wind * 0.25 + mk * (0.2 + Math.sin(tick * 1.6) * 0.1)) * h; }
      // follow-through (#7291): against the wind-up the tail swings across and lifts (the counterweight), then whips back
      // through the strike past rest and swings home on a loose spring
      const tk = 90, tdt = Math.min(dt, 1 / 30);
      this.tailV += (tk * ((forward || thrust ? mk : 0) - wind - this.tailS) - 2 * 0.22 * Math.sqrt(tk) * this.tailV) * tdt;
      this.tailS += this.tailV * tdt;
      this.tmp.z -= this.tailS * this.strike.tail * h; this.tmp.y += wind * this.strike.tail * 0.5 * h;
      // a run counterweights the tail up a little and swings it opposite the head, so the spine snakes
      // the tail's tip lags and overshoots the goal on a spring of its own
      const sf = this.soft;
      this.sec.follow(this.head.length, this.tmp.x, this.tmp.y + run * 0.04 * h, this.tmp.z - snake * 0.09 * h, dt, h, sf, 0.5);
      this.ik.moveGoal(tl.tip, tl.rest.x + rx + sf.x, tl.rest.y + ry + sf.y, tl.rest.z + sf.z);
    }
    // still and walking, a heavily damped solve keeps a many-headed beast's tips from shivering; an attack's fast
    // swing needs the light one to reach its goals (packages/rig ik.ts DAMP)
    // its own blow is solved as steadily, in twice the passes: on the light one the planted feet were flung a third of the
    // body's height off their spots
    this.ik.solve(blow ? this.ikIterations * 2 : this.ikIterations, plain ? DAMP.strike : DAMP.settle);
    // how far the posed body reaches into the other's (its radius about where it stands), along the line between them:
    // standing close and coiling, a long body's snout and shoulders went into the other (#5185 round 13), so the whole
    // body gives ground by that much (eased, from next frame). Held while a strike is live, so a blow still lands on the hide.
    const ux = look ? look.x - g.position.x : 0, uz = look ? look.z - g.position.z : 0, ud = Math.hypot(ux, uz);
    const meet = !!look && grounded && !hanging && !off && ud > 0.01 && ud < (foeRadius ?? this.radius) + 2 * this.radius;
    let into = -Infinity;
    for (let j = 0; j < this.bones.length; j++) {
      this.m.fromArray(this.ik.matrixWorld(j) as number[]);
      if (meet) {
        this.tmp.setFromMatrixPosition(this.m).applyMatrix4(this.inner.matrixWorld);
        into = Math.max(into, ((this.tmp.x - g.position.x) * ux + (this.tmp.z - g.position.z) * uz) / ud - (ud - (foeRadius ?? this.radius)));
      }
      const p = this.ik.parents[j]!;
      if (p >= 0) this.m.premultiply(this.pm.fromArray(this.ik.matrixWorld(p) as number[]).invert());
      this.m.decompose(this.bones[j]!.position, this.bones[j]!.quaternion, this.bones[j]!.scale);
      if (this.footing && this.girdle.has(j)) untwist(this.bones[j]!.quaternion);
    }
    // through a move it only gives more (a coil that leaves room doesn't step back in before the strike)
    const giveTo = !meet ? 0 : pose && pose.k > 0 ? this.give : Math.min(GIVE.most * this.radius, Math.max(pose ? this.give : 0, this.give + into));
    this.give += (giveTo - this.give) * (1 - Math.exp(-GIVE.rate * dt));
    if (this.give < 1e-4) this.give = 0;
    if (this.footing) this.settle(dt, f.flying, rx, ry, rz);
    if (this.footing) { this.offFloor(this.footing, dt, lipped || up < -0.2 || !over); this.closeLegs(level, dt); }
    else if (this.anklesHeld) this.levelFeet();
    this.flexWings(grounded);
    this.tuck += ((f.flying && !hanging ? 1 : 0) - this.tuck) * (1 - Math.exp(-5 * dt));
    // rolling, the ring closes to the way it was built: no looking about, no trailing tail
    if (this.hoop && this.hoop.on > 1e-3) for (const b of this.bones) b.quaternion.slerp(this.q.identity(), this.hoop.on);
    if (this.wave && grounded) this.runWave(this.wave, tick, crawling, this.beast.sheet.height);
    this.swingLimbs(dt);
    if (KNEES.on && !lipped && this.footing) for (const line of this.hangs) this.layTail(this.footing, line);
    this.sec.settle();
    this.swayLoose(dt);
    // a limb on the ground bears weight; the body strains into a blow, braces in a guard, and shakes as one lands
    this.muscles.step(dt, this.bones, (part) => (level && this.feet.some((ft) => ft.t >= 1 && solidFor(this.beast).part[ft.tip] === part) ? 1 : 0), Math.max(wind, mk, f.state === "guard" ? 0.6 : 0), Math.abs(this.jolt));
  }

  /** A tail is solid, and so is an arm: where the pose would put it through the ground it bends to lie along it, from the root out. */
  private layTail(F: Footing, line: Puppet["hangs"][number]) {
    const at = this.tmp, next = this.tmp2, turn = this.tmp4, s = this.scale, q = this.q, qw = this.qw;
    this.bones[line[0]!.j]!.updateWorldMatrix(true, true);
    for (const l of line) this.bones[l.j]!.matrixWorld.decompose(at, l.way, next);
    let bent = false;
    for (const l of line) {
      const { j, to, thick, way } = l;
      const bone = this.bones[j]!, kid = this.bones[to]!;
      // past a bend each bone still points the way the pose had it, or the tail would curl up off the ground behind it
      if (bent) { bone.parent!.getWorldQuaternion(qw); bone.quaternion.copy(qw.invert().multiply(way)); bone.updateWorldMatrix(false, false); }
      // twice over: a body squashed by its landing is not quite as long after the turn as it was before
      for (let pass = 0; pass < 2; pass++) {
        at.setFromMatrixPosition(bone.matrixWorld); next.copy(kid.position).applyMatrix4(bone.matrixWorld);
        const low = F.at(next.x, next.z) + thick * s;
        if (next.y >= low - 1e-4) break;
        next.sub(at);
        const long = next.length(), flat = Math.hypot(next.x, next.z);
        if (long < 1e-5 || flat < 1e-5) break;
        const by = Math.asin(Math.max(-1, Math.min(LAID.climb, (low - at.y) / long))) - Math.atan2(next.y, flat);
        if (by <= 0) break;
        // about the level line across it, seen from inside the bone
        turn.set(-next.z / flat, 0, next.x / flat).applyQuaternion(bone.getWorldQuaternion(qw).invert());
        bone.quaternion.multiply(q.setFromAxisAngle(turn, by));
        bone.updateWorldMatrix(false, false); bent = true;
      }
      // laid along the ground or let go of it a bone turns over a few frames: one near upright flipped from one way of lying to the other
      const was = l.was ??= bone.quaternion.clone(), by = was.angleTo(bone.quaternion);
      l.laid = this.feet.length === 2 && this.upright > 0.5 && (this.knocked || this.stagger > 0.02 || (l.laid && by > LAID.quick));
      if (l.laid && by > LAID.quick) { bone.quaternion.copy(was.slerp(bone.quaternion, LAID.quick / by)); bone.updateWorldMatrix(false, false); }
      was.copy(bone.quaternion);
    }
  }

  /** The paw's way through a swipe: drawn up and out beside the shoulder, round wide, and across in front of the chest. */
  private swipe(ft: Foot) {
    const { on, k } = this.paws, side = Math.sign(ft.home.z - this.rest.z) || 1, r = ft.reach, goal = this.tmp, home = this.tmp2;
    goal.set(ft.hip.x + r * (-0.1 + 1.05 * k), ft.hip.y + r * (-0.4 + 0.35 * k), ft.hip.z + side * r * (0.45 - 0.7 * k + 0.35 * Math.sin(Math.PI * k)));
    this.homeWorld(ft, home).applyMatrix4(this.inv);
    goal.lerp(home, 1 - Math.min(1, on * 1.15));
    ft.t = 0.5; ft.ahead = 0; ft.short = false;
    this.ik.moveGoal(ft.tip, goal.x, goal.y, goal.z);
    ft.planted.copy(goal).applyMatrix4(this.inner.matrixWorld);
  }
  /** Where a foot digs in to stop the body: ahead of home the way it is going, by how fast. */
  private skid(ft: Foot, f: Fighter, out: THREE.Vector3) {
    return this.homeWorld(ft, out).add(this.tmp.set(f.vel.x, 0, f.vel.z).multiplyScalar(HOP.skid).clampLength(0, HOP.ahead * this.tall));
  }
  private skidding = false;
  /** The dodge it is in, if any: which way it goes in its own frame, and how far through. */
  private stepHop(f: Fighter, dt: number, grounded: boolean, speed: number): Hop | null {
    const dashing = f.state === "dash" && grounded;
    if (dashing && !this.dashed && speed > 0.1) {
      const c = Math.cos(f.yaw), n = Math.sin(f.yaw);
      this.hopDir.set((f.vel.x * c + f.vel.z * n) / speed, (f.vel.z * c - f.vel.x * n) / speed);
      this.hopT = 0;
    }
    this.dashed = dashing;
    if (this.hopT < 0) return null;
    this.hopT += dt * 60;
    // over when it has settled, or when something else has the body: a swing, a blow, a jump
    if (this.hopT > HOP.long + HOP.settle || !grounded || (f.state !== "dash" && f.state !== "free")) { this.hopT = -1; return null; }
    return hopAt(this.hopWay, this.hopT, this.hopDir.x, this.hopDir.y);
  }
  private readonly hopWay: HopWay;
  private readonly hopDir = new THREE.Vector2();
  private hopT = -1;
  private dashed = false;

  /** The loose cards and spikes trail their bones (loose.ts): each bone's spring reads where the bone is in the world now. */
  private swayLoose(dt: number) {
    const lag = this.loose;
    if (!lag) return;
    this.looseClock += Math.min(dt, 1 / 30);
    this.group.updateMatrixWorld(true);
    const inv = this.inv.copy(this.inner.matrixWorld).invert(), bones = this.bones;
    lag.step(dt, (j, out) => out.setFromMatrixPosition(bones[j]!.matrixWorld), inv, this.beast.sheet.height * this.scale, this.looseClock);
  }

  /** A hoop rolls by just the ground it covers, about its own middle, and leans into a turn; slowing down or striking, it rolls on upright. */
  private rollHoop(H: { turned: number; on: number; mid: number }, f: Fighter, dt: number, speed: number) {
    const s = this.scale, full = Math.PI * 2, wide = this.beast.sheet.height * s / 2, ahead = f.vel.x * Math.cos(f.yaw) + f.vel.z * Math.sin(f.yaw), go = f.onGround && f.state === "free" && speed > 0.6 * wide;
    H.on += ((go ? 1 : 0) - H.on) * (1 - Math.exp(-6 * dt));
    if (go) H.turned += (ahead * dt) / wide;
    else { const home = Math.round(H.turned / full) * full; H.turned += (home - H.turned) * (1 - Math.exp(-9 * dt)); }
    H.turned %= full;
    const at = this.pivot.position, r = this.pivot.rotation, mid = H.mid * s;
    r.z = r.z * (1 - H.on) - H.turned;
    r.x += Math.max(-0.35, Math.min(0.35, (f.vel.z * Math.cos(f.yaw) - f.vel.x * Math.sin(f.yaw)) * 0.05)) * H.on;
    // the pivot is at the hips, low on the ring: carry it round the middle
    at.copy(this.rest).multiplyScalar(s); at.x += Math.sin(-H.turned) * mid; at.y += mid - Math.cos(H.turned) * mid;
  }
  /** Run a wave down a legless body's bones from the head to the tail, by the ground it covers; at rest it squirms, slowly. */
  private runWave(W: { yaw: number; hump: number; waves: number }, tick: number, going: number, tall: number) {
    const axis = this.tmp, still = Math.sin(tick * 0.02) * 0.5;
    this.spine.forEach(({ j, at }) => {
      const ph = Math.PI * 2 * (this.crawlT - at * W.waves), slow = tick * 0.035 - at * 5;
      // a neck held up off the ground sways less than the body on it, and the head end least, so it keeps its eyes ahead
      const low = 1 - 0.45 * Math.min(1, Math.max(0, this.beast.rig.joints[j * 3 + 1]! / tall - 0.25) / 0.35), hold = low * Math.min(1, 0.35 + at);
      const yaw = (Math.sin(ph) * going + (Math.sin(slow) * 0.22 + still * 0.05) * (1 - going)) * W.yaw * hold;
      const hump = (Math.sin(ph) * going + Math.sin(slow) * 0.18 * (1 - going)) * W.hump * hold;
      this.m.fromArray(this.ik.matrixWorld(j) as number[]);
      this.qw.setFromRotationMatrix(this.m).invert();
      const bone = this.bones[j]!.quaternion;
      bone.multiply(this.q.setFromAxisAngle(axis.set(0, 1, 0).applyQuaternion(this.qw), yaw)).multiply(this.q.setFromAxisAngle(axis.set(0, 0, 1).applyQuaternion(this.qw), hump));
    });
  }

  /** The limbs that hang trail the body, on top of what the IK did (like the wings' flex, so they never pull the
   * spine): where the solved pose carries each tip is chased by a spring driven by the body's acceleration, and the
   * limb's top bone turns toward where the spring holds the tip, at most LIMB_SWING. A turn swings the arms out, a
   * lunge leaves them behind and they whip through, a hit flails them, a stop rocks them forward and back. */
  private swingLimbs(dt: number) {
    const w = this.inner.matrixWorld, top = this.tmp, tip = this.tmp2, to = this.tmp4, sf = this.soft, G = this.gait;
    this.limbs.forEach((l, i) => {
      top.fromArray(this.ik.worldPosition(l.top)).applyMatrix4(w);
      tip.fromArray(this.ik.worldPosition(l.tip)).applyMatrix4(w);
      const arm = this.armSide[i]!, hose = arm ? G.hose : 0;
      this.sec.hang(i, tip.x, tip.y, tip.z, dt, sf, LIMB_SOFT[this.archetype] * (1 - (1 - HOSE.soft) * hose));
      // the arm and where it trails to, as directions in the model's own space (its scale is uniform)
      to.set(tip.x + sf.x, tip.y + sf.y, tip.z + sf.z).sub(top).transformDirection(this.inv);
      tip.sub(top).transformDirection(this.inv);
      // flying, an arm sweeps back along the flank (down and back in the body's own frame, a little out from it),
      // so it trails the lean instead of hanging straight down under a chest-down body
      const side = this.armSide[i]!, tk = side ? this.tuck * FLY_TUCK.amount : 0;
      if (tk > 0.001) to.lerp(this.trail.set(FLY_TUCK.back, FLY_TUCK.down, side * FLY_TUCK.out).normalize(), tk).normalize();
      // walking, an arm is drawn toward the ground ahead, the knuckles down, swinging forward with the far leg's step and
      // back with its own: aimed `reach` ahead of straight down (the body faces +x), whatever way the model holds it at rest
      const lag = hose ? tip.angleTo(to) : 0;   // how far the spring alone trails the arm: all a hose curls by
      const pull = side && G.reach ? this.walk * ARM_PULL : 0;
      if (pull > 1e-4) {
        const r = G.reach + G.arms * this.sway * side, len = to.length();
        to.lerp(this.trail.set(Math.sin(r), -Math.cos(r), side * 0.15).normalize().multiplyScalar(len), pull);
      }
      // throwing, the arm loops up behind the shoulder through the wind-up and whips through on the strike
      const thr = i === this.thrower ? Math.max(this.throwWind, this.throwK) : 0;
      if (thr > 1e-4) {
        const T = THROW, k = this.throwK / thr, len = to.length();
        this.trail.set(T.back[0] + (T.through[0] - T.back[0]) * k, T.back[1] + (T.through[1] - T.back[1]) * k, side * (T.back[2] + (T.through[2] - T.back[2]) * k));
        to.lerp(this.trail.normalize().multiplyScalar(len), thr);
      }
      const hits = this.arms.of(i), thrown = this.arms.k;
      let angle = Math.min(LIMB_SWING * (1 + HOSE.swing * hose) + tk * FLY_TUCK.reach + pull * Math.PI / 2 + thr * THROW.swing, tip.angleTo(to));
      // turn about the axis between them, seen from inside the top bone
      top.crossVectors(tip, to).normalize();
      const was = this.swung[i]!;
      if (hits < 1e-3 && thr < 1e-4) {
        const step = top.multiplyScalar(angle).sub(was), most = LIMB_QUICK * Math.max(1, dt * 60);
        if (step.length() > most) step.setLength(most);
        angle = was.add(step).length();
        if (angle < 1e-4) return;
        top.copy(was).divideScalar(angle);
      }
      if (hits > 1e-3) {
        // a blow takes the arm out past its own shoulder and on from there: straight from hanging to overhead, which way
        // round is shortest flips as it goes by, and the arm span about in a frame
        const { back, through } = this.arms.blow, at = (n: 0 | 1 | 2) => back[n] + (through[n] - back[n]) * thrown, [turn, on, off] = this.fq, [out, way] = this.fv;
        off.setFromAxisAngle(top, angle);
        out.set(0, 0, side); way.set(at(0), at(1), side * at(2)).normalize();
        off.slerp(turn.setFromUnitVectors(out, way).multiply(on.setFromUnitVectors(tip.normalize(), out)), hits);
        if (off.w < 0) off.set(-off.x, -off.y, -off.z, -off.w);
        const sin = Math.hypot(off.x, off.y, off.z);
        if (sin < 1e-5) return;
        angle = 2 * Math.atan2(sin, off.w); top.set(off.x, off.y, off.z).divideScalar(sin);
      }
      was.copy(top).multiplyScalar(angle);
      this.m.fromArray(this.ik.matrixWorld(l.top) as number[]);
      top.applyQuaternion(this.qw.setFromRotationMatrix(this.m).invert());
      this.bones[l.top]!.quaternion.multiply(this.q.setFromAxisAngle(top, angle));
      // drawn back the elbow folds, and it whips straight as the blow goes out
      if (hits > 1e-3 && this.hose[i]!.length) { const j = this.hose[i]![0]!; this.trail.copy(top).applyQuaternion(this.qw.invert()); this.m.fromArray(this.ik.matrixWorld(j) as number[]); this.bones[j]!.quaternion.multiply(this.q.setFromAxisAngle(top.copy(this.trail).applyQuaternion(this.qw.setFromRotationMatrix(this.m).invert()), Math.min(angle, 1.4) * 0.6 * hits * (1 - thrown))); }
      if (hose < 1e-3) return;
      // a rubber hose: each bone below takes part of the swing again about the same axis (which the turns above leave
      // where it is), so the arm bends along its length behind the shoulder, the hand trailing furthest
      this.trail.copy(top).applyQuaternion(this.qw.invert());   // the axis back in the model's own frame
      for (const j of this.hose[i]!) {
        this.m.fromArray(this.ik.matrixWorld(j) as number[]);
        top.copy(this.trail).applyQuaternion(this.qw.setFromRotationMatrix(this.m).invert());
        this.bones[j]!.quaternion.multiply(this.q.setFromAxisAngle(top, ((Math.min(lag, angle) * HOSE.curl + thr * angle * THROW.curl) * hose) / this.hose[i]!.length));
      }
    });
  }

  /** The membrane and the fingers, on top of what the IK did (the IK only places a wing's tip). On a downstroke
   * the air lifts the trailing edge, so the wing twists about its span, more toward the tip, and the outer bones
   * lag above the inner ones; on the upstroke they trail below and the edge feathers the other way. Folded on the
   * ground, the membrane sags under its own weight and the fingers curl in; a hit shakes them. */
  private flexWings(grounded: boolean) {
    const q = this.q, axis = this.tmp, xw = this.tmp2;
    for (const wb of this.wingBones) {
      const s = Math.max(-1.3, Math.min(1.3, wb.v / 4));
      const lift = Math.max(0, -s) * 0.6 - Math.max(0, s) * 0.2;
      const droop = (grounded ? 0.16 : 0.05) + s * 0.4 + this.jolt * 0.8;
      for (let i = 0; i < wb.joints.length; i++) {
        const j = wb.joints[i]!, bone = this.bones[j]!, o = wb.out[i]!;
        const child = this.bones[wb.joints[i + 1] ?? wb.tip]!;
        // twist about the bone's own span, toward its child
        axis.copy(child.position).normalize();
        bone.quaternion.multiply(q.setFromAxisAngle(axis, -lift * wb.side * 0.9 * o));
        // bend about the body's long axis (the model's x), seen from inside this bone
        this.m.fromArray(this.ik.matrixWorld(j) as number[]);
        this.qw.setFromRotationMatrix(this.m).invert();
        xw.set(1, 0, 0).applyQuaternion(this.qw);
        bone.quaternion.multiply(q.setFromAxisAngle(xw, droop * wb.side * 0.8 * o));
      }
    }
  }

  /** How far a foot is tipped onto its toe now, in the open world: through its swing, and behind the body as far as it takes
   *  for the leg to reach the ankle (the heel comes up and the foot rolls off its toe, as a walker's does). `hx`, `hy`: the
   *  hips' shift this frame. */
  private toe(ft: Foot, goal: readonly number[], hx: number, hy: number) {
    if (!this.footing) return 0;
    const swing = ft.t < 1 ? TOE_DOWN * arc(ft.t) : 0, max = (ft.reach - ft.heel.length()) * 0.97, x = goal[0]! - ft.hip.x - hx, y = goal[1]! - ft.hip.y - hy, z = goal[2]! + ft.heel.z - ft.hip.z;
    const out = Math.abs(ft.heel.x), side = ft.back;
    const far = (a: number) => Math.hypot(x + side * (out * Math.cos(a) - ft.heel.y * Math.sin(a)), y + ft.heel.y * Math.cos(a) + (out + ft.nose) * Math.sin(a), z) > max;
    if (x * side < 0 || !far(swing)) return side * swing;
    let lo = swing, hi = ROLL_OFF;
    for (let i = 0; i < 10; i++) { const a = (lo + hi) / 2; if (far(a)) lo = a; else hi = a; }
    // it comes on as the foot passes the hip, not all at once
    return side * (swing + (hi - swing) * smooth(Math.min(1, Math.abs(x) / (0.12 * this.beast.sheet.height))));
  }

  /** Bend the back between the legs less (`stiffen`). What else hangs from it, a wing, the neck, the tail, goes on pointing where the solver had it. */
  private stiffBack(most: number) {
    this.bones.forEach(({ quaternion: q }, j) => {
      const on = this.stiffened.get(this.ik.parents[j]!), own = this.girdle.has(j);
      if (!on && !own) return;
      if (!own) { q.premultiply(on!); return; }
      const was = this.q.copy(q);
      stiffen(q, most);
      // `off`: from how this bone lies now back to how the solver had it
      const off = this.stiffened.get(j) ?? new THREE.Quaternion(); this.stiffened.set(j, off);
      off.copy(q).invert(); if (on) off.multiply(on); off.multiply(was);
    });
  }
  /** Finish the solver's answer (#8226). It weighs every goal against the others, so the hips sit a little off theirs and
   *  the joints shiver as it changes its mind: put the hips exactly on their goal and ease each joint's turn after it. */
  private settle(dt: number, flying: boolean, rx: number, ry: number, rz: number) {
    const k = this.easedSet ? 1 - Math.exp(-(flying ? FOLLOW.fly : FOLLOW.walk) * dt) : 1, q = this.q;
    this.easedSet = true;
    if (this.stout) this.stiffBack(this.stout.back);
    this.bones.forEach((bone, j) => {
      for (const e of this.eased) { q.fromArray(e, j * 4); if (k < 1) bone.quaternion.copy(q.slerp(bone.quaternion, k)); bone.quaternion.toArray(e, j * 4); }
    });
    this.bones[0]!.position.set(this.rest.x + rx, this.rest.y + ry, this.rest.z + rz);
  }

  /** Bend each leg so its foot is exactly on its spot (leg.ts), flat on the ground when it stands on it (`level`), in the model's space. */
  private closeLegs(level: boolean, dt: number) {
    const [ground, at, inv] = this.fq, [end, y, spot] = this.fv, h = this.beast.sheet.height, bones = this.bones, parents = this.ik.parents;
    this.inner.getWorldQuaternion(ground).invert().multiply(this.gq);
    for (const ft of this.feet) {
      const last = ft.ankle < 0 ? ft.tip : ft.ankle, goal = ft.peg ? null : this.ik.goalPosition(level ? last : ft.tip);
      if (level ? !goal && !ft.peg : !goal || !ft.fold) continue;
      // where the leg hangs from: down the body from the root
      const over: number[] = [];
      for (let j = parents[ft.chain[0] ?? last]!; j >= 0; j = parents[j]!) over.unshift(j);
      const base = this.tmp.set(0, 0, 0), baseQ = this.q.identity();
      for (const j of over) { base.add(this.tmp2.copy(bones[j]!.position).applyQuaternion(baseQ)); baseQ.multiply(bones[j]!.quaternion); }
      if (ft.peg) { this.swingPeg(ft, ft.peg, last, base, baseQ, ground); continue; }
      if (goal) spot.fromArray(goal);
      // off the ground a foot hangs from its ankle, the toe a little down
      if (!level && ft.ankle >= 0) spot.add(this.tmp4.copy(ft.heel).applyAxisAngle(ACROSS, ft.back * DANGLE));
      const side = Math.sign(ft.home.z - this.rest.z) || 1, C = this.clear;
      // a foot on its way through the air goes round the body, not through it
      if (ft.fold && (!level || ft.t < 1)) for (let n = 0; n < 2; n++) if (C.push(last, spot, side, level, this.tmp4)) spot.add(this.tmp4);
      if (!level) spot.addScaledVector(this.up, Math.max(0, this.floor + 0.02 * h - spot.dot(this.up)));
      at.copy(baseQ);
      end.copy(bones[ft.fold ? ft.chain[0]! : last]!.position).applyQuaternion(baseQ).add(base);
      if (ft.fold) {
        bend(ft.fold, y.copy(spot).sub(end).applyQuaternion(inv.copy(baseQ).invert()), (j) => bones[j]!.quaternion);
        this.splay(ft, ft.fold, end, baseQ, side, dt);
        if (level && ft.hock) this.shank(ft, ft.fold, ft.hock, end, spot, baseQ);
        const quick = this.stout ? STOUT_QUICK : QUICK, most = (level && ft.t >= 1 ? quick.down : quick.up) * Math.max(1, dt * 60);
        ft.chain.forEach((j, i) => { const q = bones[j]!.quaternion, was = ft.was[i] ??= q.clone(), by = was.angleTo(q); if (by > most) q.copy(was.slerp(q, most / by)); was.copy(q); });
        ft.fold.way.forEach((w, i) => { at.multiply(bones[ft.chain[i]!]!.quaternion); end.add(this.tmp4.copy(w).applyQuaternion(at)); });
      }
      y.copy(spot).sub(end);
      // what the joints can't give (a rig whose leg has one, or none of its own) the last bone does, up to `GIVES`
      ft.short ||= ft.t >= 1 && y.length() > GIVES * h;
      if (y.length() > GIVES * h) y.setLength(GIVES * h);
      if (ft.fold) bones[last]!.position.copy(ft.fold.way[ft.fold.way.length - 1]!);
      bones[last]!.position.add(y.applyQuaternion(inv.copy(at).invert()));
      if (ft.ankle < 0) { at.invert(); if (level) bones[ft.tip]!.quaternion.copy(at).multiply(ground); this.sole(ft, bones[ft.tip]!, at, dt); continue; }
      // the foot lies as the ground does, tipped by its swing; the toe hangs off it as built
      at.invert();
      bones[ft.ankle]!.quaternion.copy(at); if (level) bones[ft.ankle]!.quaternion.multiply(ground);
      bones[ft.ankle]!.quaternion.multiply(inv.setFromAxisAngle(ACROSS, level ? ft.roll : ft.back * DANGLE)); this.sole(ft, bones[ft.ankle]!, at, dt);
      bones[ft.tip]!.position.copy(ft.heel).negate(); bones[ft.tip]!.quaternion.identity();
    }
  }
  /** A blow that lifts it off its feet and drops it again turns each foot level over a few frames, not in one. `at`: undoes the leg above it. */
  private sole(ft: Foot, bone: THREE.Bone, at: THREE.Quaternion, dt: number) {
    const now = this.sq.copy(at).invert().multiply(bone.quaternion), was = ft.sole ??= now.clone(), by = was.angleTo(now), most = SOLE * Math.max(1, dt * 60);
    ft.laying = this.knocked || (ft.laying && by > most);
    if (ft.laying && by > most) { now.copy(was.slerp(now, most / by)); bone.quaternion.copy(at).multiply(now); }
    was.copy(now);
  }
  /** Folded deep, a shank leans only so far: the hock stays up over the toes and the knee takes the rest. */
  private shank(ft: Foot, fold: Fold, hock: NonNullable<Foot["hock"]>, hip: THREE.Vector3, spot: THREE.Vector3, baseQ: THREE.Quaternion) {
    const [shin, axis] = this.sv, q = this.sq, last = fold.way[fold.way.length - 1]!, bones = this.bones, ankle = ft.chain[ft.chain.length - 1]!;
    q.copy(baseQ);
    for (const j of ft.chain) q.multiply(bones[j]!.quaternion);
    shin.copy(last).negate().applyQuaternion(q);
    const lean = shin.angleTo(this.up);
    if (lean <= hock.lean) return;
    axis.crossVectors(shin, this.up).normalize();
    shin.applyAxisAngle(axis, lean - hock.lean);
    // turned up by just that much from how the fold left it, so it doesn't twist as the limit comes on
    const turned = this.sq2.setFromAxisAngle(axis, lean - hock.lean).multiply(q);
    q.copy(baseQ).invert();
    bend(hock.upper, axis.copy(spot).add(shin).sub(hip).applyQuaternion(q), (j) => bones[j]!.quaternion);
    q.copy(baseQ);
    for (const j of hock.upper.bones) q.multiply(bones[j]!.quaternion);
    bones[ankle]!.quaternion.copy(q.invert()).multiply(turned);
  }
  /** Swing the knee out about the line from hip to foot, until the body has room beside it: the foot stays where it is. */
  private splay(ft: Foot, fold: Fold, hip: THREE.Vector3, baseQ: THREE.Quaternion, side: number, dt: number) {
    if (fold.way.length < 2) return;
    const [at, step, line, off, push] = this.sv, q = this.sq, first = this.bones[ft.chain[0]!]!.quaternion;
    q.copy(baseQ); at.copy(hip); line.set(0, 0, 0);
    fold.way.forEach((w, i) => { q.multiply(this.bones[ft.chain[i]!]!.quaternion); line.add(step.copy(w).applyQuaternion(q)); });
    const long = line.length();
    if (long < 1e-6) return;
    line.divideScalar(long);
    q.copy(baseQ);
    let most = 0, way = 1;
    for (let i = 0; i < fold.way.length - 1; i++) {
      q.multiply(this.bones[ft.chain[i]!]!.quaternion); at.add(step.copy(fold.way[i]!).applyQuaternion(q));
      const deep = this.clear.push(ft.chain[i + 1]!, at, side, true, push);
      off.copy(at).sub(hip).addScaledVector(line, -off.dot(line));
      if (deep > most) { most = deep; way = step.copy(line).cross(off).z * side < 0 ? -1 : 1; }
    }
    const want = way * Math.min(SPLAY.most, most / (SPLAY.arm * ft.reach));
    ft.splay += (want - ft.splay) * (1 - Math.exp(-SPLAY.rate * dt));
    if (Math.abs(ft.splay) < 1e-3) return;
    // about that line, seen from the bone the hip hangs on
    first.premultiply(this.sq2.setFromAxisAngle(line.applyQuaternion(q.copy(baseQ).invert()), ft.splay));
  }
  private readonly sv = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  private readonly sq = new THREE.Quaternion();
  private readonly sq2 = new THREE.Quaternion();

  /** The floor holds the body up: folded over a blow or squashed by a landing, its chest and chin rest on it rather than go through. */
  private offFloor(F: Footing, dt: number, none: boolean) {
    const C = this.clear, root = this.bones[0]!, at = this.group.position;
    C.place(this.bones);
    this.floor = -Infinity;
    if (none) { this.held = 0; return; }
    // up, and how high the floor is, in the model's own space
    const up = this.up.set(0, 1, 0).transformDirection(this.inv);
    this.floor = this.sv[1].set(at.x, F.at(at.x, at.z), at.z).applyMatrix4(this.inv).dot(up);
    const crawls = !this.feet.length; let deep = Math.max(0, this.floor - C.lowest(up, (p) => !crawls && p > 0 && !this.headParts.has(p) && !this.stiffParts.has(p)));
    // and each hip stays as high over its foot as its leg is long folded up tight: any lower and the foot goes through the floor
    for (const ft of this.feet) {
      const goal = ft.fold ? this.ik.goalPosition(ft.ankle < 0 ? ft.tip : ft.ankle) : null;
      if (!ft.fold || !goal) continue;
      const away = this.sv[1].fromArray(C.at, ft.chain[0]! * 3).sub(this.tmp4.fromArray(goal)), rise = away.dot(up), off = away.lengthSq() - rise * rise;
      deep = Math.max(deep, Math.min(HOLD_UP * this.beast.sheet.height, Math.sqrt(Math.max(0, Math.max(ft.fold.near, this.stout ? this.stout.hold * ft.long : 0) ** 2 - off)) - rise));
    }
    this.held += (deep - this.held) * (1 - Math.exp(-(deep > this.held ? (this.stout ? 20 : 40) : 10) * dt));
    if (this.held < 1e-4) return;
    root.position.addScaledVector(up, this.held);
    C.place(this.bones);
  }
  private floor = -Infinity;
  private readonly up = new THREE.Vector3();
  /** Keep a peg leg's goal for `swingPeg` and rest the solver's own under the body. False for a leg that bends. */
  private pegged(ft: Foot, rx: number, ry: number) {
    if (!this.footing || !ft.peg) return false;
    ft.spot.fromArray(this.ik.goalPosition(ft.tip)!);
    ft.roll = ft.t < 1 ? ft.back * TOE_DOWN * arc(ft.t) : 0;
    const x = ft.home.x + rx, y = ft.home.y + ry, z = ft.home.z;
    this.ik.moveGoal(ft.tip, x, y, z);
    if (ft.ankle >= 0) this.ik.moveGoal(ft.ankle, x + ft.heel.x, y + ft.heel.y, z + ft.heel.z);
    return true;
  }
  /** Swing a leg with no joint of its own about the joint it hangs on, so its toe is on its spot: the ankle goes round as
   *  if on a straight thigh, and the foot tips a little with it. */
  private swingPeg(ft: Foot, peg: THREE.Vector3, last: number, base: THREE.Vector3, baseQ: THREE.Quaternion, ground: THREE.Quaternion) {
    const [, turn, back] = this.fq, [from, to] = this.fv, bone = this.bones[last]!, most = PEG.gives * this.beast.sheet.height;
    from.copy(peg).applyQuaternion(ground).normalize(); to.copy(ft.top).applyQuaternion(baseQ).add(base).negate().add(ft.spot).normalize();
    turn.setFromUnitVectors(from, to).slerp(back.identity(), 1 - PEG.foot).multiply(ground);
    if (ft.ankle >= 0) turn.multiply(back.setFromAxisAngle(ACROSS, ft.roll));
    back.copy(baseQ).invert();
    to.copy(ft.ankle >= 0 ? ft.heel : from.set(0, 0, 0)).applyQuaternion(turn).add(ft.spot).sub(base).applyQuaternion(back).sub(bone.position);
    ft.short ||= ft.t >= 1 && to.length() > most;
    bone.position.add(to.clampLength(0, most));
    if (ft.ankle < 0) return;
    bone.quaternion.copy(back).multiply(turn);
    this.bones[ft.tip]!.position.copy(ft.heel).negate(); this.bones[ft.tip]!.quaternion.identity();
  }

  /** A held foot's two goals fix where its ankle and toe are but not its roll about the line between them, so the solver
   *  left feet on their edge (thin slivers from the side). Turn each foot bone back to its rest roll, sole down: the
   *  ground's frame (the body's turn, not its lean), swung onto the ankle-to-toe line the solve found. */
  private levelFeet() {
    const [ground, swing, parent] = this.fq, [rest, now] = this.fv;
    this.inner.getWorldQuaternion(ground).invert().multiply(this.gq);
    for (const ft of this.feet) {
      const a = ft.ankle;
      if (a < 0) continue;
      rest.copy(ft.heel).negate().normalize().applyQuaternion(ground);
      const T = this.ik.worldPosition(ft.tip), A = this.ik.worldPosition(a);
      now.set(T[0] - A[0], T[1] - A[1], T[2] - A[2]).normalize();
      swing.setFromUnitVectors(rest, now).multiply(ground);   // the foot's rotation in the model's space
      this.m.fromArray(this.ik.matrixWorld(this.ik.parents[a]!) as number[]);
      parent.setFromRotationMatrix(this.m).invert();
      this.bones[a]!.quaternion.copy(parent).multiply(swing);
      // the toe hangs off the ankle: its offset and turn re-read from the solve against the ankle's new turn
      swing.invert();
      this.bones[ft.tip]!.position.copy(now.set(T[0] - A[0], T[1] - A[1], T[2] - A[2])).applyQuaternion(swing);
      this.m.fromArray(this.ik.matrixWorld(ft.tip) as number[]);
      this.bones[ft.tip]!.quaternion.copy(swing).multiply(parent.setFromRotationMatrix(this.m));
    }
  }

  /** Where joint `j` is now, in the model's own space (for audits). */
  jointLocal(j: number): [number, number, number] { this.bones[j]!.updateWorldMatrix(true, false); return this.tmp.setFromMatrixPosition(this.bones[j]!.matrixWorld).applyMatrix4(this.tmp3.copy(this.inner.matrixWorld).invert()).toArray(); }

  /** The furthest (m) a planted foot is drawn above or below `floor`; 0 in the air. */
  offGround(floor: (x: number, z: number) => number) {
    if (!this.landed) return 0;
    return Math.max(0, ...this.feet.map((ft) => { const at = this.bones[ft.tip]!.getWorldPosition(this.tmp); return ft.t < 1 ? 0 : Math.abs(at.y - floor(at.x, at.z)); }));
  }

  /** Where each foot is right now, in the world. */
  feetWorld(): THREE.Vector3[] {
    return this.feet.map((ft) => { this.bones[ft.tip]!.updateWorldMatrix(true, false); return new THREE.Vector3().setFromMatrixPosition(this.bones[ft.tip]!.matrixWorld); });
  }

  /** Where the head's tips (horns, ears, snout) are right now, in the world. */
  headWorld(): THREE.Vector3[] {
    return this.head.map((t) => new THREE.Vector3(...this.ik.worldPosition(t.tip)).applyMatrix4(this.inner.matrixWorld));
  }

  /** Where the tail's tip is drawn right now, in the world (the bones, bent along the ground and all); null for a beast without one. */
  tailWorld(): THREE.Vector3 | null {
    return this.tail && this.bones[this.tail.tip]!.getWorldPosition(new THREE.Vector3());
  }

  /** Where each hanging limb's tip is drawn right now, in the world (the bones, swing and all), and where the
   * solved pose alone would put it. */
  limbsWorld(): { drawn: THREE.Vector3; posed: THREE.Vector3 }[] {
    this.inner.updateMatrixWorld(true);
    return this.limbs.map((l) => ({ drawn: this.bones[l.tip]!.getWorldPosition(new THREE.Vector3()), posed: new THREE.Vector3(...this.ik.worldPosition(l.tip)).applyMatrix4(this.inner.matrixWorld) }));
  }

  /** Where the hips are right now, in the world: the body's dip and lift. */
  rootWorld(): THREE.Vector3 { return new THREE.Vector3(...this.ik.worldPosition(0)).applyMatrix4(this.inner.matrixWorld); }

  /** How far a foot is left behind before it steps, in the world: a sprint lengthens the stride, like a gallop. */
  /** The wingbeat's phase at a tick, at its kind's rate. */
  private stroke(tick: number) { return tick * 0.32 * this.flap.beat; }
  stride(speed = 0) { return STEP * this.gait.stride * this.beast.sheet.height * this.scale * Math.min(2.5, 1 + speed / 3); }
  /** How tall it is drawn, in metres. */
  get tall() { return this.beast.sheet.height * this.scale; }

  /** The furthest any foot is from where it would rest under the body, in the world. */
  drift() {
    return Math.max(...this.feet.map((ft, k) => this.feetWorld()[k]!.distanceTo(this.homeWorld(ft, this.tmp))));
  }

  /** Light the skin up (a hit, a charge) by `intensity` in `color`; at 0 every part glows as modelled again. */
  flash(color: number, intensity: number) {
    this.materials.forEach((m, i) => {
      const own = this.glow[i]!; flashOf(m).value = intensity > 0 ? 1 : 0;
      if (intensity > 0) { m.emissive.setHex(color); m.emissiveIntensity = intensity; }
      else { m.emissive.copy(own.color); m.emissiveIntensity = own.intensity; }
    });
  }
}
