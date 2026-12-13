// Tune the system before doors (#7578), at the show: set the measurement mic down out front on its tripod, run pink
// noise from the desk through the PA, and read what the mic hears (the RTA), the desk's send against it (the transfer
// function) and the subs against the tops. The amp rack's sub channel comes off the last gig with 5 ms of delay on it,
// so the subs land late at the crossover and the low end is thin: step the sub delay at the desk until the subs' and
// the tops' phase traces meet. The maths is `@rustybuns/gear/measure`; this is where the boxes stand. Plain data, no DOM.
import { clamp } from "@rustybuns/util";
import { boxCrossover, PLD_DSP } from "@rustybuns/gear/crossover";
import { alignment, rta, transfer, type Point, type Rig, type Room } from "@rustybuns/gear/measure";
import { type Answer, type World } from "../sim.ts";
import { AUDIENCE } from "./show.ts";

/** What the desk's measurement screen shows: the RTA, the whole transfer function, or the subs against the tops. */
export const VIEWS = ["rta", "transfer", "align"] as const;
export type View = (typeof VIEWS)[number];

export type Tune = { mic: Point | null; noise: boolean; subDelayMs: number; view: View };

/** The sub channel's delay as the last gig left it on the amp rack. */
export const LEFTOVER_SUB_MS = 5;
/** One press of the sub delay, ms. */
export const SUB_STEP_MS = 0.25;
/** The mic's capsule on its tripod, metres up: ear height. */
export const MIC_Y = 1.5;
/** Pink noise from the desk, dB SPL from one box at 1 m. */
export const NOISE_DB = 100;
/** Within this many dB of the best sum at the crossover, the subs and tops are lined up. */
export const ALIGNED_DB = 0.2;
/** The crowd comes in this much happier to a system that was tuned. */
export const TUNED_CROWD = 5;
/**
 * The bigger bar's room as the mic hears it: the critical distance a dual-channel measurement window sees (the early
 * reflections count as signal, the late tail as noise), about 6 m for an 8 by 14 m room this live, and the bar's
 * noise (fridges, the street) 60 dB under a box at 1 m.
 */
export const SHOW_ROOM: Room = { criticalM: 6, noiseDb: -60 };

/** The bigger bar's room the show is in, m (show.ts SHOW.room). */
const ROOM = { w: 8, d: 14 } as const;
const SPLIT = boxCrossover(["sub-18", "top-15-passive"]).map((b) => b.dsp);
/** Each box's acoustic centre over the floor it stands on, m. */
const CENTRE = { sub: 0.32, top: 0.45 } as const;

export const newTune = (): Tune => ({ mic: null, noise: false, subDelayMs: LEFTOVER_SUB_MS, view: "align" });

/** The PA as the mic hears it: the subs on the sub channel (band 0, with its delay), the tops on band 1, where they stand. */
export function rigOf(w: World, t: Tune): Rig {
  const boxes = w.items.flatMap((i) => {
    const sub = i.key.startsWith("sub-"), top = i.key.startsWith("top-");
    return sub || top ? [{ band: sub ? 0 : 1, x: i.x, y: i.y + (sub ? CENTRE.sub : CENTRE.top), z: i.z }] : [];
  });
  return { bands: SPLIT.map((b, i) => (i === 0 ? { ...b, delayMs: t.subDelayMs } : b)), boxes };
}

/** Set the mic down where you stand: out front, on the floor of the room (not on the stage, not outside). */
export function placeMic(w: World, t: Tune): Answer {
  const { x, z } = w.you;
  if (Math.abs(x) > ROOM.w / 2 || z > ROOM.d) return { ok: false, why: "the mic goes in the room, out front" };
  if (z < AUDIENCE.stageZ) return { ok: false, why: "out front: on the stage the mic hears the band, not the PA" };
  t.mic = { x, y: MIC_Y, z };
  return { ok: true };
}

/** Pink noise on or off at the desk. Once the band is on, the PA is theirs. */
export function setNoise(t: Tune, on: boolean, live: boolean): Answer {
  if (live && on) return { ok: false, why: "the band is on: measure before doors" };
  t.noise = on;
  return { ok: true };
}

/** Step the sub channel's delay by `ms` at the desk, within what the amp's DSP holds. */
export function stepSubDelay(t: Tune, ms: number, live: boolean): Answer {
  if (live) return { ok: false, why: "the band is on: tune it before doors" };
  t.subDelayMs = Math.round(clamp(t.subDelayMs + ms, 0, PLD_DSP.maxDelayMs) * 100) / 100;
  return { ok: true };
}

/** What the mic measures with the noise on: the RTA, the transfer function of all of it, the subs and the tops on
 *  their own, and how they line up. Null without a mic out or the noise on. */
export function measure(w: World, t: Tune) {
  if (!t.mic || !t.noise) return null;
  const rig = rigOf(w, t), mic = t.mic;
  return {
    rta: rta(rig, mic, { room: SHOW_ROOM, levelDb: NOISE_DB }),
    all: transfer(rig, mic, { room: SHOW_ROOM }),
    subs: transfer(rig, mic, { room: SHOW_ROOM, only: [0] }),
    tops: transfer(rig, mic, { room: SHOW_ROOM, only: [1] }),
    align: alignment(rig, mic),
  };
}

/** What the harness reads: the mic, the noise, the sub delay, and (measuring) the subs against the tops. */
export function tuneState(w: World, t: Tune) {
  const a = t.mic ? alignment(rigOf(w, t), t.mic) : null;
  return {
    mic: t.mic ? { x: Math.round(t.mic.x * 10) / 10, z: Math.round(t.mic.z * 10) / 10 } : null, noise: t.noise, subDelayMs: t.subDelayMs, view: t.view,
    ...(a && t.noise ? { crossoverHz: a.crossoverHz, subsLateMs: a.misalignMs, phaseGapDeg: a.phaseGapDeg, sumDb: a.sumDb, bestDb: a.bestDb, suggest: a.suggest } : {}),
    aligned: !!a && a.bestDb - a.sumDb < ALIGNED_DB,
  };
}
