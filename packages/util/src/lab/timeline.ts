// A timeline as data: lanes of regions over time, the shape of a DAW session, with nothing of three.js in it. It
// saves as JSON, diffs in git, and answers "which region, at what local time, at what weight" for any second without
// a renderer, so an editor's playhead, a preview and a bake all read the same answer.
//
//   const p: Project = { lanes: [
//     { id: "legs", name: "Legs", mask: "lower", mute: false, solo: false, regions: [region("run", 0, 0, 1.2)] },
//     { id: "arms", name: "Arms", mask: "upper", mute: false, solo: false, regions: [{ ...region("swing", 0.4, 0, 0.6), curve: "strike" }] },
//   ] };
//   evaluate(p, 0.5)   // run on the lower body, swing on the upper: a running attack from two clips
//
// HOW LANES STACK. A lane drives a mask: "full", or one of the two groups ("upper", "lower"). Lanes are applied top
// down, each taking what the lanes above left over: remaining[group] starts at 1; a lane's live regions share
// w = regionWeight × remaining[group]; then remaining[group] -= Σw. So a top lane at full weight overrides the lanes
// below on its groups, and a region fading out hands its share to whatever is underneath. Within one lane,
// overlapping regions crossfade by their fades. A lane of cues or lines (a studio's tracks) uses "full" and reads
// which regions are live.
//
// The curves are pure functions of progress: "heavy" eases in, "settle" eases out, "strike" eases into a contact
// pose at `impact` (0..1 of the slice) and out of it.
//
// From Druids' Curse (packages/anims: types.ts, warp.ts, timeline.ts), its animation lab's model.
import { clamp } from "../index.ts";

/** Time-warp of a region's playback. */
export type CurveName = "linear" | "heavy" | "strike" | "settle";
export const CURVES: readonly CurveName[] = ["linear", "heavy", "strike", "settle"];

/** Which groups a lane drives: everything, or the upper or lower half (a character splits at the hips). */
export type Mask = "full" | "upper" | "lower";
export type Group = "upper" | "lower";
export const GROUPS: readonly Group[] = ["upper", "lower"];

/** A slice of a clip placed on a lane. */
export interface Region {
  id: string;
  /** What it plays: a clip name, a take, a cue. */
  clip: string;
  /** Where it sits on the timeline, seconds. */
  start: number;
  /** The slice of the clip it plays, clip seconds: its trim window. */
  in: number;
  out: number;
  /** Playback rate. 2: the slice takes half as long on the timeline. */
  speed: number;
  curve: CurveName;
  /** "strike" only: where in the slice (0..1) the pose connects. */
  impact: number;
  /** Blend weight, 0..1. */
  gain: number;
  /** Crossfade ramps at each end, timeline seconds. */
  fadeIn: number;
  fadeOut: number;
  /** Keeps its last pose once it ends ("after"), and its first before it starts too ("both"). A faded end keeps nothing. */
  hold?: "after" | "both" | undefined;
}

export interface Lane {
  id: string;
  name: string;
  mask: Mask;
  mute: boolean;
  solo: boolean;
  regions: Region[];
}

export interface Project {
  /** Lanes top to bottom. The lane above wins where masks overlap. */
  lanes: Lane[];
  /** Loop range, timeline seconds. Absent: play to the end and stop. */
  loop?: [number, number] | undefined;
}

/** A plain region: `clip` from `start` for `seconds`, linear, full gain, no fades. */
export const region = (clip: string, start: number, from: number, seconds: number, id = `${clip}@${start}`): Region => ({
  id, clip, start, in: from, out: from + seconds, speed: 1, curve: "linear", impact: DEFAULT_IMPACT, gain: 1, fadeIn: 0, fadeOut: 0,
});

// --- the curves -------------------------------------------------------------------------------------------------

export const HEAVY_POW = 1.8;
export const STRIKE_IN_POW = 2.2;
export const STRIKE_OUT_POW = 1.6;
export const SETTLE_POW = 1.8;
export const DEFAULT_IMPACT = 0.45;

