// The measurement rig (#7578): a mic set down anywhere in the room, pink noise from the desk through the system, and
// what a system tech reads off it. The RTA is what the mic hears in 1/3-octave bands. The transfer function is two
// channels, the desk's send against the mic: magnitude, phase and coherence from 20 Hz to 20 kHz, smoothed to 1/6
// octave. `alignment` measures the subs and the tops on their own, reads the phase gap where they cross, and finds the
// delay that lines them up (the summed level at the crossover goes up when it is right).
// Nothing new is solved here: each box is its amp channel's filters (crossover.ts `channelAt`) heard from where it
// stands, late by its distance and down by the inverse-square law. The room is its critical distance (past it the
// reverberant field is louder than the direct sound, and coherence falls) and its noise floor. Plain TS, no audio:
// a page runs it when something changes, never in the audio thread.
import { channelAt, sweep, type ChannelDsp } from "./crossover.ts";

type C = [number, number];
/** A point in the room, metres (y up). */
export type Point = { x: number; y: number; z: number };
/** A box in the rig: where its acoustic centre stands, the amp channel (index into `bands`) that feeds it, and any trim. */
export type Box = Point & { band: number; gainDb?: number };
/** The system: its amp channels' DSP and the boxes they feed. `c` is the speed of sound (m/s). */
export type Rig = { bands: readonly ChannelDsp[]; boxes: readonly Box[]; c?: number };
/** The room as the mic hears it: its critical distance (m; Infinity out of doors) and its noise floor, dB against one
 *  box at 1 m. */
export type Room = { criticalM: number; noiseDb: number };
/** Out of doors on a quiet night: no reverberant field, the noise 70 dB under a box at 1 m. */
export const OPEN_AIR: Room = { criticalM: Infinity, noiseDb: -70 };

const C_AIR = 343;
const dist = (a: Point, b: Point) => Math.max(0.1, Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z));
const gain = (b: Box) => Math.pow(10, (b.gainDb ?? 0) / 20);
const power = (h: C) => h[0] * h[0] + h[1] * h[1];
const db = (p: number) => 10 * Math.log10(Math.max(1e-12, p));
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;
const pick = (rig: Rig, only?: readonly number[]) => rig.boxes.filter((b) => !only || only.includes(b.band));

/** When each box's sound reaches the mic, ms: its distance plus its channel's delay. */
const arrivalMs = (rig: Rig, b: Box, mic: Point) => (dist(b, mic) / (rig.c ?? C_AIR)) * 1000 + (rig.bands[b.band]?.delayMs ?? 0);

/** The first arrival at the mic from any box: the reference both channels are lined up on, as a delay finder does. */
export const firstArrivalMs = (rig: Rig, mic: Point): number => Math.min(...rig.boxes.map((b) => arrivalMs(rig, b, mic)));

/** The earliest arrival of one amp channel's boxes at the mic, ms. */
export const bandArrivalMs = (rig: Rig, band: number, mic: Point): number => Math.min(...pick(rig, [band]).map((b) => arrivalMs(rig, b, mic)));

/** The mic's pressure against the desk's send at `f` Hz (1 is one box at 1 m), from the boxes of the `only` channels
 *  (all of them by default), on the time of the first arrival. */
export function pressureAt(rig: Rig, mic: Point, f: number, only?: readonly number[], t0 = firstArrivalMs(rig, mic)): C {
  let re = 0, im = 0;
  for (const b of pick(rig, only)) {
    const ch = rig.bands[b.band];
    if (!ch) continue;
    const h = channelAt(ch, f), r = dist(b, mic), late = (r / (rig.c ?? C_AIR)) * 1000 - t0;
    const ph = (-2 * Math.PI * f * late) / 1000, k = gain(b) / r;
    re += k * (h[0] * Math.cos(ph) - h[1] * Math.sin(ph));
    im += k * (h[0] * Math.sin(ph) + h[1] * Math.cos(ph));
  }
  return [re, im];
}

/** The reverberant field's power at `f`: each box's power past the room's critical distance. */
function diffuse(rig: Rig, f: number, room: Room, only?: readonly number[]): number {
  if (!Number.isFinite(room.criticalM)) return 0;
  return pick(rig, only).reduce((s, b) => { const ch = rig.bands[b.band]; return ch ? s + (power(channelAt(ch, f)) * gain(b) ** 2) / room.criticalM ** 2 : s; }, 0);
}

/** A transfer function: magnitude (dB against one box at 1 m), phase (degrees, -180 to 180) and coherence (0 to 1). */
export type Transfer = { hz: number[]; magDb: number[]; phaseDeg: number[]; coherence: number[] };

/**
 * The transfer function at the mic, 20 Hz to 20 kHz, `perOctave` points an octave, smoothed to 1/`smooth` octave
 * (power for the magnitude, the complex sum for the phase). Coherence is how much of what the mic hears is the
 * desk's signal: the direct sound against it plus the room's reverberant field and its noise.
 */
