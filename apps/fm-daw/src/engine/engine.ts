// The TypeScript engine: 12 tracks, each 4-operator FM, a plucked string, a struck bar, blown brass (brass.ts), or the analog
// voice (detuned saws, pulses or a seven-saw supersaw + sub, a wavefolder, an
// SVF, ladder, diode ladder or vowel filter, filter envelope, LFO, glide, drive),
// with a pitch envelope and noise, a chorus, flanger or phaser per track, then
// each track's own Shape (an EQ insert, src/engine/eq.ts), then the master safety chain. native/crates/fm_daw mirrors it line for
// line (same order of operations, f64 inside, f32 out), so the golden test can
// hold the two to the same output. render() allocates nothing.
//
// Master chain, in order: DC blocker, smoothed master gain, NaN guard (a bad
// voice resets the engine and outputs silence), peak limiter with instant
// attack at CEILING, then a hard clamp at CEILING. Nothing leaves louder than
// -1 dBFS, whatever the patch.
import { TRACKS, OPS, NPARAMS, VOICES, CEILING, MOD_DEPTH, FB_DEPTH, P, LFO_DIVS, BEND_RANGE, DUCK_ATTACK, DUCK_RELEASE, DUCK_SENS, clampParam } from "./params.ts";
import { BRASS_K, BRASS_Z, Brass } from "./brass.ts";
import { TsEq, sendEq, type EqBand, type EqDoc } from "./eq.ts";

/** render() works in chunks this long, so the inserts can filter each track's chunk before the sum. */
const CHUNK = 128;

const LN_1000TH = Math.log(0.001); // "decay" = time to fall 60 dB
const GAIN_SMOOTH = 0.002;
const MASTER_SMOOTH = 0.0005;
const SILENT = 1e-5;
const TAU = 2 * Math.PI;
const CARRIERS = [[1, 0, 0, 0], [1, 0, 1, 0], [1, 0, 0, 0], [1, 1, 1, 1]];
const MAX_CUTOFF = 0.45; // of the sample rate
const VIB_FADE = 0.3;
const SQRT2 = Math.SQRT2; // the track filters' damping: Butterworth, no peak
// Vowel filter formants (F1, F2 in Hz), swept in this order by the cutoff: oo, oh, ah, eh, ee.
const VOWEL_F1 = [300, 570, 730, 530, 270];
const VOWEL_F2 = [870, 840, 1090, 1840, 2290];
// The bucket-brigade chorus: one delay line per track, a triangle LFO, the wet
// signal added on the left and subtracted on the right. Per mode: LFO Hz and
// the delay's sweep in ms (the figures published for the 80s polysynth circuit).
const CH_LEN = 4096; // a power of two past 5.35 ms at 384 kHz
const CH_RATE = [0, 0.513, 0.863, 9.75, 0.2, 0.35, 0.83, 4.6];
const CH_MIN = [0, 1.66, 1.66, 3.22, 0.3, 0, 0.2];
const CH_MAX = [0, 5.35, 5.35, 3.56, 4, 0, 1.1];
// Mode 6, the rotary speaker an organ plays through, at its slow (chorale) speed: a horn 15 cm from its shaft turning
// 0.83 times a second, heard by two mics either side, so each hears it come toward and go away a quarter turn apart.
// Coming toward a mic it's higher (the delay shortens: 0.2..1.1 ms, about its radius over the speed of sound) and
// louder; going away, lower and quieter. The cabinet's lows (the drum) are left to the dry path.
const ROT_AM = 0.22, ROT_WET = 0.85, ROT_DRY = 0.6;
// Mode 7, the suitcase piano's stereo tremolo: the sound swung from one side to the other 4.6 times a second, each side
// dipping to a third at the bottom of its swing.
const PAN_DEPTH = 0.66;
const CH_WET = 0.8;
const CH_TONE = 7000; // Hz: the wet path's one-pole low-pass, the bucket brigade's darkness
// Mode 4, the flanger: the same delay line swept shorter (0.3..4 ms) and fed
// back into itself. Mode 5, the phaser: four first-order allpasses swept from
// 150 Hz to 3 kHz and fed back, mixed with the dry for two moving notches. Both
// feed back in place of (not on top of) the dry, so their level at DC holds.
const FL_FB = 0.6;
const PH_FB = 0.5;
const PH_LO = 150, PH_HI = 3000;
const PH_STAGES = 4;
// The diode ladder (FILTER 3), from Zavalishin's "The Art of VA Filter Design",
// ch. 5: four coupled one-poles, each loaded by the next, the last capacitor
// half the size. It self-oscillates at k = 17 with its peak at sqrt(2) times
// the stages' cutoff, so the stages run at cutoff / sqrt(2) and the knob names
// the peak. RES takes k to 16.5, just short of whistling.
const DL_K = 16.5;
// The supersaw, from Adam Szabo's "How to Emulate the Super Saw" (2010): each
// saw's frequency offset at full detune, and his fitted detune curve (x^11 down
// to x^0) that keeps the knob's first half subtle. Start phases are fixed
// rather than random so the two engines stay bit for bit.
const SS_OFF = [-0.11002313, -0.06288439, -0.01952356, 0, 0.01991221, 0.06216538, 0.10745242];
const SS_PHASE = [0.11, 0.53, 0.29, 0, 0.83, 0.47, 0.67];
const SS_CURVE = [10028.7312891634, -50818.8652045924, 111363.4808729368, -138150.6761080548, 106649.6679158292,
  -53046.9642751875, 17019.951858008, -3425.0836591318, 404.2703938388, -24.1878824391, 0.6717417634, 0.0030115596];
const SAWS = 7;
// Per-note drift (DRIFT): cents a note starts off by and wanders by, its wander's slowest rate and spread in Hz, and
// how far its envelope's speed varies. Drawn from their own seeded generator, so the noise's stays as it was.
const DRIFT_CENTS = 6, DRIFT_WANDER = 3, DRIFT_RATE = 0.1, DRIFT_RATE_SPAN = 0.23, DRIFT_ENV = 0.15;
const DRIFT_SEED = 0x2545f491;
// Stacked voices (STACK): each double's furthest detune, its level, and where the second's saws and operators start
// (a quarter turn, so the two never start opposite and cancel).
const STACK_CENTS = 20, STACK_GAIN = 0.75, STACK_PHASE = 0.25;

// The plucked string (MODE 2), after Karplus and Strong (1983) as Jaffe and Smith extended it: a delay line one
// period long, filled with a pick of filtered noise, read out at a fractional delay (so it tunes, bends and drops in
// pitch), fed back through a two-point low-pass. Each pass loses a little top, so it rings bright and mellows.
// STR_LEN samples per voice: 23 Hz is its lowest note at 48 kHz.
const STR_LEN = 2048;
// The struck bar (MODE 3): two-pole resonators, one per mode of the bar, rung at the strike. A tuned bar
// (a marimba's, a vibraphone's) has its overtones cut to two octaves and three octaves and a third up; a free
// bar (a glockenspiel's) keeps the uniform beam's ratios. Higher modes ring quieter and die sooner.
const BAR_MODES = 4;
const BAR_TUNED = [1, 4, 9.9, 18.2];
const BAR_FREE = [1, 2.756, 5.404, 8.933];
const BAR_GAIN = [1, 0.55, 0.35, 0.2];
const BAR_TOP = 0.45; // no mode at or above this fraction of the sample rate
/** One step of the xorshift that seeds each pick, so every note is its own take and both engines play the same one. */
function xorshift(x: number): number {
  x = (x ^ (x << 13)) >>> 0;
  x = (x ^ (x >>> 17)) >>> 0;
  return (x ^ (x << 5)) >>> 0;
}

/** Trapezoidal SVF coefficients [a1, a2, a3] for cutoff 20 Hz * 2^(10 x). */
function svfCoefs(x: number, sr: number, out: Float64Array, at: number) {
  const fc = Math.min(20 * Math.pow(2, 10 * x), MAX_CUTOFF * sr);
  const g = Math.tan((Math.PI * fc) / sr);
  const a1 = 1 / (1 + g * (g + SQRT2));
  out[at] = a1; out[at + 1] = g * a1; out[at + 2] = g * g * a1;
}    // seconds for an analog note's vibrato to come in, as a player's would

/** A naive saw with PolyBLEP smoothing at the wrap: cheap, and no aliasing fizz. */
function saw(ph: number, dt: number): number {
  let y = 2 * ph - 1;
  if (ph < dt) { const x = ph / dt; y -= x + x - x * x - 1; }
  else if (ph > 1 - dt) { const x = (ph - 1) / dt; y -= x * x + x + x + 1; }
  return y;
}