const easeIn = (t: number, p: number): number => t ** p;
const easeOut = (t: number, p: number): number => 1 - (1 - t) ** p;

/** Real progress `u` (0..1) to clip progress (0..1). */
export function warp(name: CurveName, u: number, impact = DEFAULT_IMPACT): number {
  const t = clamp(u, 0, 1);
  switch (name) {
    case "linear": return t;
    case "heavy": return easeIn(t, HEAVY_POW);
    case "settle": return easeOut(t, SETTLE_POW);
    case "strike": {
      const ci = clamp(impact, 0.05, 0.95);
      return t < ci ? ci * easeIn(t / ci, STRIKE_IN_POW) : ci + (1 - ci) * easeOut((t - ci) / (1 - ci), STRIKE_OUT_POW);
    }
  }
}

// --- evaluate ---------------------------------------------------------------------------------------------------

export function groupsOf(mask: Mask): readonly Group[] {
  return mask === "full" ? GROUPS : [mask];
}

/** Timeline seconds a region occupies. */
export function regionLength(r: Region): number {
  return Math.max(0.001, (r.out - r.in) / Math.max(0.01, r.speed));
}

export function regionEnd(r: Region): number {
  return r.start + regionLength(r);
}

/** Where the last region ends. */
export function projectLength(p: Project): number {
  let end = 0;
  for (const lane of p.lanes) for (const r of lane.regions) end = Math.max(end, regionEnd(r));
  return end;
}

/** Clip time and envelope weight of one region at timeline time `t`, or null if it isn't playing. */
export function sampleRegion(r: Region, t: number): { clipTime: number; weight: number } | null {
  const len = regionLength(r);
  const past = t - r.start;
  if ((past < 0 && r.hold !== "both") || (past > len && !r.hold)) return null;
  const local = clamp(past, 0, len);
  const clipTime = r.in + (r.out - r.in) * warp(r.curve, local / len, r.impact);
  let env = 1;
  if (r.fadeIn > 0 && local < r.fadeIn) env = Math.min(env, local / r.fadeIn);
  if (r.fadeOut > 0 && len - local < r.fadeOut) env = Math.min(env, (len - local) / r.fadeOut);
  return { clipTime, weight: Math.max(0, env) * r.gain };
}

/** One region driving one group, with its final stacked weight. */
export interface Hit {
  lane: Lane;
  region: Region;
  group: Group;
  clipTime: number;
  weight: number;
}

function audible(p: Project): Lane[] {
  const soloed = p.lanes.some((l) => l.solo);
  return p.lanes.filter((l) => !l.mute && (!soloed || l.solo));
}

/** Every region playing at `t`, each group's weight stacked top down. */
export function evaluate(p: Project, t: number): Hit[] {
  const remaining: Record<Group, number> = { upper: 1, lower: 1 };
  const hits: Hit[] = [];
  for (const lane of audible(p)) {
    const live: { region: Region; clipTime: number; weight: number }[] = [];
    for (const r of lane.regions) {
      const s = sampleRegion(r, t);
      if (s && s.weight > 0) live.push({ region: r, ...s });
    }
    if (!live.length) continue;
    // A crossfade inside a lane shouldn't exceed full: normalise if the overlapping envelopes sum past 1.
    const sum = live.reduce((a, h) => a + h.weight, 0);
    const norm = sum > 1 ? 1 / sum : 1;
    for (const g of groupsOf(lane.mask)) {
      const room = remaining[g];
      if (room <= 0) continue;
      let used = 0;
      for (const h of live) {
        const w = h.weight * norm * room;
        if (w <= 0) continue;
        hits.push({ lane, region: h.region, group: g, clipTime: h.clipTime, weight: w });
        used += w;
      }
      remaining[g] = Math.max(0, room - used);
    }
  }
  return hits;
}

/** `t` on the nearest tick (default 30 Hz, a sim's), so a scrub lands on frames a game really draws. */
export const snap = (t: number, tick = 1 / 30): number => Math.round(t / tick) * tick;