export function transfer(rig: Rig, mic: Point, opts: { only?: readonly number[]; room?: Room; perOctave?: number; smooth?: number } = {}): Transfer {
  const room = opts.room ?? OPEN_AIR, hz = sweep(20, 20000, opts.perOctave ?? 24), half = 1 / (2 * (opts.smooth ?? 6)), t0 = firstArrivalMs(rig, mic);
  const raw = hz.map((f) => pressureAt(rig, mic, f, opts.only, t0)), noise = Math.pow(10, room.noiseDb / 10);
  const out: Transfer = { hz, magDb: [], phaseDeg: [], coherence: [] };
  hz.forEach((f, i) => {
    let re = 0, im = 0, p = 0, d = 0, n = 0;
    for (let j = 0; j < hz.length; j++) {
      if (Math.abs(Math.log2(hz[j]! / f)) > half + 1e-9) continue;
      re += raw[j]![0]; im += raw[j]![1]; p += power(raw[j]!); d += diffuse(rig, hz[j]!, room, opts.only); n++;
    }
    out.magDb.push(db(p / n));
    out.phaseDeg.push((Math.atan2(im, re) * 180) / Math.PI);
    out.coherence.push(p / (p + d + noise * n));
  });
  return out;
}

/** The 1/3-octave band centres the RTA shows, 25 Hz to 20 kHz (1 kHz times 2^(k/3)). */
export const THIRDS: readonly number[] = Array.from({ length: 30 }, (_, i) => 1000 * Math.pow(2, (i - 16) / 3));

/**
 * The RTA: pink noise from the desk at `levelDb` (dB SPL from one box at 1 m, the whole band), what the mic hears in
 * each 1/3-octave band, dB SPL: the direct sound, the room's reverberant field and its noise, all of it.
 */
export function rta(rig: Rig, mic: Point, opts: { only?: readonly number[]; room?: Room; levelDb?: number } = {}): { hz: readonly number[]; db: number[] } {
  const room = opts.room ?? OPEN_AIR, noise = Math.pow(10, room.noiseDb / 10), perBand = (opts.levelDb ?? 100) - db(THIRDS.length), t0 = firstArrivalMs(rig, mic);
  return {
    hz: THIRDS,
    db: THIRDS.map((fc) => {
      let p = 0;
      for (let k = 0; k < 8; k++) { const f = fc * Math.pow(2, (k - 3.5) / 24); p += power(pressureAt(rig, mic, f, opts.only, t0)) + diffuse(rig, f, room, opts.only) + noise; }
      return Math.round((perBand + db(p / 8)) * 10) / 10;
    }),
  };
}

/** The rig with one amp channel's delay moved by `ms`. */
export const withDelay = (rig: Rig, band: number, ms: number): Rig => ({ ...rig, bands: rig.bands.map((b, i) => (i === band ? { ...b, delayMs: b.delayMs + ms } : b)) });

/** The summed level around `xo` (half an octave either side, power mean), dB. */
function sumAround(rig: Rig, mic: Point, xo: number, only: readonly number[]): number {
  let p = 0, n = 0;
  for (let k = -6; k <= 6; k++) { p += power(pressureAt(rig, mic, xo * Math.pow(2, k / 12), only)); n++; }
  return db(p / n);
}

/** The subs against the tops at the mic: where they cross, how far apart they arrive and their phase there, and the
 *  delay that lines them up. */
export type Alignment = {
  /** Where the low and high channels measure the same level at the mic, Hz. */
  crossoverHz: number;
  /** How much later the low channel arrives than the high, ms (negative: earlier). */
  misalignMs: number;
  /** The high channel's phase against the low's at the crossover, degrees (0: the traces meet). */
  phaseGapDeg: number;
  /** Both together, half an octave round the crossover, dB: as set, and with the suggested delay. */
  sumDb: number;
  bestDb: number;
  /** The move that lines them up, in 0.01 ms steps: `ms` onto one channel's delay (negative takes delay off). The low
   *  channel's own delay moves when it can; when it would go under 0, the high channel takes the delay instead. */
  suggest: { band: number; ms: number };
};

/** Measure the `low` channel (the subs) and the `high` channel (the tops) on their own and together at the mic. */
export function alignment(rig: Rig, mic: Point, low = 0, high = 1): Alignment {
  const only = [low, high], t0 = firstArrivalMs(rig, mic);
  const mag = (f: number, b: number) => power(pressureAt(rig, mic, f, [b], t0));
  let xo = 20;
  for (const f of sweep(20, 2000, 48)) { xo = f; if (mag(f, high) >= mag(f, low)) break; }
  const l = pressureAt(rig, mic, xo, [low], t0), h = pressureAt(rig, mic, xo, [high], t0);
  const gap = wrap(((Math.atan2(h[1], h[0]) - Math.atan2(l[1], l[0])) * 180) / Math.PI);
  // Try the low channel later or earlier against the high: coarse, then fine round the best.
  const level = (d: number) => sumAround(d >= 0 ? withDelay(rig, low, d) : withDelay(rig, high, -d), mic, xo, only);
  let best = 0, bestDb = level(0);
  for (let d = -20; d <= 20; d += 0.1) { const v = level(d); if (v > bestDb + 1e-9) { best = d; bestDb = v; } }
  for (let d = best - 0.1; d <= best + 0.1; d += 0.01) { const v = level(d); if (v > bestDb + 1e-9) { best = d; bestDb = v; } }
  const r2 = (v: number) => Math.round(v * 100) / 100 || 0;
  return {
    crossoverHz: Math.round(xo), misalignMs: r2(bandArrivalMs(rig, low, mic) - bandArrivalMs(rig, high, mic)), phaseGapDeg: Math.round(gap),
    sumDb: r2(sumAround(rig, mic, xo, only)), bestDb: r2(bestDb),
    suggest: (rig.bands[low]?.delayMs ?? 0) + best >= -0.05 ? { band: low, ms: r2(Math.max(best, -(rig.bands[low]?.delayMs ?? 0))) } : { band: high, ms: r2(-best) },
  };
}