/** A track's Shape into an engine; `last` is that track's, kept between calls so an emptied slot fades out. */
export function sendTrackEq(e: FmEngine, track: number, doc: EqDoc, last: EqBand[]) {
  sendEq(doc, last, (i, k, f, g, q, sl, on) => e.setTrackBand(track, i, k, f, g, q, sl, on));
}

/** A track's tap: none, out of the sum (an Amp insert or a web effect), or a copy for the page to listen to (its Shape's spectrum). */
export type Tap = boolean | "listen";
/** A tap as the native engines take it: 0 none, 1 out of the sum, 2 a copy. */
export const tapCode = (on: Tap) => (on === "listen" ? 2 : on ? 1 : 0);

export interface FmEngine {
  setParam(track: number, index: number, value: number): void;
  setMute(track: number, muted: boolean): void;
  setMaster(gain: number): void;
  /** Beats per minute, for tempo-synced LFOs. */
  setTempo(bpm: number): void;
  /**
   * Where the transport is, in beats; the sequencer sends it every tick while
   * playing. Synced LFOs that don't restart on notes take their phase from it,
   * so they sit on the grid. In between it runs on at the tempo.
   */
  setBeat(beats: number): void;
  /** Pitch bend for a track's sounding and future notes, in semitones (clamped to BEND_RANGE). */
  setBend(track: number, semitones: number): void;
  noteOn(track: number, id: number, midi: number, velocity: number): void;
  noteOff(track: number, id: number): void;
  allOff(): void;
  panic(): void;
  click(accent: boolean): void;
  /** One band of a track's Shape insert (as EqStage.setBand: slot, kind number, Hz, dB, Q, slope, on). */
  setTrackBand(track: number, band: number, kind: number, freq: number, gain: number, q: number, slope: number, on: boolean): void;
  /**
   * Tap a track for its Amp insert: while on (`true`), and render() is given `taps`, the track leaves the sum and the
   * send, and its chunk (after pan and Shape, before master) goes to `taps` in mono instead. `"listen"` taps it for
   * the page's ears only: the track stays in the sum and the send, and a copy of that chunk goes to `taps`.
   */
  setTap(track: number, on: Tap): void;
  /**
   * Interleaved stereo into `out` (length >= frames * 2). With `send`, also
   * the Space send bus: each track times its SEND, after pan, its insert and master.
   * With `taps` (length >= frames * TRACKS), each tapped track's mono chunk at
   * `taps[f * TRACKS + t]` (0 for a track not tapped), left out of `out` and `send`.
   * With `send2`, the desk's aux 2 bus the same way as `send`: each track times its SEND2.
   * With `keys` (laid out as `taps`), each track's sound the engine doesn't play (its clips, a plugin, a player): the
   * sidechain's follower hears it with the track's own voices, so it can drive a duck. It isn't mixed in.
   * With `sides` (length >= frames * TRACKS * 2) and `taps`, the two sides of each track tapped out of the sum too, at
   * `sides[(f * TRACKS + t) * 2]` and the one after: before PAN (what plays them pans what comes out), and as loud as
   * `taps` has them, so a track with no width is its tap on both.
   */
  render(out: Float32Array, frames: number, send?: Float32Array, taps?: Float32Array, send2?: Float32Array, keys?: Float32Array, sides?: Float32Array): void;
  /** [peakL, peakR, lowest limiter gain, NaN resets] since the last call. */
  meter(out: Float32Array): void;
  free?(): void;
}

const decayCoef = (seconds: number, sr: number) => Math.exp(LN_1000TH / (seconds * sr));

export class TsEngine implements FmEngine {
  private readonly sr: number;
  private readonly params = new Float64Array(TRACKS * NPARAMS);
  // derived per track
  private readonly atkInc = new Float64Array(TRACKS * OPS);
  private readonly decCoef = new Float64Array(TRACKS * OPS);
  private readonly relCoef = new Float64Array(TRACKS * OPS);
  private readonly pitchCoef = new Float64Array(TRACKS);
  private readonly noiseCoef = new Float64Array(TRACKS);
  private readonly panL = new Float64Array(TRACKS);
  private readonly panR = new Float64Array(TRACKS);
  private readonly muted = new Uint8Array(TRACKS);
  private readonly gainNow = new Float64Array(TRACKS);
  // analog voice, per track
  private readonly detUp = new Float64Array(TRACKS);
  private readonly fAtkInc = new Float64Array(TRACKS);
  private readonly fDecCoef = new Float64Array(TRACKS);
  private readonly glideCoef = new Float64Array(TRACKS);
  private readonly driveG = new Float64Array(TRACKS);
  private readonly driveNorm = new Float64Array(TRACKS);
  private readonly lfoPhase = new Float64Array(TRACKS);
  private readonly lastFreq = new Float64Array(TRACKS);
  private readonly bendMul = new Float64Array(TRACKS).fill(1);
  private tempo = 120;
  private beat = 0;
  // supersaw, per track: detune spread, centre and side gains, a level trim
  private readonly ssDet = new Float64Array(TRACKS);
  private readonly ssC = new Float64Array(TRACKS);
  private readonly ssS = new Float64Array(TRACKS);
  private readonly ssN = new Float64Array(TRACKS);
  // chorus: a delay line per track, its LFO phase and wet low-pass state; one write head for all
  private readonly chBuf = new Float64Array(TRACKS * CH_LEN);
  private readonly chPh = new Float64Array(TRACKS);
  private readonly chLp = new Float64Array(TRACKS);
  // phaser: each track's allpass states and its last output (the feedback)
  private readonly phZ = new Float64Array(TRACKS * PH_STAGES);
  private readonly phY = new Float64Array(TRACKS);
  private chW = 0;
  private readonly chK: number;
  // track filters: on flags, coefficients [a1, a2, a3] per track, state [ic1, ic2]
  private readonly lpOn = new Uint8Array(TRACKS);
  private readonly hpOn = new Uint8Array(TRACKS);
  private readonly lpK = new Float64Array(TRACKS * 3);
  private readonly hpK = new Float64Array(TRACKS * 3);
  private readonly lpS = new Float64Array(TRACKS * 2);
  private readonly hpS = new Float64Array(TRACKS * 2);
  // voices, struct of arrays: [track * VOICES + v]
  private readonly active = new Uint8Array(TRACKS * VOICES);
  private readonly gate = new Uint8Array(TRACKS * VOICES);
  private readonly vid = new Float64Array(TRACKS * VOICES);
  private readonly born = new Float64Array(TRACKS * VOICES);
  private readonly freq = new Float64Array(TRACKS * VOICES);
  private readonly amp = new Float64Array(TRACKS * VOICES);
  private readonly pitchEnv = new Float64Array(TRACKS * VOICES);
  private readonly noiseEnv = new Float64Array(TRACKS * VOICES);
  private readonly noiseLp = new Float64Array(TRACKS * VOICES);
  private readonly fb1 = new Float64Array(TRACKS * VOICES);
  private readonly fb2 = new Float64Array(TRACKS * VOICES);
  private readonly freqNow = new Float64Array(TRACKS * VOICES);
  private readonly saw1 = new Float64Array(TRACKS * VOICES);
  private readonly saw2 = new Float64Array(TRACKS * VOICES);
  private readonly subPh = new Float64Array(TRACKS * VOICES);
  private readonly ic1 = new Float64Array(TRACKS * VOICES);
  private readonly ic2 = new Float64Array(TRACKS * VOICES);
  // the ladder's last two stages, or the vowel filter's second formant
  private readonly ic3 = new Float64Array(TRACKS * VOICES);
  private readonly ic4 = new Float64Array(TRACKS * VOICES);
  private readonly fEnv = new Float64Array(TRACKS * VOICES);
  private readonly fStage = new Uint8Array(TRACKS * VOICES);
  private readonly vel = new Float64Array(TRACKS * VOICES);
  // the supersaw's seven phases: [(track * VOICES + v) * SAWS + i]
  private readonly ssPh = new Float64Array(TRACKS * VOICES * SAWS);
  // the plucked string: each voice's delay line [(track * VOICES + v) * STR_LEN + i], write head and last read
  private readonly strBuf = new Float64Array(TRACKS * VOICES * STR_LEN);
  private readonly strW = new Int32Array(TRACKS * VOICES);
  private readonly strZ = new Float64Array(TRACKS * VOICES);
  // the struck bar: each voice's resonators' last two outputs [(track * VOICES + v) * BAR_MODES + i], and each
  // track's per-sample radius for each mode while held and after note-off [track * BAR_MODES + i]
  private readonly barY1 = new Float64Array(TRACKS * VOICES * BAR_MODES);
  private readonly barY2 = new Float64Array(TRACKS * VOICES * BAR_MODES);
  private readonly barR = new Float64Array(TRACKS * BAR_MODES);
  private readonly barRr = new Float64Array(TRACKS * BAR_MODES);
  private readonly age = new Float64Array(TRACKS * VOICES);
  // blown brass: its tables, each voice's state and each track's bell
  private readonly brass: Brass;
  private readonly brZ = new Float64Array(TRACKS * VOICES * BRASS_Z);
  private readonly brK = new Float64Array(TRACKS * BRASS_K);
  // per-note drift: its start offset and envelope speed (-1..1), its wander's rate (Hz) and phase; the stack's pitch
  private readonly dOff = new Float64Array(TRACKS * VOICES);
  private readonly dEnv = new Float64Array(TRACKS * VOICES);
  private readonly dRate = new Float64Array(TRACKS * VOICES);
  private readonly dPh = new Float64Array(TRACKS * VOICES);
  private readonly spread = new Float64Array(TRACKS * VOICES).fill(1);
  private driftRng = DRIFT_SEED;
  // operators: [(track * VOICES + v) * OPS + op]
  private readonly phase = new Float64Array(TRACKS * VOICES * OPS);
  private readonly env = new Float64Array(TRACKS * VOICES * OPS);
  private readonly stage = new Uint8Array(TRACKS * VOICES * OPS); // 0 attack, 1 decay/sustain, 2 release
  private births = 0;
  private rng = 0x9e3779b9;
  private clickEnv = 0; private clickPhase = 0; private clickFreq = 0; private readonly clickCoef: number;
  private dcXL = 0; private dcYL = 0; private dcXR = 0; private dcYR = 0; private readonly dcR: number;
  private masterTarget = 0.25; private master = 0.25;
  private limEnv = 0; private readonly limRel: number;
  private peakL = 0; private peakR = 0; private minGain = 1; private nans = 0;
  // each track's Shape, its chunk while the insert filters it, and the chunk's dry sum and send
  private readonly inserts: TsEq[];
  private readonly insLive = new Uint8Array(TRACKS);
  // tracks whose chunk goes to render()'s `taps` (tapCode: 1 an Amp insert, instead of the sum; 2 a copy), and which do this chunk
  private readonly tapped = new Uint8Array(TRACKS);
  private readonly tapNow = new Uint8Array(TRACKS);
  private readonly tb = new Float64Array(TRACKS * CHUNK * 2);
  private readonly mix = new Float64Array(CHUNK * 2);
  private readonly snd = new Float64Array(CHUNK * 2);
  private readonly snd2 = new Float64Array(CHUNK * 2);
  // the sidechain: each track's level as a follower hears it (what a track set to duck under it reads), up and back
  private readonly duckEnv = new Float64Array(TRACKS);
  private readonly duckAtk: number; private readonly duckRel: number;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    this.brass = new Brass(sampleRate);
    this.duckAtk = Math.exp(-1 / (DUCK_ATTACK * sampleRate));
    this.duckRel = Math.exp(-1 / (DUCK_RELEASE * sampleRate));
    this.clickCoef = decayCoef(0.04, sampleRate);
    this.dcR = 1 - (TAU * 10) / sampleRate;
    this.limRel = Math.exp(-1 / (0.1 * sampleRate));
    this.chK = 1 - Math.exp((-TAU * CH_TONE) / sampleRate);
    this.inserts = Array.from({ length: TRACKS }, () => new TsEq(sampleRate));
    for (let t = 0; t < TRACKS; t++) for (let i = 0; i < NPARAMS; i++) this.setParam(t, i, 0);
  }

  setParam(track: number, index: number, value: number) {
    if (!(track >= 0 && track < TRACKS && index >= 0 && index < NPARAMS)) return;
    const t = track | 0, i = index | 0;
    const v = clampParam(i, value);
    this.params[t * NPARAMS + i] = v;
    const sr = this.sr;
    if (i < OPS * 6) {
      const op = (i / 6) | 0, f = i % 6;
      if (f === 2) this.atkInc[t * OPS + op] = 1 / (v * sr);
      else if (f === 3) this.decCoef[t * OPS + op] = decayCoef(v, sr);
      else if (f === 5) this.relCoef[t * OPS + op] = decayCoef(v, sr);
    } else if (i === P.PITCH_DECAY) this.pitchCoef[t] = decayCoef(v, sr);
    else if (i === P.NOISE_DECAY) this.noiseCoef[t] = decayCoef(v, sr);
    else if (i === P.PAN) {
      const angle = ((v + 1) * Math.PI) / 4;
      this.panL[t] = Math.cos(angle);
      this.panR[t] = Math.sin(angle);
    }
    else if (i === P.DETUNE) {
      this.detUp[t] = Math.pow(2, (v * 0.5) / 12);
      let d = 0;
      for (let c = 0; c < SS_CURVE.length; c++) d = d * v + SS_CURVE[c];
      this.ssDet[t] = d;
    }
    else if (i === P.SUPER) {
      const c = -0.55366 * v + 0.99785, sd = -0.73764 * v * v + 1.2841 * v + 0.044372;
      this.ssC[t] = c; this.ssS[t] = sd;
      // the saws' phases don't line up, so they add like noise: by RMS, trimmed to the two-saw level
      this.ssN[t] = 0.7 / Math.sqrt(c * c + 6 * sd * sd);
    }
    else if (i === P.FENV_ATTACK) this.fAtkInc[t] = 1 / (v * sr);
    else if (i === P.FENV_DECAY) this.fDecCoef[t] = decayCoef(v, sr);
    else if (i === P.GLIDE) this.glideCoef[t] = v > 0 ? Math.exp(-1 / (v * sr)) : 0;
    else if (i === P.HICUT) { this.lpOn[t] = v > 0.001 ? 1 : 0; svfCoefs(1 - v, sr, this.lpK, t * 3); }
    else if (i === P.LOCUT) { this.hpOn[t] = v > 0.001 ? 1 : 0; svfCoefs(v, sr, this.hpK, t * 3); }
    else if (i === P.DRIVE) { this.driveG[t] = 1 + 6 * v; this.driveNorm[t] = 1 / Math.tanh(1 + 6 * v); }
    if (i === P.decay(0) || i === P.release(0) || i === P.RES || i === P.WAVE) this.tuneBar(t);
    if (i === P.WAVE) this.brass.tune(v, this.brK, t * BRASS_K);
  }

  /** The struck bar's per-sample radius for each mode: op 1's decay (held) or the shorter of it and its release. */
  private tuneBar(t: number) {
    const p = t * NPARAMS, ratios = this.params[p + P.WAVE] >= 0.5 ? BAR_FREE : BAR_TUNED;
    // RES 0: a mode n times higher dies about n/2 times sooner (wood); 1: every mode rings as long (metal)
    const damp = 0.5 * (1 - this.params[p + P.RES]);
    const d = this.decCoef[t * OPS], r = Math.min(d, this.relCoef[t * OPS]);
    for (let i = 0; i < BAR_MODES; i++) {
      const s = 1 + (ratios[i] - 1) * damp;
      this.barR[t * BAR_MODES + i] = Math.pow(d, s);
      this.barRr[t * BAR_MODES + i] = Math.pow(r, s);
    }
  }

  /** Fill a voice's string with its pick: noise through a low-pass (CUTOFF and velocity), combed at the pick point (DETUNE). */
  private pluck(t: number, k: number, vel: number) {
    const p = t * NPARAMS, o = k * STR_LEN;
    const len = Math.min(Math.max(Math.round(this.sr / this.freqNow[k]), 2), STR_LEN - 2);
    const bright = Math.min(Math.max(this.params[p + P.CUTOFF] + this.params[p + P.VEL_TONE] * (vel - 0.5), 0.02), 1);
    const g = bright * bright;
    const pick = Math.max(1, Math.round(len * (0.05 + 0.45 * this.params[p + P.DETUNE])));
    this.strBuf.fill(0, o, o + STR_LEN);
    let x = (Math.imul(this.births >>> 0, 0x9e3779b1) ^ 0x6b43a9b5) >>> 0;
    if (x === 0) x = 1;
    let lp = 0, sum = 0;
    for (let n = 0; n < len; n++) {
      x = xorshift(x);
      lp += g * ((x / 4294967296) * 2 - 1 - lp);
      this.strBuf[o + n] = lp;
    }
    // plucked a fraction along the string: that fraction's harmonics are missing
    for (let n = len - 1; n >= pick; n--) this.strBuf[o + n] -= this.strBuf[o + n - pick];
    for (let n = 0; n < len; n++) sum += this.strBuf[o + n];
    const mean = sum / len;
    let peak = 0;
    for (let n = 0; n < len; n++) { const y = this.strBuf[o + n] - mean; this.strBuf[o + n] = y; if (Math.abs(y) > peak) peak = Math.abs(y); }
    const norm = peak > 1e-9 ? 1 / peak : 0;
    for (let n = 0; n < len; n++) this.strBuf[o + n] *= norm;
    this.strW[k] = len; this.strZ[k] = 0;
  }

  /** Ring a voice's bar: each mode starts as a sine at its own level; a harder mallet (CUTOFF and velocity) wakes the high ones. */
  private strike(t: number, k: number, vel: number) {
    const p = t * NPARAMS, ratios = this.params[p + P.WAVE] >= 0.5 ? BAR_FREE : BAR_TUNED;
    const hard = Math.min(Math.max(this.params[p + P.CUTOFF] + this.params[p + P.VEL_TONE] * (vel - 0.5), 0), 1);
    let a = 1;
    for (let i = 0; i < BAR_MODES; i++) {
      const f = this.freqNow[k] * ratios[i], o = k * BAR_MODES + i;
      this.barY1[o] = f < BAR_TOP * this.sr ? BAR_GAIN[i] * a * Math.sin((TAU * f) / this.sr) : 0;
      this.barY2[o] = 0;
      a *= hard;
    }
  }

  setMute(track: number, muted: boolean) { if (track >= 0 && track < TRACKS) this.muted[track | 0] = muted ? 1 : 0; }

  setMaster(gain: number) { this.masterTarget = Number.isFinite(gain) ? Math.min(Math.max(gain, 0), 1) : 0; }

  setTempo(bpm: number) { this.tempo = Number.isFinite(bpm) ? Math.min(Math.max(bpm, 20), 400) : 120; }

  setBeat(beats: number) { if (Number.isFinite(beats)) this.beat = Math.min(Math.max(beats, 0), 1e6); }

  setBend(track: number, semitones: number) {
    if (!(track >= 0 && track < TRACKS)) return;
    const s = Number.isFinite(semitones) ? Math.min(Math.max(semitones, -BEND_RANGE), BEND_RANGE) : 0;
    this.bendMul[track | 0] = Math.pow(2, s / 12);
  }

  noteOn(track: number, id: number, midi: number, velocity: number) {
    if (!(track >= 0 && track < TRACKS) || !Number.isFinite(midi) || !Number.isFinite(velocity)) return;
    const t = track | 0;
    const p = t * NPARAMS;
    const vel = Math.min(Math.max(velocity, 0), 1);
    const freq = 440 * Math.pow(2, (Math.min(Math.max(midi, 0), 127) - 69) / 12);
    const from = this.glideCoef[t] > 0 && this.lastFreq[t] > 0 ? this.lastFreq[t] : freq;
    this.lastFreq[t] = freq;
    if (this.params[p + P.LFO_RETRIG] >= 0.5) this.lfoPhase[t] = 0;
    const stack = this.params[p + P.STACK];
    if (stack > 0) {
      const up = Math.pow(2, (stack * STACK_CENTS) / 1200);
      this.start(t, id, freq, from, vel, up, STACK_GAIN, 0);
      this.start(t, id, freq, from, vel, 1 / up, STACK_GAIN, STACK_PHASE);
    } else this.start(t, id, freq, from, vel, 1, 1, 0);
  }

  /** One voice of a note: `mul` its pitch against the note's, `gain` its level, `ph` where its saws and operators start. */
  private start(t: number, id: number, freq: number, from: number, vel: number, mul: number, gain: number, ph: number) {
    let slot = 0, oldest = Infinity;
    for (let v = 0; v < VOICES; v++) {
      const k = t * VOICES + v;
      if (!this.active[k]) { slot = v; oldest = -1; break; }
      if (this.born[k] < oldest) { oldest = this.born[k]; slot = v; }
    }
    const k = t * VOICES + slot;
    const vs = this.params[t * NPARAMS + P.VEL];
    this.active[k] = 1; this.gate[k] = 1; this.vid[k] = id;
    this.born[k] = ++this.births;
    this.freq[k] = freq;
    this.freqNow[k] = from;
    this.spread[k] = mul;
    this.dOff[k] = this.nextDrift() * 2 - 1;
    this.dEnv[k] = this.nextDrift() * 2 - 1;
    this.dRate[k] = DRIFT_RATE + DRIFT_RATE_SPAN * this.nextDrift();
    this.dPh[k] = this.nextDrift();
    this.saw1[k] = ph; this.saw2[k] = 0.5 + ph; this.subPh[k] = 0;
    for (let i = 0; i < SAWS; i++) this.ssPh[k * SAWS + i] = SS_PHASE[i];
    this.ic1[k] = 0; this.ic2[k] = 0; this.ic3[k] = 0; this.ic4[k] = 0; this.fEnv[k] = 0; this.fStage[k] = 0;
    this.amp[k] = (1 - vs + vs * vel) * gain;
    this.vel[k] = vel; this.age[k] = 0;
    this.pitchEnv[k] = 1; this.noiseEnv[k] = 1; this.noiseLp[k] = 0;
    this.fb1[k] = 0; this.fb2[k] = 0;
    for (let op = 0; op < OPS; op++) {
      const o = k * OPS + op;
      this.phase[o] = ph; this.env[o] = 0; this.stage[o] = 0;
    }
    const mode = Math.round(this.params[t * NPARAMS + P.MODE]);
    if (mode === 4) {
      // the players start a third of a wave or so apart, so a section never speaks as one
      this.brZ.fill(0, k * BRASS_Z, (k + 1) * BRASS_Z);
      for (let i = 0; i < 4; i++) this.brZ[k * BRASS_Z + i] = this.nextDrift();
    } else if (mode >= 2) {
      // the string or bar is its own envelope: op 1's env tracks its fundamental's fall, to tell when it's done
      this.env[k * OPS] = 1; this.stage[k * OPS] = 1;
      if (mode === 2) this.pluck(t, k, vel); else this.strike(t, k, vel);
    }
  }

  noteOff(track: number, id: number) {
    if (!(track >= 0 && track < TRACKS)) return;
    const t = track | 0;
    for (let v = 0; v < VOICES; v++) {
      const k = t * VOICES + v;
      if (this.active[k] && this.gate[k] && this.vid[k] === id) this.release(k);
    }
  }

  allOff() { for (let k = 0; k < TRACKS * VOICES; k++) if (this.active[k] && this.gate[k]) this.release(k); }

  panic() {
    this.active.fill(0); this.gate.fill(0); this.env.fill(0);
    this.clickEnv = 0;
    this.dcXL = 0; this.dcYL = 0; this.dcXR = 0; this.dcYR = 0;
    this.limEnv = 0;
    this.lpS.fill(0); this.hpS.fill(0);
    this.chBuf.fill(0); this.chLp.fill(0); this.phZ.fill(0); this.phY.fill(0);
    this.duckEnv.fill(0);
    for (const q of this.inserts) q.reset();
  }

  setTrackBand(t: number, i: number, kind: number, freq: number, gain: number, q: number, slope: number, on: boolean) {
    if (t >= 0 && t < TRACKS) this.inserts[t].setBand(i, kind, freq, gain, q, slope, on);
  }

  click(accent: boolean) { this.clickFreq = accent ? 1760 : 1320; this.clickEnv = 0.3; this.clickPhase = 0; }

  private release(k: number) {
    this.gate[k] = 0;
    for (let op = 0; op < OPS; op++) this.stage[k * OPS + op] = 2;
  }

  private nextNoise(): number {
    let x = this.rng;
    x = (x ^ (x << 13)) >>> 0;
    x = (x ^ (x >>> 17)) >>> 0;
    x = (x ^ (x << 5)) >>> 0;
    this.rng = x;
    return (x / 4294967296) * 2 - 1;
  }

  /** 0..1 from the drift's own generator (xorshift, as the noise's). */
  private nextDrift(): number {
    let x = this.driftRng;
    x = (x ^ (x << 13)) >>> 0;
    x = (x ^ (x >>> 17)) >>> 0;
    x = (x ^ (x << 5)) >>> 0;
    this.driftRng = x;
    return x / 4294967296;
  }

  setTap(track: number, on: Tap) { if (track >= 0 && track < TRACKS) this.tapped[track | 0] = tapCode(on); }

  render(out: Float32Array, frames: number, send?: Float32Array, taps?: Float32Array, send2?: Float32Array, keys?: Float32Array, sides?: Float32Array) {
    const n = Math.min(sides ? (sides.length / TRACKS) >> 1 : Infinity, frames, out.length >> 1, send ? send.length >> 1 : Infinity, taps ? (taps.length / TRACKS) | 0 : Infinity, send2 ? send2.length >> 1 : Infinity, keys ? (keys.length / TRACKS) | 0 : Infinity);
    const sr = this.sr;
    const beatInc = this.tempo / 60 / sr;
    const { tb, mix, snd, snd2 } = this;
    for (let at = 0; at < n; at += CHUNK) {
      const k = Math.min(CHUNK, n - at);
      for (let t = 0; t < TRACKS; t++) { this.insLive[t] = this.inserts[t].live() ? 1 : 0; this.tapNow[t] = taps ? this.tapped[t] : 0; }
      for (let j = 0; j < k; j++) {
        let l = 0, r = 0, sl = 0, sr2 = 0, al = 0, ar = 0;
        for (let t = 0; t < TRACKS; t++) {
          const p = t * NPARAMS;
          const gainTarget = this.muted[t] ? 0 : this.params[p + P.GAIN];
          this.gainNow[t] += (gainTarget - this.gainNow[t]) * GAIN_SMOOTH;
          // a track tapped out of the sum is panned at its tap, so its two sides come out whole
          const out1 = this.tapNow[t] === 1, pl = out1 ? 1 : this.panL[t], pr = out1 ? 1 : this.panR[t];
          const algo = this.params[p + P.ALGO] | 0;
          const carriers = CARRIERS[algo];
          const nc = carriers[0] + carriers[1] + carriers[2] + carriers[3];
          const fbAmt = this.params[p + P.FEEDBACK] * FB_DEPTH;
          const pitchAmt = this.params[p + P.PITCH_AMT];
          const noise = this.params[p + P.NOISE];
          const tone = 0.05 + 0.95 * this.params[p + P.NOISE_TONE];
          // the LFO runs for every track, every frame, so it's free-running across
          // notes; a synced one that doesn't restart on notes follows the transport
          const sync = this.params[p + P.LFO_SYNC] | 0;
          if (sync > 0 && this.params[p + P.LFO_RETRIG] < 0.5) { const q = this.beat / LFO_DIVS[sync]; this.lfoPhase[t] = q - Math.floor(q); }
          const lph = this.lfoPhase[t], shape = this.params[p + P.LFO_SHAPE] | 0;
          const lfo = shape === 0 ? Math.sin(TAU * lph) : shape === 1 ? 1 - 4 * Math.abs(lph - 0.5) : shape === 2 ? 1 - 2 * lph : lph < 0.5 ? 1 : -1;
          const rate = sync > 0 ? this.tempo / 60 / LFO_DIVS[sync] : this.params[p + P.LFO_RATE];
          let lp = this.lfoPhase[t] + rate / sr;
          lp -= Math.floor(lp);
          this.lfoPhase[t] = lp;
          const vmode = Math.round(this.params[p + P.MODE]);
          const analog = vmode === 1;
          const strDamp = 0.5 - 0.45 * this.params[p + P.RES]; // the string's loop low-pass: 0.5 dark, 0.05 bright
          const barRatios = this.params[p + P.WAVE] >= 0.5 ? BAR_FREE : BAR_TUNED;
          const vibAmt = this.params[p + P.LFO_PITCH];
          const velTone = this.params[p + P.VEL_TONE];
          const cutOct = this.params[p + P.CUTOFF] * 10 + this.params[p + P.LFO_CUT] * 4 * lfo;
          const fenvOct = this.params[p + P.FENV_AMT] * 6;
          const k2 = 2 - 1.8 * this.params[p + P.RES]; // resonance tops out near Q 5, musical not screaming
          const sub = this.params[p + P.SUB];
          const drive = this.params[p + P.DRIVE] > 0;
          const ftype = this.params[p + P.FILTER] | 0;
          const wave = this.params[p + P.WAVE];
          const supersaw = this.params[p + P.SUPER] > 0;
          const fold = this.params[p + P.FOLD];
          const pw = 0.5 - 0.45 * this.params[p + P.PWM] * (0.5 + 0.5 * lfo);
          const kq = 3.9 * this.params[p + P.RES]; // ladder feedback: self-oscillation starts at 4
          const kd = DL_K * this.params[p + P.RES];
          const kv = 0.5 - 0.4 * this.params[p + P.RES]; // vowel band-pass damping: Q 2 to 10
          const bend = this.bendMul[t];
          const fmWob = 1 + this.params[p + P.LFO_CUT] * lfo; // FM: the LFO moves modulation depth
          const drift = this.params[p + P.DRIFT];
          let mono = 0;
          for (let v = 0; v < VOICES; v++) {
            const k = t * VOICES + v;
            if (!this.active[k]) continue;
            // the note's own pitch (the stack's detune, its drift) and how fast its envelope runs (1 as set)
            let dm = this.spread[k], jit = 1;
            if (drift > 0) {
              dm *= Math.pow(2, (drift * (DRIFT_CENTS * this.dOff[k] + DRIFT_WANDER * Math.sin(TAU * this.dPh[k]))) / 1200);
              let q = this.dPh[k] + this.dRate[k] / sr; q -= Math.floor(q); this.dPh[k] = q;
              jit = 1 + drift * DRIFT_ENV * this.dEnv[k];
            }
            const pm = (pitchAmt > 0 ? Math.pow(2, (pitchAmt * this.pitchEnv[k]) / 12) : 1) * dm;
            this.pitchEnv[k] *= this.pitchCoef[t];
            this.freqNow[k] = this.freq[k] + (this.freqNow[k] - this.freq[k]) * this.glideCoef[t];
            if (vmode === 4) {
              const oi = k * OPS, ti = t * OPS, zo = k * BRASS_Z, age = this.age[k];
              this.age[k] = age + 1 / sr;
              const x = Math.min(Math.max(this.params[p + P.CUTOFF] + this.params[p + P.LFO_CUT] * 0.4 * lfo + velTone * 2 * (this.vel[k] - 0.75), 0), 1);
              let e = this.env[oi];
              const st = this.stage[oi];
              if (st === 0) {
                // harder speaks sooner; the start is a swell, not a ramp
                const up = Math.min(this.brZ[zo + 4] + (this.atkInc[ti] * jit) / (1.6 - 1.2 * x), 1);
                this.brZ[zo + 4] = up;
                e = up * up * (3 - 2 * up);
                if (up >= 1) this.stage[oi] = 1;
              } else if (st === 1) {
                const s = this.params[p + P.sustain(0)];
                e = s + (e - s) * this.decCoef[ti];
              } else e *= this.relCoef[ti];
              this.env[oi] = e;
              const settle = Math.exp(-age / 0.09), fade = Math.min(Math.max((age - 0.42) / 0.5, 0), 1) * lfo;
              // a held note is fed, so it opens as it goes
              const body = (0.78 + (0.2 + x * x) * this.params[p + P.RES] * settle) * (0.9 + 0.24 * Math.pow(Math.min(1, age / 1.8), 1.6));
              const cents = fade * vibAmt * 50 - (60 + 120 * x) * this.params[p + P.FENV_AMT] * Math.exp(-age / 0.024) + 12 * Math.sin(age * 95) * Math.exp(-age / 0.035);
              const lag = 1 / (1 + sr * this.params[p + P.FENV_ATTACK] * (1.45 - 1.05 * x));
              let y = this.brass.step(this.brZ, zo, this.brK, t * BRASS_K, this.freqNow[k] * pm * bend * Math.pow(2, cents / 1200), e * body, x, lag, settle,
                fade * Math.min(1, vibAmt * 3), this.nextNoise(), wave, this.params[p + P.DETUNE], sub, noise * (6.8 - 4.8 * x), this.params[p + P.NOISE_TONE]);
              if (drive) y = Math.tanh(y * this.driveG[t]) * this.driveNorm[t];
              mono += y * this.params[p + P.level(0)] * this.amp[k];
              if (st !== 0 && e < SILENT) this.active[k] = 0;
              continue;
            }
            if (vmode >= 2) {
              const oi = k * OPS, ti = t * OPS;
              const released = this.stage[oi] === 2;
              // the per-sample loss: op 1's decay while held, the shorter of decay and release once let go
              const c = released ? Math.min(this.decCoef[ti], this.relCoef[ti]) : this.decCoef[ti];
              const base = this.freqNow[k] * pm * bend;
              let y = 0;
              if (vmode === 2) {
                const o = k * STR_LEN, w = this.strW[k];
                const d = Math.min(Math.max(sr / base - strDamp, 2), STR_LEN - 2);
                let pos = w - d;
                if (pos < 0) pos += STR_LEN;
                if (pos >= STR_LEN) pos -= STR_LEN; // a hair under 0, rounded up to the end
                const i0 = Math.floor(pos), fr = pos - i0, i1 = i0 + 1 === STR_LEN ? 0 : i0 + 1;
                y = this.strBuf[o + i0] + (this.strBuf[o + i1] - this.strBuf[o + i0]) * fr;
                // a sample goes round once a period, so it loses a period's worth: c to the period in samples
                this.strBuf[o + w] = ((1 - strDamp) * y + strDamp * this.strZ[k]) * Math.pow(c, d + strDamp);
                this.strZ[k] = y;
                this.strW[k] = w + 1 === STR_LEN ? 0 : w + 1;
              } else {
                const rs = released ? this.barRr : this.barR;
                for (let i = 0; i < BAR_MODES; i++) {
                  const f = base * barRatios[i];
                  if (f >= BAR_TOP * sr) continue;
                  const o = k * BAR_MODES + i, r = rs[t * BAR_MODES + i];
                  const yn = 2 * r * Math.cos((TAU * f) / sr) * this.barY1[o] - r * r * this.barY2[o];
                  this.barY2[o] = this.barY1[o]; this.barY1[o] = yn;
                  y += yn;
                }
                y *= 0.6;
              }
              const e = this.env[oi] * c;
              this.env[oi] = e;
              // noise: the pick's scrape or the mallet's knock, its own short burst as on the FM voice
              let ns = 0;
              if (noise > 0) {
                const nl = this.noiseLp[k] + tone * (this.nextNoise() - this.noiseLp[k]);
                this.noiseLp[k] = nl;
                ns = nl * this.noiseEnv[k] * noise;
                this.noiseEnv[k] *= this.noiseCoef[t];
              }
              mono += (y * this.params[p + P.level(0)] + ns) * this.amp[k];
              if (e < SILENT && (noise <= 0 || this.noiseEnv[k] < SILENT)) this.active[k] = 0;
              continue;
            }
            if (analog) {
              const fade = Math.min(this.age[k] / VIB_FADE, 1);
              this.age[k] += 1 / sr;
              const vib = vibAmt > 0 ? Math.pow(2, (lfo * vibAmt * 0.5 * fade) / 12) : 1;
              const base = this.freqNow[k] * pm * vib * bend;
              // amp envelope: operator 1's
              const oi = k * OPS, ti = t * OPS;
              let e = this.env[oi];
              const st = this.stage[oi];
              let attacking = false;
              if (st === 0) {
                e += this.atkInc[ti] * jit;
                if (e >= 1) { e = 1; this.stage[oi] = 1; }
                attacking = true;
              } else if (st === 1) {
                const s = this.params[p + P.sustain(0)];
                e = s + (e - s) * (jit === 1 ? this.decCoef[ti] : 1 - (1 - this.decCoef[ti]) * jit);
              } else e *= jit === 1 ? this.relCoef[ti] : 1 - (1 - this.relCoef[ti]) * jit;
              this.env[oi] = e;
              // filter envelope: attack, then decay to nothing
              let fe = this.fEnv[k];
              if (this.fStage[k] === 0) {
                fe += this.fAtkInc[t];
                if (fe >= 1) { fe = 1; this.fStage[k] = 1; }
              } else fe *= this.fDecCoef[t];
              this.fEnv[k] = fe;
              // oscillators
              const dt1 = (base * this.detUp[t]) / sr, dt2 = base / this.detUp[t] / sr;
              let s1 = saw(this.saw1[k], dt1), s2 = saw(this.saw2[k], dt2);
              let ss = 0;
              if (supersaw) {
                // seven saws spread by the detune curve, the centre one against the six around it
                for (let i = 0; i < SAWS; i++) {
                  const o = k * SAWS + i, dt = (base * (1 + SS_OFF[i] * this.ssDet[t])) / sr;
                  ss += saw(this.ssPh[o], dt) * (i === 3 ? this.ssC[t] : this.ssS[t]);
                  let w = this.ssPh[o] + dt; w -= Math.floor(w); this.ssPh[o] = w;
                }
                ss *= this.ssN[t];
              } else if (wave > 0) {
                // a pulse is a saw minus a saw shifted by the width
                let w = this.saw1[k] + pw; w -= Math.floor(w);
                s1 -= saw(w, dt1) * wave;
                w = this.saw2[k] + pw; w -= Math.floor(w);
                s2 -= saw(w, dt2) * wave;
              }
              let q = this.saw1[k] + dt1; q -= Math.floor(q); this.saw1[k] = q;
              q = this.saw2[k] + dt2; q -= Math.floor(q); this.saw2[k] = q;
              const sv = Math.sin(TAU * this.subPh[k]) * sub;
              q = this.subPh[k] + (base * 0.5) / sr; q -= Math.floor(q); this.subPh[k] = q;
              let x = (supersaw ? ss : (s1 + s2) * 0.5) + sv;
              // noise goes into the filter here (bow and breath), held by the amp envelope
              if (noise > 0) {
                const nl = this.noiseLp[k] + tone * (this.nextNoise() - this.noiseLp[k]);
                this.noiseLp[k] = nl;
                x += nl * noise;
              }
              // wavefolder: a sine fold, the textbook West Coast shaper; past +-1 the wave turns back on itself
              if (fold > 0) x = Math.sin(x * (1 + 6 * fold) * Math.PI * 0.5);
              // resonant low-pass: a trapezoidal state-variable filter, stable at any cutoff
              const velOct = velTone * 3 * (2 * this.vel[k] - 1);
              const oct = cutOct + fenvOct * fe + velOct;
              let f2: number;
              if (ftype === 2) {
                // vowel: two formant band-passes, their centres slid along the vowel table by the cutoff
                const pos = Math.min(Math.max(oct / 10, 0), 1) * 4;
                const vi = Math.min(Math.floor(pos), 3), fr = pos - vi;
                const fa = Math.min(VOWEL_F1[vi] * Math.pow(VOWEL_F1[vi + 1] / VOWEL_F1[vi], fr), MAX_CUTOFF * sr);
                const fb = Math.min(VOWEL_F2[vi] * Math.pow(VOWEL_F2[vi + 1] / VOWEL_F2[vi], fr), MAX_CUTOFF * sr);
                let g = Math.tan((Math.PI * fa) / sr);
                let a1 = 1 / (1 + g * (g + kv)), a2 = g * a1, a3 = g * a2;
                let v3 = x - this.ic2[k];
                const b1 = a1 * this.ic1[k] + a2 * v3;
                let v2 = this.ic2[k] + a2 * this.ic1[k] + a3 * v3;
                this.ic1[k] = 2 * b1 - this.ic1[k];
                this.ic2[k] = 2 * v2 - this.ic2[k];
                g = Math.tan((Math.PI * fb) / sr);
                a1 = 1 / (1 + g * (g + kv)); a2 = g * a1; a3 = g * a2;
                v3 = x - this.ic4[k];
                const b2 = a1 * this.ic3[k] + a2 * v3;
                v2 = this.ic4[k] + a2 * this.ic3[k] + a3 * v3;
                this.ic3[k] = 2 * b2 - this.ic3[k];
                this.ic4[k] = 2 * v2 - this.ic4[k];
                f2 = (b1 + 0.7 * b2) * kv * 2.5;
              } else {
                const fc = Math.min(Math.max(20 * Math.pow(2, oct), 20), MAX_CUTOFF * sr);
                if (ftype === 3) {
                  // diode ladder: trapezoidal stages, the coupled system solved back to front each
                  // sample (y4 from y3, y3 from y2...), then the feedback through a tanh on the input
                  const g = Math.tan((Math.PI * fc) / (sr * SQRT2)), g4 = 2 * g;
                  const a4 = g4 / (1 + g4), b4 = this.ic4[k] / (1 + g4);
                  let d = 1 + 2 * g - g * a4;
                  const a3 = g / d, b3 = (this.ic3[k] + g * b4) / d;
                  d = 1 + 2 * g - g * a3;
                  const a2 = g / d, b2 = (this.ic2[k] + g * b3) / d;
                  d = 1 + 2 * g - g * a2;
                  const a1 = g / d, b1 = (this.ic1[k] + g * b2) / d;
                  const G = a1 * a2 * a3 * a4, S = ((b1 * a2 + b2) * a3 + b3) * a4 + b4;
                  const u = Math.tanh((x * (1 + 0.3 * kd) - kd * S) / (1 + kd * G));
                  const y1 = a1 * u + b1, y2 = a2 * y1 + b2, y3 = a3 * y2 + b3;
                  f2 = a4 * y3 + b4;
                  this.ic1[k] = 2 * y1 - this.ic1[k]; this.ic2[k] = 2 * y2 - this.ic2[k];
                  this.ic3[k] = 2 * y3 - this.ic3[k]; this.ic4[k] = 2 * f2 - this.ic4[k];
                } else if (ftype === 1) {
                  const g = Math.tan((Math.PI * fc) / sr);
                  // ladder: four zero-delay one-poles, the feedback solved, then tanh on the input
                  const G = g / (1 + g), H = 1 - G;
                  const S = G * G * G * H * this.ic1[k] + G * G * H * this.ic2[k] + G * H * this.ic3[k] + H * this.ic4[k];
                  const u = Math.tanh((x * (1 + 0.5 * kq) - kq * S) / (1 + kq * G * G * G * G));
                  let vv = (u - this.ic1[k]) * G; const y1 = vv + this.ic1[k]; this.ic1[k] = y1 + vv;
                  vv = (y1 - this.ic2[k]) * G; const y2 = vv + this.ic2[k]; this.ic2[k] = y2 + vv;
                  vv = (y2 - this.ic3[k]) * G; const y3 = vv + this.ic3[k]; this.ic3[k] = y3 + vv;
                  vv = (y3 - this.ic4[k]) * G; f2 = vv + this.ic4[k]; this.ic4[k] = f2 + vv;
                } else {
                  const g = Math.tan((Math.PI * fc) / sr);
                  const a1 = 1 / (1 + g * (g + k2)), a2 = g * a1, a3 = g * a2;
                  const v3 = x - this.ic2[k];
                  const v1 = a1 * this.ic1[k] + a2 * v3;
                  f2 = this.ic2[k] + a2 * this.ic1[k] + a3 * v3;
                  this.ic1[k] = 2 * v1 - this.ic1[k];
                  this.ic2[k] = 2 * f2 - this.ic2[k];
                }
              }
              const y = drive ? Math.tanh(f2 * this.driveG[t]) * this.driveNorm[t] : f2;
              mono += y * e * this.params[p + P.level(0)] * this.amp[k];
              if (!attacking && e < SILENT) this.active[k] = 0;
              continue;
            }
            const base = this.freqNow[k] * pm * bend;
            const mv = (1 + velTone * (2 * this.vel[k] - 1)) * fmWob;
            // operators 4..1 (indices 3..0); oN holds this sample's output of operator N+1
            let o3 = 0, o2 = 0, o1 = 0;
            let carrierSum = 0, loudest = 0, attacking = false;
            for (let op = OPS - 1; op >= 0; op--) {
              const oi = k * OPS + op, ti = t * OPS + op;
              // envelope
              let e = this.env[oi];
              const st = this.stage[oi];
              if (st === 0) {
                e += this.atkInc[ti] * jit;
                if (e >= 1) { e = 1; this.stage[oi] = 1; }
                attacking = true;
              } else if (st === 1) {
                const s = this.params[p + P.sustain(op)];
                e = s + (e - s) * (jit === 1 ? this.decCoef[ti] : 1 - (1 - this.decCoef[ti]) * jit);
              } else e *= jit === 1 ? this.relCoef[ti] : 1 - (1 - this.relCoef[ti]) * jit;
              this.env[oi] = e;
              // modulation input for this operator
              let mod: number;
              if (op === 3) mod = (this.fb1[k] + this.fb2[k]) * 0.5 * fbAmt;
              else if (algo === 0) mod = (op === 2 ? o3 : op === 1 ? o2 : o1) * MOD_DEPTH;
              else if (algo === 1) mod = op === 2 ? o3 * MOD_DEPTH : op === 0 ? o1 * MOD_DEPTH : 0;
              else if (algo === 2) mod = op === 0 ? (o1 + o2 + o3) * MOD_DEPTH : 0;
              else mod = 0;
              mod *= mv;
              const ph = this.phase[oi];
              const y = Math.sin(TAU * (ph + mod)) * e * this.params[p + P.level(op)];
              let np = ph + (base * this.params[p + P.ratio(op)]) / sr;
              np -= Math.floor(np);
              this.phase[oi] = np;
              if (op === 3) { this.fb2[k] = this.fb1[k]; this.fb1[k] = y; o3 = y; }
              else if (op === 2) o2 = y;
              else if (op === 1) o1 = y;
              if (carriers[op]) { carrierSum += y; if (e > loudest) loudest = e; }
            }
            let ns = 0;
            if (noise > 0) {
              const lp = this.noiseLp[k] + tone * (this.nextNoise() - this.noiseLp[k]);
              this.noiseLp[k] = lp;
              ns = lp * this.noiseEnv[k] * noise;
              this.noiseEnv[k] *= this.noiseCoef[t];
              if (this.noiseEnv[k] > loudest) loudest = this.noiseEnv[k];
            }
            mono += (carrierSum / nc + ns) * this.amp[k];
            if (!attacking && loudest < SILENT) this.active[k] = 0;
          }
          if (this.lpOn[t]) {
            const c = t * 3, z = t * 2;
            const v3 = mono - this.lpS[z + 1];
            const v1 = this.lpK[c] * this.lpS[z] + this.lpK[c + 1] * v3;
            const v2 = this.lpS[z + 1] + this.lpK[c + 1] * this.lpS[z] + this.lpK[c + 2] * v3;
            this.lpS[z] = 2 * v1 - this.lpS[z];
            this.lpS[z + 1] = 2 * v2 - this.lpS[z + 1];
            mono = v2;
          }
          if (this.hpOn[t]) {
            const c = t * 3, z = t * 2;
            const v3 = mono - this.hpS[z + 1];
            const v1 = this.hpK[c] * this.hpS[z] + this.hpK[c + 1] * v3;
            const v2 = this.hpS[z + 1] + this.hpK[c + 1] * this.hpS[z] + this.hpK[c + 2] * v3;
            this.hpS[z] = 2 * v1 - this.hpS[z];
            this.hpS[z + 1] = 2 * v2 - this.hpS[z + 1];
            mono = mono - SQRT2 * v1 - v2;
          }
          mono *= this.gainNow[t];
          // the sidechain: what this track sounds like now goes to its follower; ducked under another, it drops by
          // that one's (a track before this one is this frame's, after it the last frame's: one sample, unheard)
          const lvl = Math.abs(keys ? mono + keys[(at + j) * TRACKS + t] : mono);
          const from = (this.params[p + P.DUCK_FROM] | 0) - 1;
          if (from >= 0 && from !== t) mono *= 1 - this.params[p + P.DUCK] * Math.min(this.duckEnv[from] * DUCK_SENS, 1);
          const de = this.duckEnv[t];
          this.duckEnv[t] = lvl + (de - lvl) * (lvl > de ? this.duckAtk : this.duckRel);
          const cb = t * CH_LEN;
          this.chBuf[cb + this.chW] = mono;
          let ml: number, mr: number;
          const cm = this.params[p + P.CHORUS] | 0;
          if (cm > 0) {
            const cp = this.chPh[t];
            const tri = 1 - 4 * Math.abs(cp - 0.5);
            let q = cp + CH_RATE[cm] / sr; q -= Math.floor(q); this.chPh[t] = q;
            if (cm === 7) {
              const s = Math.sin(2 * Math.PI * cp);
              ml = mono * (1 - PAN_DEPTH * (0.5 + 0.5 * s)) * pl;
              mr = mono * (1 - PAN_DEPTH * (0.5 - 0.5 * s)) * pr;
            } else if (cm === 6) {
              // the rotary speaker: one tap per mic, a quarter turn apart, each swinging in pitch and loudness
              const lo = CH_MIN[6] * sr * 0.001, sw = (CH_MAX[6] - CH_MIN[6]) * sr * 0.001;
              const tap = (ph: number) => {
                const s = Math.sin(2 * Math.PI * ph), rp = this.chW - (lo + sw * (0.5 + 0.5 * s)) + CH_LEN;
                const ri = Math.floor(rp), fr = rp - ri;
                const i0 = ri >= CH_LEN ? ri - CH_LEN : ri, i1 = i0 + 1 === CH_LEN ? 0 : i0 + 1;
                // nearest the mic (shortest delay, s = -1) it's loudest
                return (this.chBuf[cb + i0] + (this.chBuf[cb + i1] - this.chBuf[cb + i0]) * fr) * (1 - ROT_AM * (0.5 + 0.5 * s));
              };
              const qr = cp + 0.25 - Math.floor(cp + 0.25);
              ml = (mono * ROT_DRY + tap(cp) * ROT_WET) * pl;
              mr = (mono * ROT_DRY + tap(qr) * ROT_WET) * pr;
            } else if (cm === 5) {
              // phaser
              const g = Math.tan((Math.PI * PH_LO * Math.pow(PH_HI / PH_LO, 0.5 + 0.5 * tri)) / sr);
              const a = (g - 1) / (g + 1);
              let y = mono + PH_FB * (this.phY[t] - mono);
              for (let s = 0; s < PH_STAGES; s++) {
                const z = t * PH_STAGES + s, o = a * y + this.phZ[z];
                this.phZ[z] = y - a * o;
                y = o;
              }
              this.phY[t] = y;
              const w = 0.5 * (mono + y);
              ml = w * pl; mr = w * pr;
            } else {
              const d = (CH_MIN[cm] + (CH_MAX[cm] - CH_MIN[cm]) * (0.5 + 0.5 * tri)) * sr * 0.001;
              const rp = this.chW - d + CH_LEN;
              const ri = Math.floor(rp), fr = rp - ri;
              const i0 = ri >= CH_LEN ? ri - CH_LEN : ri, i1 = i0 + 1 === CH_LEN ? 0 : i0 + 1;
              const raw = this.chBuf[cb + i0] + (this.chBuf[cb + i1] - this.chBuf[cb + i0]) * fr;
              if (cm === 4) {
                // flanger: what goes into the line now carries some of what came out
                this.chBuf[cb + this.chW] = mono + FL_FB * (raw - mono);
                const w = 0.5 * (mono + raw);
                ml = w * pl; mr = w * pr;
              } else {
                const wet = this.chLp[t] + this.chK * (raw - this.chLp[t]);
                this.chLp[t] = wet;
                ml = (mono + wet * CH_WET) * pl;
                mr = (mono - wet * CH_WET) * pr;
              }
            }
          } else { ml = mono * pl; mr = mono * pr; }
          // a track with a Shape waits in its own chunk; the rest go straight into the sum
          if (this.insLive[t] || this.tapNow[t]) { const o = (t * CHUNK + j) * 2; tb[o] = ml; tb[o + 1] = mr; continue; }
          l += ml;
          r += mr;
          const sa = this.params[p + P.SEND];
          sl += ml * sa;
          sr2 += mr * sa;
          const sb = this.params[p + P.SEND2];
          al += ml * sb;
          ar += mr * sb;
        }
        this.chW = this.chW + 1 === CH_LEN ? 0 : this.chW + 1;
        this.beat += beatInc;
        if (this.clickEnv > SILENT) {
          const c = Math.sin(TAU * this.clickPhase) * this.clickEnv;
          this.clickPhase += this.clickFreq / sr;
          this.clickPhase -= Math.floor(this.clickPhase);
          this.clickEnv *= this.clickCoef;
          l += c; r += c;
        }
        mix[j * 2] = l; mix[j * 2 + 1] = r; snd[j * 2] = sl; snd[j * 2 + 1] = sr2; snd2[j * 2] = al; snd2[j * 2 + 1] = ar;
      }
      // each Shape on its track's chunk, then into the sum and the send, track by track
      // a tapped one (after its Shape) out to its amp in mono, centred as the amp hears a take
      for (let t = 0; t < TRACKS; t++) {
        if (!this.insLive[t] && !this.tapNow[t]) continue;
        const buf = tb.subarray(t * CHUNK * 2, (t * CHUNK + k) * 2);
        if (this.insLive[t]) this.inserts[t].insert(buf, k);
        if (this.tapNow[t] === 1) continue;
        const sa = this.params[t * NPARAMS + P.SEND], sb = this.params[t * NPARAMS + P.SEND2];
        for (let j = 0; j < k * 2; j++) { mix[j] += buf[j]; snd[j] += buf[j] * sa; snd2[j] += buf[j] * sb; }
      }
      if (taps) {
        for (let t = 0; t < TRACKS; t++) {
          const o = t * CHUNK * 2, out1 = this.tapNow[t] === 1, pl = out1 ? this.panL[t] : 1, pr = out1 ? this.panR[t] : 1, g = (pl + pr) * Math.SQRT1_2;
          for (let j = 0; j < k; j++) {
            let y = this.tapNow[t] ? (tb[o + j * 2] * pl + tb[o + j * 2 + 1] * pr) * Math.SQRT1_2 : 0;
            // the NaN guard, for a track the master never sees (a listened one's copy is only zeroed: the master counts it)
            if (!Number.isFinite(y)) { if (this.tapNow[t] === 1) { this.nans++; this.panic(); tb[o + j * 2] = tb[o + j * 2 + 1] = 0; } y = 0; }
            taps[(at + j) * TRACKS + t] = y;
            if (sides) { const i = ((at + j) * TRACKS + t) * 2; sides[i] = out1 ? tb[o + j * 2] * g : 0; sides[i + 1] = out1 ? tb[o + j * 2 + 1] * g : 0; }
          }
        }
      }
      for (let j = 0; j < k; j++) {
        const f = at + j;
        let l = mix[j * 2], r = mix[j * 2 + 1];
        const sl = snd[j * 2], sr2 = snd[j * 2 + 1];
        // DC blocker
        const yl = l - this.dcXL + this.dcR * this.dcYL;
        this.dcXL = l; this.dcYL = yl;
        const yr = r - this.dcXR + this.dcR * this.dcYR;
        this.dcXR = r; this.dcYR = yr;
        this.master += (this.masterTarget - this.master) * MASTER_SMOOTH;
        l = yl * this.master; r = yr * this.master;
        // NaN guard
        if (!Number.isFinite(l) || !Number.isFinite(r)) {
          this.nans++;
          this.panic();
          l = 0; r = 0;
        }
        // limiter: instant attack, 100 ms release
        const pk = Math.max(Math.abs(l), Math.abs(r));
        this.limEnv = pk > this.limEnv ? pk : pk + (this.limEnv - pk) * this.limRel;
        const g = this.limEnv > CEILING ? CEILING / this.limEnv : 1;
        if (g < this.minGain) this.minGain = g;
        l = Math.min(Math.max(l * g, -CEILING), CEILING);
        r = Math.min(Math.max(r * g, -CEILING), CEILING);
        if (Math.abs(l) > this.peakL) this.peakL = Math.abs(l);
        if (Math.abs(r) > this.peakR) this.peakR = Math.abs(r);
        out[f * 2] = l;
        out[f * 2 + 1] = r;
        if (send) {
          const a = sl * this.master, b = sr2 * this.master;
          const ok = Number.isFinite(a) && Number.isFinite(b);
          send[f * 2] = ok ? Math.min(Math.max(a, -1), 1) : 0;
          send[f * 2 + 1] = ok ? Math.min(Math.max(b, -1), 1) : 0;
        }
        if (send2) {
          const a = snd2[j * 2] * this.master, b = snd2[j * 2 + 1] * this.master;
          const ok = Number.isFinite(a) && Number.isFinite(b);
          send2[f * 2] = ok ? Math.min(Math.max(a, -1), 1) : 0;
          send2[f * 2 + 1] = ok ? Math.min(Math.max(b, -1), 1) : 0;
        }
      }
    }
  }

  meter(out: Float32Array) {
    out[0] = this.peakL; out[1] = this.peakR; out[2] = this.minGain; out[3] = this.nans;
    this.peakL = 0; this.peakR = 0; this.minGain = 1;
  }
}
