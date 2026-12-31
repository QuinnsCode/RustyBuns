//! FM DAW engine: each track is 4-op FM, a plucked string, a struck bar or the analog voice (detuned saws,
//! pulses or a supersaw + sub, wavefolder, resonant filters incl. a diode
//! ladder, filter envelope, LFO, glide, drive; chorus, flanger or phaser). Mirrors
//! src/engine/engine.ts line for line (f64 inside, f32
//! out) so the golden test can hold both to the same output.
//!
//! One crate, two builds: a cdylib for the desktop host (bun:ffi, used by the
//! golden test and the host benchmark) and wasm32-unknown-unknown for the
//! AudioWorklet, where it renders live audio. Both use the same `extern "C"`
//! surface; the wasm build adds fm_alloc/fm_dealloc so JS can own buffers in
//! linear memory.
//!
//! `fm_render` is the hot path: no allocation, no locks.
//!
//! `eq` is Shape: the master EQ, with its own `fm_eq_*` surface, and each
//! track's insert inside the engine (`fm_track_eq_set`).
//! `remote` plays someone else's sound on the beat it was stamped with (`fm_remote_*`).
//! `circuit` is the circuit amp (packages/gear/src/circuit/mna.ts and rig.ts), with `fm_amp_*`: the f64 build of the
//! `q_amp` crate (crates/q_amp, which also builds in f32 and without std for a DSP chip).
//! `clap`, `vst3` and `au` host a player's own CLAP, VST3 or (macOS) Audio Unit plugin on the desktop, all behind `hosted` (`fm_plugin_*`);
//! the wasm build leaves them out.

pub use q_amp as circuit;
mod brass;
pub mod enclosure;
pub mod eq;
pub mod remote;
#[cfg(not(target_arch = "wasm32"))]
pub mod au;
#[cfg(not(target_arch = "wasm32"))]
pub mod clap;
#[cfg(not(target_arch = "wasm32"))]
pub mod hosted;
#[cfg(not(target_arch = "wasm32"))]
pub mod vst3;
#[cfg(target_os = "macos")]
mod objc;

use std::f64::consts::PI;

pub const TRACKS: usize = 12;
pub const OPS: usize = 4;
pub const NPARAMS: usize = 65;
pub const BEND_RANGE: f64 = 12.0;
pub const VOICES: usize = 8;
pub const CEILING: f64 = 0.891;
pub const MOD_DEPTH: f64 = 1.5;
pub const FB_DEPTH: f64 = 0.4;
/// The sidechain's follower (params.ts): seconds up and back, and the level (times this) that ducks all the way.
const DUCK_ATTACK: f64 = 0.002;
const DUCK_RELEASE: f64 = 0.15;
const DUCK_SENS: f64 = 4.0;
/// render() works in chunks this long, so the inserts can filter each track's chunk before the sum.
const CHUNK: usize = 128;

const P_ALGO: usize = 24;
const P_FEEDBACK: usize = 25;
const P_PITCH_AMT: usize = 26;
const P_PITCH_DECAY: usize = 27;
const P_NOISE: usize = 28;
const P_NOISE_DECAY: usize = 29;
const P_NOISE_TONE: usize = 30;
const P_GAIN: usize = 31;
const P_PAN: usize = 32;
const P_VEL: usize = 33;
const P_MODE: usize = 34;
const P_DETUNE: usize = 35;
const P_SUB: usize = 36;
const P_CUTOFF: usize = 37;
const P_RES: usize = 38;
const P_FENV_AMT: usize = 39;
const P_FENV_ATTACK: usize = 40;
const P_FENV_DECAY: usize = 41;
const P_LFO_RATE: usize = 42;
const P_LFO_CUT: usize = 43;
const P_LFO_PITCH: usize = 44;
const P_GLIDE: usize = 45;
const P_DRIVE: usize = 46;
const P_SEND: usize = 47;
const P_SEND2: usize = 60;
const P_VEL_TONE: usize = 48;
const P_HICUT: usize = 49;
const P_LOCUT: usize = 50;
const P_FILTER: usize = 51;
const P_WAVE: usize = 52;
const P_PWM: usize = 53;
const P_LFO_SHAPE: usize = 54;
const P_LFO_SYNC: usize = 55;
const P_LFO_RETRIG: usize = 56;
const P_CHORUS: usize = 57;
const P_SUPER: usize = 58;
const P_FOLD: usize = 59;
const P_DUCK_FROM: usize = 61;
const P_DUCK: usize = 62;
const P_DRIFT: usize = 63;
const P_STACK: usize = 64;

const OP_RANGES: [(f64, f64); 6] = [(0.25, 16.0), (0.0, 1.0), (0.0005, 4.0), (0.005, 8.0), (0.0, 1.0), (0.005, 8.0)];
const TAIL_RANGES: [(f64, f64); 41] = [
    (0.0, 3.0), (0.0, 1.0), (0.0, 48.0), (0.005, 2.0), (0.0, 1.0),
    (0.005, 2.0), (0.0, 1.0), (0.0, 1.0), (-1.0, 1.0), (0.0, 1.0),
    // mode (0 FM, 1 analog, 2 plucked string, 3 struck bar, 4 blown brass); analog: detune, sub, cutoff, res, fenv amt/attack/decay, lfo rate/cut/pitch, glide, drive
    (0.0, 4.0), (0.0, 1.0), (0.0, 1.0), (0.0, 1.0), (0.0, 1.0),
    (-1.0, 1.0), (0.0005, 4.0), (0.005, 8.0), (0.02, 20.0), (0.0, 1.0),
    (0.0, 1.0), (0.0, 1.0), (0.0, 1.0),
    (0.0, 1.0), // send to Space
    (0.0, 1.0), // velocity to tone
    (0.0, 1.0), // hi-cut
    (0.0, 1.0), // low-cut
    (0.0, 3.0), // filter: 0 SVF, 1 ladder, 2 vowel, 3 diode ladder
    (0.0, 1.0), // wave: saw..pulse
    (0.0, 1.0), // LFO to pulse width
    (0.0, 3.0), // LFO shape
    (0.0, 8.0), // LFO sync
    (0.0, 1.0), // LFO retrigger
    (0.0, 7.0), // chorus mode, 4 flanger, 5 phaser, 6 rotary, 7 stereo tremolo
    (0.0, 1.0), // supersaw mix: 0 off
    (0.0, 1.0), // wavefolder
    (0.0, 1.0), // send to aux 2
    (0.0, 12.0), // sidechain: 0 none, else the track (1-based) this one ducks under
    (0.0, 1.0), // sidechain depth
    (0.0, 1.0), // per-note drift
    (0.0, 1.0), // stacked voices
];

// Per-note drift and stacked voices (engine.ts DRIFT_* and STACK_*).
const DRIFT_CENTS: f64 = 6.0;
const DRIFT_WANDER: f64 = 3.0;
const DRIFT_RATE: f64 = 0.1;
const DRIFT_RATE_SPAN: f64 = 0.23;
const DRIFT_ENV: f64 = 0.15;
const DRIFT_SEED: u32 = 0x2545f491;
const STACK_CENTS: f64 = 20.0;
const STACK_GAIN: f64 = 0.75;
const STACK_PHASE: f64 = 0.25;

/// Beats per LFO cycle for LFO_SYNC 1..8 (params.ts LFO_DIVS).
const LFO_DIVS: [f64; 9] = [0.0, 4.0, 2.0, 1.0, 2.0 / 3.0, 0.5, 1.0 / 3.0, 0.25, 0.125];
const VOWEL_F1: [f64; 5] = [300.0, 570.0, 730.0, 530.0, 270.0];
const VOWEL_F2: [f64; 5] = [870.0, 840.0, 1090.0, 1840.0, 2290.0];
const CH_LEN: usize = 4096;
const CH_RATE: [f64; 8] = [0.0, 0.513, 0.863, 9.75, 0.2, 0.35, 0.83, 4.6];
const CH_MIN: [f64; 7] = [0.0, 1.66, 1.66, 3.22, 0.3, 0.0, 0.2];
const CH_MAX: [f64; 7] = [0.0, 5.35, 5.35, 3.56, 4.0, 0.0, 1.1];
/// Mode 6, an organ's rotary speaker at its slow speed: engine.ts ROT_*.
const ROT_AM: f64 = 0.22;
const ROT_WET: f64 = 0.85;
const ROT_DRY: f64 = 0.6;
/// Mode 7, the stereo tremolo: engine.ts PAN_DEPTH.
const PAN_DEPTH: f64 = 0.66;
/// One mic's tap on the rotary's horn at phase `ph`: nearer (shorter delay) is higher and louder (engine.ts `tap`).
fn rot_tap(buf: &[f64], cb: usize, cw: usize, sr: f64, ph: f64) -> f64 {
    let s = (TAU * ph).sin();
    let d = (CH_MIN[6] + (CH_MAX[6] - CH_MIN[6]) * (0.5 + 0.5 * s)) * sr * 0.001;
    let rp = cw as f64 - d + CH_LEN as f64;
    let rf = rp.floor();
    let fr = rp - rf;
    let ri = rf as usize;
    let i0 = if ri >= CH_LEN { ri - CH_LEN } else { ri };
    let i1 = if i0 + 1 == CH_LEN { 0 } else { i0 + 1 };
    (buf[cb + i0] + (buf[cb + i1] - buf[cb + i0]) * fr) * (1.0 - ROT_AM * (0.5 + 0.5 * s))
}
const CH_WET: f64 = 0.8;
const CH_TONE: f64 = 7000.0;
/// Flanger (mode 4) and phaser (mode 5): engine.ts FL_*, PH_*.
const FL_FB: f64 = 0.6;
const PH_FB: f64 = 0.5;
const PH_LO: f64 = 150.0;
const PH_HI: f64 = 3000.0;
const PH_STAGES: usize = 4;
/// The diode ladder's top feedback (engine.ts DL_K): it whistles at 17.
const DL_K: f64 = 16.5;
/// The supersaw after Adam Szabo (engine.ts SS_*): offsets, fixed start phases, detune curve x^11..x^0.
const SS_OFF: [f64; 7] = [-0.11002313, -0.06288439, -0.01952356, 0.0, 0.01991221, 0.06216538, 0.10745242];
const SS_PHASE: [f64; 7] = [0.11, 0.53, 0.29, 0.0, 0.83, 0.47, 0.67];
const SS_CURVE: [f64; 12] = [10028.7312891634, -50818.8652045924, 111363.4808729368, -138150.6761080548, 106649.6679158292,
    -53046.9642751875, 17019.951858008, -3425.0836591318, 404.2703938388, -24.1878824391, 0.6717417634, 0.0030115596];
const SAWS: usize = 7;

fn range(i: usize) -> (f64, f64) {
    if i < OPS * 6 { OP_RANGES[i % 6] } else { TAIL_RANGES[i - OPS * 6] }
}

fn clamp_param(i: usize, v: f64) -> f64 {
    let (lo, hi) = range(i);
    if v.is_finite() { v.max(lo).min(hi) } else { lo }
}

const CARRIERS: [[u8; 4]; 4] = [[1, 0, 0, 0], [1, 0, 1, 0], [1, 0, 0, 0], [1, 1, 1, 1]];
const GAIN_SMOOTH: f64 = 0.002;
const MASTER_SMOOTH: f64 = 0.0005;
const SILENT: f64 = 1e-5;
const TAU: f64 = 2.0 * PI;
const MAX_CUTOFF: f64 = 0.45;
const VIB_FADE: f64 = 0.3;
const SQRT2: f64 = std::f64::consts::SQRT_2;

/// Trapezoidal SVF coefficients [a1, a2, a3] for cutoff 20 Hz * 2^(10 x).
fn svf_coefs(x: f64, sr: f64) -> [f64; 3] {
    let fc = (20.0 * (2.0f64).powf(10.0 * x)).min(MAX_CUTOFF * sr);
    let g = ((PI * fc) / sr).tan();
    let a1 = 1.0 / (1.0 + g * (g + SQRT2));
    [a1, g * a1, g * g * a1]
}

#[inline]
fn svf(k: &[f64; 3], s: &mut [f64; 2], x: f64) -> (f64, f64) {
    let v3 = x - s[1];
    let v1 = k[0] * s[0] + k[1] * v3;
    let v2 = s[1] + k[1] * s[0] + k[2] * v3;
    s[0] = 2.0 * v1 - s[0];
    s[1] = 2.0 * v2 - s[1];
    (v1, v2)
}

/// A naive saw with PolyBLEP smoothing at the wrap.
#[inline]
fn saw(ph: f64, dt: f64) -> f64 {
    let mut y = 2.0 * ph - 1.0;
    if ph < dt { let x = ph / dt; y -= x + x - x * x - 1.0; }
    else if ph > 1.0 - dt { let x = (ph - 1.0) / dt; y -= x * x + x + x + 1.0; }
    y
}

fn decay_coef(seconds: f64, sr: f64) -> f64 { ((0.001f64).ln() / (seconds * sr)).exp() }

/// The plucked string (mode 2) and the struck bar (mode 3): engine.ts STR_*, BAR_*.
const STR_LEN: usize = 2048;
const BAR_MODES: usize = 4;
const BAR_TUNED: [f64; BAR_MODES] = [1.0, 4.0, 9.9, 18.2];
const BAR_FREE: [f64; BAR_MODES] = [1.0, 2.756, 5.404, 8.933];
const BAR_GAIN: [f64; BAR_MODES] = [1.0, 0.55, 0.35, 0.2];
const BAR_TOP: f64 = 0.45;

#[inline]
fn xorshift(mut x: u32) -> u32 {
    x ^= x << 13;
    x ^= x >> 17;
    x ^ (x << 5)
}

/// engine.ts pluck(): fill a voice's string (`buf`, STR_LEN long) with its pick.
fn pluck(buf: &mut [f64], vo: &mut Voice, params: &[f64; NPARAMS], sr: f64, births: f64, vel: f64) {
    let len = ((sr / vo.freq_now).round()).max(2.0).min((STR_LEN - 2) as f64) as usize;
    let bright = (params[P_CUTOFF] + params[P_VEL_TONE] * (vel - 0.5)).max(0.02).min(1.0);
    let g = bright * bright;
    let pick = ((len as f64 * (0.05 + 0.45 * params[P_DETUNE])).round() as usize).max(1);
    for b in buf.iter_mut() { *b = 0.0; }
    let mut x = (births as u32).wrapping_mul(0x9e3779b1) ^ 0x6b43a9b5;
    if x == 0 { x = 1; }
    let mut lp = 0.0;
    for n in 0..len {
        x = xorshift(x);
        lp += g * ((x as f64 / 4294967296.0) * 2.0 - 1.0 - lp);
        buf[n] = lp;
    }
    // plucked a fraction along the string: that fraction's harmonics are missing
    let mut n = len - 1;
    while n >= pick { buf[n] -= buf[n - pick]; n -= 1; }
    let mut sum = 0.0;
    for n in 0..len { sum += buf[n]; }
    let mean = sum / len as f64;
    let mut peak = 0.0f64;
    for n in 0..len { let y = buf[n] - mean; buf[n] = y; if y.abs() > peak { peak = y.abs(); } }
    let norm = if peak > 1e-9 { 1.0 / peak } else { 0.0 };
    for n in 0..len { buf[n] *= norm; }
    vo.str_w = len; vo.str_z = 0.0;
}

/// engine.ts strike(): ring a voice's bar.
fn strike(vo: &mut Voice, params: &[f64; NPARAMS], sr: f64, vel: f64) {
    let ratios = if params[P_WAVE] >= 0.5 { &BAR_FREE } else { &BAR_TUNED };
    let hard = (params[P_CUTOFF] + params[P_VEL_TONE] * (vel - 0.5)).max(0.0).min(1.0);
    let mut a = 1.0;
    for i in 0..BAR_MODES {
        let f = vo.freq_now * ratios[i];
        vo.bar_y1[i] = if f < BAR_TOP * sr { BAR_GAIN[i] * a * ((TAU * f) / sr).sin() } else { 0.0 };
        vo.bar_y2[i] = 0.0;
        a *= hard;
    }
}

#[derive(Clone, Copy, Default)]
struct Voice {
    active: bool, gate: bool, id: u32, born: f64,
    freq: f64, amp: f64, pitch_env: f64, noise_env: f64, noise_lp: f64,
    fb1: f64, fb2: f64,
    phase: [f64; OPS], env: [f64; OPS], stage: [u8; OPS],
    freq_now: f64, saw1: f64, saw2: f64, sub_ph: f64, ic1: f64, ic2: f64, ic3: f64, ic4: f64, f_env: f64, f_stage: u8,
    vel: f64, age: f64,
    ss_ph: [f64; SAWS],
    str_w: usize, str_z: f64, bar_y1: [f64; BAR_MODES], bar_y2: [f64; BAR_MODES],
    // per-note drift: its start offset and envelope speed (-1..1), its wander's rate (Hz) and phase; the stack's pitch
    d_off: f64, d_env: f64, d_rate: f64, d_ph: f64, spread: f64,
    br_z: [f64; brass::Z],
}

#[derive(Clone, Copy)]
struct Track {
    params: [f64; NPARAMS],
    atk_inc: [f64; OPS], dec_coef: [f64; OPS], rel_coef: [f64; OPS],
    pitch_coef: f64, noise_coef: f64, pan_l: f64, pan_r: f64,
    muted: bool, gain_now: f64,
    det_up: f64, f_atk_inc: f64, f_dec_coef: f64, glide_coef: f64, drive_g: f64, drive_norm: f64,
    lfo_phase: f64, last_freq: f64, bend_mul: f64, ch_ph: f64, ch_lp: f64,
    ph_z: [f64; PH_STAGES], ph_y: f64,
    lp_on: bool, hp_on: bool, lp_k: [f64; 3], hp_k: [f64; 3], lp_s: [f64; 2], hp_s: [f64; 2],
    ss_det: f64, ss_c: f64, ss_s: f64, ss_n: f64,
    bar_r: [f64; BAR_MODES], bar_rr: [f64; BAR_MODES],
    br_k: [f64; brass::K],
    voices: [Voice; VOICES],
}

impl Default for Track {
    fn default() -> Track {
        Track {
            params: [0.0; NPARAMS],
            atk_inc: [0.0; OPS], dec_coef: [0.0; OPS], rel_coef: [0.0; OPS],
            pitch_coef: 0.0, noise_coef: 0.0, pan_l: 0.0, pan_r: 0.0,
            muted: false, gain_now: 0.0,
            det_up: 0.0, f_atk_inc: 0.0, f_dec_coef: 0.0, glide_coef: 0.0, drive_g: 0.0, drive_norm: 0.0,
            lfo_phase: 0.0, last_freq: 0.0, bend_mul: 1.0, ch_ph: 0.0, ch_lp: 0.0,
            ph_z: [0.0; PH_STAGES], ph_y: 0.0,
            lp_on: false, hp_on: false, lp_k: [0.0; 3], hp_k: [0.0; 3], lp_s: [0.0; 2], hp_s: [0.0; 2],
            ss_det: 0.0, ss_c: 0.0, ss_s: 0.0, ss_n: 0.0,
            bar_r: [0.0; BAR_MODES], bar_rr: [0.0; BAR_MODES],
            br_k: [0.0; brass::K],
            voices: [Voice::default(); VOICES],
        }
    }
}

pub struct Engine {
    sr: f64,
    tracks: [Track; TRACKS],
    births: f64,
    rng: u32,
    drift_rng: u32,
    tempo: f64,
    beat: f64,
    ch_buf: Vec<f64>, ch_w: usize, ch_k: f64,
    /// Each voice's plucked-string delay line: [(t * VOICES + v) * STR_LEN + i].
    str_buf: Vec<f64>,
    brass: brass::Brass,
    click_env: f64, click_phase: f64, click_freq: f64, click_coef: f64,
    dc_xl: f64, dc_yl: f64, dc_xr: f64, dc_yr: f64, dc_r: f64,
    master_target: f64, master: f64,
    lim_env: f64, lim_rel: f64,
    peak_l: f64, peak_r: f64, min_gain: f64, nans: f64,
    /// Each track's Shape, its chunk while the insert filters it, and the chunk's dry sum and send.
    inserts: Vec<eq::Eq>,
    ins_live: [bool; TRACKS],
    /// Tracks whose chunk goes to render()'s `taps` (1 an Amp insert, instead of the sum; 2 a copy, left in it), and which do this chunk.
    tapped: [u8; TRACKS],
    tap_now: [u8; TRACKS],
    tb: Vec<f64>, mix: Vec<f64>, snd: Vec<f64>, snd2: Vec<f64>,
    /// The sidechain: each track's level as its follower hears it, and the follower's up and back coefficients.
    duck_env: [f64; TRACKS], duck_atk: f64, duck_rel: f64,
}

impl Engine {
    pub fn new(sr: f64) -> Engine {
        let mut e = Engine {
            sr,
            tracks: [Track::default(); TRACKS],
            births: 0.0,
            rng: 0x9e3779b9,
            drift_rng: DRIFT_SEED,
            tempo: 120.0,
            beat: 0.0,
            str_buf: vec![0.0; TRACKS * VOICES * STR_LEN],
            brass: brass::Brass::new(sr),
            ch_buf: vec![0.0; TRACKS * CH_LEN], ch_w: 0, ch_k: 1.0 - ((-TAU * CH_TONE) / sr).exp(),
            click_env: 0.0, click_phase: 0.0, click_freq: 0.0, click_coef: decay_coef(0.04, sr),
            dc_xl: 0.0, dc_yl: 0.0, dc_xr: 0.0, dc_yr: 0.0, dc_r: 1.0 - (TAU * 10.0) / sr,
            master_target: 0.25, master: 0.25,
            lim_env: 0.0, lim_rel: (-1.0 / (0.1 * sr)).exp(),
            peak_l: 0.0, peak_r: 0.0, min_gain: 1.0, nans: 0.0,
            inserts: (0..TRACKS).map(|_| eq::Eq::new(sr)).collect(),
            ins_live: [false; TRACKS],
            tapped: [0; TRACKS],
            tap_now: [0; TRACKS],
            tb: vec![0.0; TRACKS * CHUNK * 2], mix: vec![0.0; CHUNK * 2], snd: vec![0.0; CHUNK * 2], snd2: vec![0.0; CHUNK * 2],
            duck_env: [0.0; TRACKS], duck_atk: (-1.0 / (DUCK_ATTACK * sr)).exp(), duck_rel: (-1.0 / (DUCK_RELEASE * sr)).exp(),
        };
        for t in 0..TRACKS { for i in 0..NPARAMS { e.set_param(t, i, 0.0); } }
        e
    }

    pub fn set_param(&mut self, t: usize, i: usize, value: f64) {
        if t >= TRACKS || i >= NPARAMS { return; }
        let v = clamp_param(i, value);
        let sr = self.sr;
        let tr = &mut self.tracks[t];
        tr.params[i] = v;
        if i < OPS * 6 {
            let (op, f) = (i / 6, i % 6);
            if f == 2 { tr.atk_inc[op] = 1.0 / (v * sr); }
            else if f == 3 { tr.dec_coef[op] = decay_coef(v, sr); }
            else if f == 5 { tr.rel_coef[op] = decay_coef(v, sr); }
        } else if i == P_PITCH_DECAY { tr.pitch_coef = decay_coef(v, sr); }
        else if i == P_NOISE_DECAY { tr.noise_coef = decay_coef(v, sr); }
        else if i == P_PAN {
            let angle = ((v + 1.0) * PI) / 4.0;
            tr.pan_l = angle.cos();
            tr.pan_r = angle.sin();
        }
        else if i == P_DETUNE {
            tr.det_up = (2.0f64).powf((v * 0.5) / 12.0);
            let mut d = 0.0;
            for c in SS_CURVE.iter() { d = d * v + c; }
            tr.ss_det = d;
        }
        else if i == P_SUPER {
            let c = -0.55366 * v + 0.99785;
            let sd = -0.73764 * v * v + 1.2841 * v + 0.044372;
            tr.ss_c = c; tr.ss_s = sd;
            tr.ss_n = 0.7 / (c * c + 6.0 * sd * sd).sqrt();
        }
        else if i == P_FENV_ATTACK { tr.f_atk_inc = 1.0 / (v * sr); }
        else if i == P_FENV_DECAY { tr.f_dec_coef = decay_coef(v, sr); }
        else if i == P_GLIDE { tr.glide_coef = if v > 0.0 { (-1.0 / (v * sr)).exp() } else { 0.0 }; }
        else if i == P_HICUT { tr.lp_on = v > 0.001; tr.lp_k = svf_coefs(1.0 - v, sr); }
        else if i == P_LOCUT { tr.hp_on = v > 0.001; tr.hp_k = svf_coefs(v, sr); }
        else if i == P_DRIVE { tr.drive_g = 1.0 + 6.0 * v; tr.drive_norm = 1.0 / (1.0 + 6.0 * v).tanh(); }
        if i == P_WAVE { tr.br_k = brass::Brass::tune(sr, v); }
        if i == 3 || i == 5 || i == P_RES || i == P_WAVE {
            // engine.ts tuneBar()
            let ratios = if tr.params[P_WAVE] >= 0.5 { &BAR_FREE } else { &BAR_TUNED };
            let damp = 0.5 * (1.0 - tr.params[P_RES]);
            let d = tr.dec_coef[0];
            let r = d.min(tr.rel_coef[0]);
            for m in 0..BAR_MODES {
                let s = 1.0 + (ratios[m] - 1.0) * damp;
                tr.bar_r[m] = d.powf(s);
                tr.bar_rr[m] = r.powf(s);
            }
        }
    }

    pub fn set_mute(&mut self, t: usize, muted: bool) { if t < TRACKS { self.tracks[t].muted = muted; } }

    pub fn set_master(&mut self, gain: f64) { self.master_target = if gain.is_finite() { gain.max(0.0).min(1.0) } else { 0.0 }; }

    pub fn set_tempo(&mut self, bpm: f64) { self.tempo = if bpm.is_finite() { bpm.max(20.0).min(400.0) } else { 120.0 }; }

    pub fn set_beat(&mut self, beats: f64) { if beats.is_finite() { self.beat = beats.max(0.0).min(1e6); } }

    pub fn set_bend(&mut self, t: usize, semitones: f64) {
        if t >= TRACKS { return; }
        let s = if semitones.is_finite() { semitones.max(-BEND_RANGE).min(BEND_RANGE) } else { 0.0 };
        self.tracks[t].bend_mul = (2.0f64).powf(s / 12.0);
    }

    pub fn note_on(&mut self, t: usize, id: u32, midi: f64, velocity: f64) {
        if t >= TRACKS || !midi.is_finite() || !velocity.is_finite() { return; }
        let vel = velocity.max(0.0).min(1.0);
        let freq = 440.0 * (2.0f64).powf((midi.max(0.0).min(127.0) - 69.0) / 12.0);
        let tr = &mut self.tracks[t];
        let from = if tr.glide_coef > 0.0 && tr.last_freq > 0.0 { tr.last_freq } else { freq };
        tr.last_freq = freq;
        if tr.params[P_LFO_RETRIG] >= 0.5 { tr.lfo_phase = 0.0; }
        let stack = tr.params[P_STACK];
        if stack > 0.0 {
            let up = (2.0f64).powf((stack * STACK_CENTS) / 1200.0);
            self.start(t, id, freq, from, vel, up, STACK_GAIN, 0.0);
            self.start(t, id, freq, from, vel, 1.0 / up, STACK_GAIN, STACK_PHASE);
        } else { self.start(t, id, freq, from, vel, 1.0, 1.0, 0.0); }
    }

    /// 0..1 from the drift's own generator (xorshift, as the noise's).
    #[inline]
    fn next_drift(&mut self) -> f64 {
        let mut x = self.drift_rng;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.drift_rng = x;
        x as f64 / 4294967296.0
    }

    /// One voice of a note: `mul` its pitch against the note's, `gain` its level, `ph` where its saws and operators start.
    fn start(&mut self, t: usize, id: u32, freq: f64, from: f64, vel: f64, mul: f64, gain: f64, ph: f64) {
        self.births += 1.0;
        let births = self.births;
        let d_off = self.next_drift() * 2.0 - 1.0;
        let d_env = self.next_drift() * 2.0 - 1.0;
        let d_rate = DRIFT_RATE + DRIFT_RATE_SPAN * self.next_drift();
        let d_ph = self.next_drift();
        let tr = &mut self.tracks[t];
        let mut slot = 0;
        let mut oldest = f64::INFINITY;
        for v in 0..VOICES {
            if !tr.voices[v].active { slot = v; break; }
            if tr.voices[v].born < oldest { oldest = tr.voices[v].born; slot = v; }
        }
        let vs = tr.params[P_VEL];
        let vo = &mut tr.voices[slot];
        vo.active = true; vo.gate = true; vo.id = id;
        vo.born = births;
        vo.freq = freq;
        vo.freq_now = from;
        vo.spread = mul;
        vo.d_off = d_off; vo.d_env = d_env; vo.d_rate = d_rate; vo.d_ph = d_ph;
        vo.saw1 = ph; vo.saw2 = 0.5 + ph; vo.sub_ph = 0.0;
        vo.ss_ph = SS_PHASE;
        vo.ic1 = 0.0; vo.ic2 = 0.0; vo.ic3 = 0.0; vo.ic4 = 0.0; vo.f_env = 0.0; vo.f_stage = 0;
        vo.amp = (1.0 - vs + vs * vel) * gain;
        vo.vel = vel; vo.age = 0.0;
        vo.pitch_env = 1.0; vo.noise_env = 1.0; vo.noise_lp = 0.0;
        vo.fb1 = 0.0; vo.fb2 = 0.0;
        vo.phase = [ph; OPS]; vo.env = [0.0; OPS]; vo.stage = [0; OPS];
        let mode = tr.params[P_MODE].round();
        if mode == 4.0 {
            let mut z = [0.0; brass::Z];
            for i in 0..4 { z[i] = self.next_drift(); }
            self.tracks[t].voices[slot].br_z = z;
        } else if mode >= 2.0 {
            vo.env[0] = 1.0; vo.stage[0] = 1;
            let o = (t * VOICES + slot) * STR_LEN;
            if mode == 2.0 { pluck(&mut self.str_buf[o..o + STR_LEN], vo, &tr.params, self.sr, births, vel); }
            else { strike(vo, &tr.params, self.sr, vel); }
        }
    }

    pub fn note_off(&mut self, t: usize, id: u32) {
        if t >= TRACKS { return; }
        for vo in self.tracks[t].voices.iter_mut() {
            if vo.active && vo.gate && vo.id == id { vo.gate = false; vo.stage = [2; OPS]; }
        }
    }

    pub fn all_off(&mut self) {
        for tr in self.tracks.iter_mut() {
            for vo in tr.voices.iter_mut() {
                if vo.active && vo.gate { vo.gate = false; vo.stage = [2; OPS]; }
            }
        }
    }

    pub fn panic(&mut self) {
        for tr in self.tracks.iter_mut() {
            for vo in tr.voices.iter_mut() { vo.active = false; vo.gate = false; vo.env = [0.0; OPS]; }
        }
        self.click_env = 0.0;
        self.dc_xl = 0.0; self.dc_yl = 0.0; self.dc_xr = 0.0; self.dc_yr = 0.0;
        self.lim_env = 0.0;
        for tr in self.tracks.iter_mut() { tr.lp_s = [0.0; 2]; tr.hp_s = [0.0; 2]; tr.ch_lp = 0.0; tr.ph_z = [0.0; PH_STAGES]; tr.ph_y = 0.0; }
        for x in self.ch_buf.iter_mut() { *x = 0.0; }
        self.duck_env = [0.0; TRACKS];
        for q in self.inserts.iter_mut() { q.reset(); }
    }

    /// One band of a track's Shape insert (as eq::Eq::set_band).
    pub fn set_track_band(&mut self, t: usize, i: usize, kind: u32, freq: f64, gain: f64, q: f64, slope: f64, on: bool) {
        if t < TRACKS { self.inserts[t].set_band(i, kind, freq, gain, q, slope, on); }
    }

    pub fn click(&mut self, accent: bool) {
        self.click_freq = if accent { 1760.0 } else { 1320.0 };
        self.click_env = 0.3;
        self.click_phase = 0.0;
    }

    #[inline]
    fn next_noise(&mut self) -> f64 {
        let mut x = self.rng;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.rng = x;
        (x as f64 / 4294967296.0) * 2.0 - 1.0
    }

    /// Tap a track for its Amp insert: while on, and render() is given `taps`, its chunk (after pan and
    /// Shape, before master) goes there in mono instead of into the sum and the send. `mode` 2 taps it for the page's
    /// ears only: the track stays in the sum and the send, and a copy goes to `taps` (its Shape's spectrum). 0 is off.
    pub fn set_tap(&mut self, t: usize, mode: u8) { if t < TRACKS { self.tapped[t] = mode.min(2); } }

    /// Interleaved stereo into `out`; with `send`, also the Space send bus
    /// (each track times its SEND, after pan, its insert and master), and with `send2` the desk's
    /// aux 2 bus the same way (each track times its SEND2). `keys` (laid out as `taps`) is each track's sound the
    /// engine doesn't play, for the sidechain's follower only. `sides`: the two sides of each track tapped out of the
    /// sum, before pan and as loud as its tap (engine.ts `render`).
    #[allow(clippy::too_many_arguments)]
    pub fn render(&mut self, out: &mut [f32], mut send: Option<&mut [f32]>, mut taps: Option<&mut [f32]>, mut send2: Option<&mut [f32]>, keys: Option<&[f32]>, mut sides: Option<&mut [f32]>, frames: usize) {
        let mut n = frames.min(out.len() / 2);
        if let Some(s) = sides.as_deref() { n = n.min(s.len() / TRACKS / 2); }
        if let Some(s) = keys { n = n.min(s.len() / TRACKS); }
        if let Some(s) = send.as_deref() { n = n.min(s.len() / 2); }
        if let Some(s) = send2.as_deref() { n = n.min(s.len() / 2); }
        if let Some(s) = taps.as_deref() { n = n.min(s.len() / TRACKS); }
        let tapping = taps.is_some();
        let sr = self.sr;
        let beat_inc = self.tempo / 60.0 / sr;
        let mut at = 0;
        while at < n {
            let k = CHUNK.min(n - at);
            for t in 0..TRACKS { self.ins_live[t] = self.inserts[t].live(); self.tap_now[t] = if tapping { self.tapped[t] } else { 0 }; }
            for j in 0..k {
                let (mut l, mut r) = (0.0f64, 0.0f64);
                let (mut sl, mut sr2) = (0.0f64, 0.0f64);
                let (mut al, mut ar) = (0.0f64, 0.0f64);
                for t in 0..TRACKS {
                    let gain_target = if self.tracks[t].muted { 0.0 } else { self.tracks[t].params[P_GAIN] };
                    self.tracks[t].gain_now += (gain_target - self.tracks[t].gain_now) * GAIN_SMOOTH;
                    // a track tapped out of the sum is panned at its tap, so its two sides come out whole
                    let (pl, pr) = if self.tap_now[t] == 1 { (1.0, 1.0) } else { (self.tracks[t].pan_l, self.tracks[t].pan_r) };
                    let algo = self.tracks[t].params[P_ALGO] as usize;
                    let carriers = CARRIERS[algo];
                    let nc = (carriers[0] + carriers[1] + carriers[2] + carriers[3]) as f64;
                    let fb_amt = self.tracks[t].params[P_FEEDBACK] * FB_DEPTH;
                    let pitch_amt = self.tracks[t].params[P_PITCH_AMT];
                    let noise = self.tracks[t].params[P_NOISE];
                    let tone = 0.05 + 0.95 * self.tracks[t].params[P_NOISE_TONE];
                    {
                        let beat = self.beat;
                        let tr = &mut self.tracks[t];
                        let sync = tr.params[P_LFO_SYNC] as usize;
                        if sync > 0 && tr.params[P_LFO_RETRIG] < 0.5 { let q = beat / LFO_DIVS[sync]; tr.lfo_phase = q - q.floor(); }
                    }
                    let lph = self.tracks[t].lfo_phase;
                    let shape = self.tracks[t].params[P_LFO_SHAPE] as usize;
                    let lfo = if shape == 0 { (TAU * lph).sin() } else if shape == 1 { 1.0 - 4.0 * (lph - 0.5).abs() }
                        else if shape == 2 { 1.0 - 2.0 * lph } else if lph < 0.5 { 1.0 } else { -1.0 };
                    {
                        let tempo = self.tempo;
                        let tr = &mut self.tracks[t];
                        let sync = tr.params[P_LFO_SYNC] as usize;
                        let rate = if sync > 0 { tempo / 60.0 / LFO_DIVS[sync] } else { tr.params[P_LFO_RATE] };
                        let mut lp = tr.lfo_phase + rate / sr;
                        lp -= lp.floor();
                        tr.lfo_phase = lp;
                    }
                    let vmode = self.tracks[t].params[P_MODE].round() as usize;
                    let analog = vmode == 1;
                    let str_damp = 0.5 - 0.45 * self.tracks[t].params[P_RES];
                    let bar_ratios = if self.tracks[t].params[P_WAVE] >= 0.5 { BAR_FREE } else { BAR_TUNED };
                    let vib_amt = self.tracks[t].params[P_LFO_PITCH];
                    let vel_tone = self.tracks[t].params[P_VEL_TONE];
                    let cut_oct = self.tracks[t].params[P_CUTOFF] * 10.0 + self.tracks[t].params[P_LFO_CUT] * 4.0 * lfo;
                    let fenv_oct = self.tracks[t].params[P_FENV_AMT] * 6.0;
                    let k2 = 2.0 - 1.8 * self.tracks[t].params[P_RES];
                    let sub = self.tracks[t].params[P_SUB];
                    let drive = self.tracks[t].params[P_DRIVE] > 0.0;
                    let ftype = self.tracks[t].params[P_FILTER] as usize;
                    let wave = self.tracks[t].params[P_WAVE];
                    let supersaw = self.tracks[t].params[P_SUPER] > 0.0;
                    let fold = self.tracks[t].params[P_FOLD];
                    let pw = 0.5 - 0.45 * self.tracks[t].params[P_PWM] * (0.5 + 0.5 * lfo);
                    let kq = 3.9 * self.tracks[t].params[P_RES];
                    let kd = DL_K * self.tracks[t].params[P_RES];
                    let kv = 0.5 - 0.4 * self.tracks[t].params[P_RES];
                    let bend = self.tracks[t].bend_mul;
                    let fm_wob = 1.0 + self.tracks[t].params[P_LFO_CUT] * lfo;
                    let drift = self.tracks[t].params[P_DRIFT];
                    let mut mono = 0.0;
                    for v in 0..VOICES {
                        if !self.tracks[t].voices[v].active { continue; }
                        // the note's own pitch (the stack's detune, its drift) and how fast its envelope runs (1 as set)
                        let (dm, jit) = {
                            let vo = &mut self.tracks[t].voices[v];
                            let mut dm = vo.spread;
                            let mut jit = 1.0;
                            if drift > 0.0 {
                                dm *= (2.0f64).powf((drift * (DRIFT_CENTS * vo.d_off + DRIFT_WANDER * (TAU * vo.d_ph).sin())) / 1200.0);
                                let mut q = vo.d_ph + vo.d_rate / sr; q -= q.floor(); vo.d_ph = q;
                                jit = 1.0 + drift * DRIFT_ENV * vo.d_env;
                            }
                            (dm, jit)
                        };
                        let pm = (if pitch_amt > 0.0 {
                            (2.0f64).powf((pitch_amt * self.tracks[t].voices[v].pitch_env) / 12.0)
                        } else { 1.0 }) * dm;
                        let pitch_coef = self.tracks[t].pitch_coef;
                        self.tracks[t].voices[v].pitch_env *= pitch_coef;
                        {
                            let glide = self.tracks[t].glide_coef;
                            let vo = &mut self.tracks[t].voices[v];
                            vo.freq_now = vo.freq + (vo.freq_now - vo.freq) * glide;
                        }
                        if vmode == 4 {
                            // engine.ts, the blown brass branch
                            let hiss = self.next_noise();
                            let brass = &self.brass;
                            let tr = &mut self.tracks[t];
                            let vo = &mut tr.voices[v];
                            let age = vo.age;
                            vo.age = age + 1.0 / sr;
                            let x = (tr.params[P_CUTOFF] + tr.params[P_LFO_CUT] * 0.4 * lfo + vel_tone * 2.0 * (vo.vel - 0.75)).max(0.0).min(1.0);
                            let mut e = vo.env[0];
                            let st = vo.stage[0];
                            if st == 0 {
                                let up = (vo.br_z[4] + (tr.atk_inc[0] * jit) / (1.6 - 1.2 * x)).min(1.0);
                                vo.br_z[4] = up;
                                e = up * up * (3.0 - 2.0 * up);
                                if up >= 1.0 { vo.stage[0] = 1; }
                            } else if st == 1 {
                                let s = tr.params[4];
                                e = s + (e - s) * tr.dec_coef[0];
                            } else { e *= tr.rel_coef[0]; }
                            vo.env[0] = e;
                            let settle = (-age / 0.09).exp();
                            let fade = ((age - 0.42) / 0.5).max(0.0).min(1.0) * lfo;
                            let body = (0.78 + (0.2 + x * x) * tr.params[P_RES] * settle) * (0.9 + 0.24 * (age / 1.8).min(1.0).powf(1.6));
                            let cents = fade * vib_amt * 50.0 - (60.0 + 120.0 * x) * tr.params[P_FENV_AMT] * (-age / 0.024).exp() + 12.0 * (age * 95.0).sin() * (-age / 0.035).exp();
                            let lag = 1.0 / (1.0 + sr * tr.params[P_FENV_ATTACK] * (1.45 - 1.05 * x));
                            let blow = brass::Blow {
                                f: vo.freq_now * pm * bend * (2.0f64).powf(cents / 1200.0), loud: e * body, x, lag, settle,
                                wob: fade * (vib_amt * 3.0).min(1.0), hiss, kind: wave, section: tr.params[P_DETUNE], low: sub,
                                air: noise * (6.8 - 4.8 * x), tone: tr.params[P_NOISE_TONE],
                            };
                            let mut y = brass.step(&mut vo.br_z, &tr.br_k, &blow);
                            if drive { y = (y * tr.drive_g).tanh() * tr.drive_norm; }
                            mono += y * tr.params[1] * vo.amp;
                            if st != 0 && e < SILENT { vo.active = false; }
                            continue;
                        }
                        if vmode >= 2 {
                            let o = (t * VOICES + v) * STR_LEN;
                            let (y, e) = {
                                let tr = &mut self.tracks[t];
                                let vo = &mut tr.voices[v];
                                let released = vo.stage[0] == 2;
                                let c = if released { tr.dec_coef[0].min(tr.rel_coef[0]) } else { tr.dec_coef[0] };
                                let base = vo.freq_now * pm * bend;
                                let mut y = 0.0;
                                if vmode == 2 {
                                    let buf = &mut self.str_buf[o..o + STR_LEN];
                                    let w = vo.str_w;
                                    let d = (sr / base - str_damp).max(2.0).min((STR_LEN - 2) as f64);
                                    let mut pos = w as f64 - d;
                                    if pos < 0.0 { pos += STR_LEN as f64; }
                                    if pos >= STR_LEN as f64 { pos -= STR_LEN as f64; }
                                    let i0f = pos.floor();
                                    let fr = pos - i0f;
                                    let i0 = i0f as usize;
                                    let i1 = if i0 + 1 == STR_LEN { 0 } else { i0 + 1 };
                                    y = buf[i0] + (buf[i1] - buf[i0]) * fr;
                                    buf[w] = ((1.0 - str_damp) * y + str_damp * vo.str_z) * c.powf(d + str_damp);
                                    vo.str_z = y;
                                    vo.str_w = if w + 1 == STR_LEN { 0 } else { w + 1 };
                                } else {
                                    let rs = if released { tr.bar_rr } else { tr.bar_r };
                                    for m in 0..BAR_MODES {
                                        let f = base * bar_ratios[m];
                                        if f >= BAR_TOP * sr { continue; }
                                        let r = rs[m];
                                        let yn = 2.0 * r * ((TAU * f) / sr).cos() * vo.bar_y1[m] - r * r * vo.bar_y2[m];
                                        vo.bar_y2[m] = vo.bar_y1[m]; vo.bar_y1[m] = yn;
                                        y += yn;
                                    }
                                    y *= 0.6;
                                }
                                let e = vo.env[0] * c;
                                vo.env[0] = e;
                                (y, e)
                            };
                            let mut ns = 0.0;
                            if noise > 0.0 {
                                let nz = self.next_noise();
                                let noise_coef = self.tracks[t].noise_coef;
                                let vo = &mut self.tracks[t].voices[v];
                                let nl = vo.noise_lp + tone * (nz - vo.noise_lp);
                                vo.noise_lp = nl;
                                ns = nl * vo.noise_env * noise;
                                vo.noise_env *= noise_coef;
                            }
                            let level = self.tracks[t].params[1];
                            let vo = &mut self.tracks[t].voices[v];
                            mono += (y * level + ns) * vo.amp;
                            if e < SILENT && (noise <= 0.0 || vo.noise_env < SILENT) { vo.active = false; }
                            continue;
                        }
                        if analog {
                            let nz = if noise > 0.0 { self.next_noise() } else { 0.0 };
                            let (y, e, attacking) = {
                                let tr = &mut self.tracks[t];
                                let vo = &mut tr.voices[v];
                                let fade = (vo.age / VIB_FADE).min(1.0);
                                vo.age += 1.0 / sr;
                                let vib = if vib_amt > 0.0 { (2.0f64).powf((lfo * vib_amt * 0.5 * fade) / 12.0) } else { 1.0 };
                                let base = vo.freq_now * pm * vib * bend;
                                let mut e = vo.env[0];
                                let st = vo.stage[0];
                                let mut attacking = false;
                                if st == 0 {
                                    e += tr.atk_inc[0] * jit;
                                    if e >= 1.0 { e = 1.0; vo.stage[0] = 1; }
                                    attacking = true;
                                } else if st == 1 {
                                    let s = tr.params[4];
                                    e = s + (e - s) * (if jit == 1.0 { tr.dec_coef[0] } else { 1.0 - (1.0 - tr.dec_coef[0]) * jit });
                                } else { e *= if jit == 1.0 { tr.rel_coef[0] } else { 1.0 - (1.0 - tr.rel_coef[0]) * jit }; }
                                vo.env[0] = e;
                                let mut fe = vo.f_env;
                                if vo.f_stage == 0 {
                                    fe += tr.f_atk_inc;
                                    if fe >= 1.0 { fe = 1.0; vo.f_stage = 1; }
                                } else { fe *= tr.f_dec_coef; }
                                vo.f_env = fe;
                                let dt1 = (base * tr.det_up) / sr;
                                let dt2 = base / tr.det_up / sr;
                                let mut s1 = saw(vo.saw1, dt1);
                                let mut s2 = saw(vo.saw2, dt2);
                                let mut ss = 0.0;
                                if supersaw {
                                    for i in 0..SAWS {
                                        let dt = (base * (1.0 + SS_OFF[i] * tr.ss_det)) / sr;
                                        ss += saw(vo.ss_ph[i], dt) * (if i == 3 { tr.ss_c } else { tr.ss_s });
                                        let mut w = vo.ss_ph[i] + dt; w -= w.floor(); vo.ss_ph[i] = w;
                                    }
                                    ss *= tr.ss_n;
                                } else if wave > 0.0 {
                                    let mut w = vo.saw1 + pw; w -= w.floor();
                                    s1 -= saw(w, dt1) * wave;
                                    w = vo.saw2 + pw; w -= w.floor();
                                    s2 -= saw(w, dt2) * wave;
                                }
                                let mut q = vo.saw1 + dt1; q -= q.floor(); vo.saw1 = q;
                                q = vo.saw2 + dt2; q -= q.floor(); vo.saw2 = q;
                                let sv = (TAU * vo.sub_ph).sin() * sub;
                                q = vo.sub_ph + (base * 0.5) / sr; q -= q.floor(); vo.sub_ph = q;
                                let mut x = (if supersaw { ss } else { (s1 + s2) * 0.5 }) + sv;
                                if noise > 0.0 {
                                    let nl = vo.noise_lp + tone * (nz - vo.noise_lp);
                                    vo.noise_lp = nl;
                                    x += nl * noise;
                                }
                                if fold > 0.0 { x = (x * (1.0 + 6.0 * fold) * PI * 0.5).sin(); }
                                let vel_oct = vel_tone * 3.0 * (2.0 * vo.vel - 1.0);
                                let oct = cut_oct + fenv_oct * fe + vel_oct;
                                let f2;
                                if ftype == 2 {
                                    let pos = (oct / 10.0).max(0.0).min(1.0) * 4.0;
                                    let vi = (pos.floor() as usize).min(3);
                                    let fr = pos - vi as f64;
                                    let fa = (VOWEL_F1[vi] * (VOWEL_F1[vi + 1] / VOWEL_F1[vi]).powf(fr)).min(MAX_CUTOFF * sr);
                                    let fb = (VOWEL_F2[vi] * (VOWEL_F2[vi + 1] / VOWEL_F2[vi]).powf(fr)).min(MAX_CUTOFF * sr);
                                    let mut g = ((PI * fa) / sr).tan();
                                    let mut a1 = 1.0 / (1.0 + g * (g + kv));
                                    let mut a2 = g * a1;
                                    let mut a3 = g * a2;
                                    let mut v3 = x - vo.ic2;
                                    let b1 = a1 * vo.ic1 + a2 * v3;
                                    let mut v2 = vo.ic2 + a2 * vo.ic1 + a3 * v3;
                                    vo.ic1 = 2.0 * b1 - vo.ic1;
                                    vo.ic2 = 2.0 * v2 - vo.ic2;
                                    g = ((PI * fb) / sr).tan();
                                    a1 = 1.0 / (1.0 + g * (g + kv)); a2 = g * a1; a3 = g * a2;
                                    v3 = x - vo.ic4;
                                    let b2 = a1 * vo.ic3 + a2 * v3;
                                    v2 = vo.ic4 + a2 * vo.ic3 + a3 * v3;
                                    vo.ic3 = 2.0 * b2 - vo.ic3;
                                    vo.ic4 = 2.0 * v2 - vo.ic4;
                                    f2 = (b1 + 0.7 * b2) * kv * 2.5;
                                } else {
                                    let fc = (20.0 * (2.0f64).powf(oct)).max(20.0).min(MAX_CUTOFF * sr);
                                    if ftype == 3 {
                                        let g = ((PI * fc) / (sr * SQRT2)).tan();
                                        let g4 = 2.0 * g;
                                        let a4 = g4 / (1.0 + g4);
                                        let b4 = vo.ic4 / (1.0 + g4);
                                        let mut d = 1.0 + 2.0 * g - g * a4;
                                        let a3 = g / d;
                                        let b3 = (vo.ic3 + g * b4) / d;
                                        d = 1.0 + 2.0 * g - g * a3;
                                        let a2 = g / d;
                                        let b2 = (vo.ic2 + g * b3) / d;
                                        d = 1.0 + 2.0 * g - g * a2;
                                        let a1 = g / d;
                                        let b1 = (vo.ic1 + g * b2) / d;
                                        let gs = a1 * a2 * a3 * a4;
                                        let s = ((b1 * a2 + b2) * a3 + b3) * a4 + b4;
                                        let u = ((x * (1.0 + 0.3 * kd) - kd * s) / (1.0 + kd * gs)).tanh();
                                        let y1 = a1 * u + b1;
                                        let y2 = a2 * y1 + b2;
                                        let y3 = a3 * y2 + b3;
                                        f2 = a4 * y3 + b4;
                                        vo.ic1 = 2.0 * y1 - vo.ic1; vo.ic2 = 2.0 * y2 - vo.ic2;
                                        vo.ic3 = 2.0 * y3 - vo.ic3; vo.ic4 = 2.0 * f2 - vo.ic4;
                                    } else if ftype == 1 {
                                        let g = ((PI * fc) / sr).tan();
                                        let gg = g / (1.0 + g);
                                        let h = 1.0 - gg;
                                        let s = gg * gg * gg * h * vo.ic1 + gg * gg * h * vo.ic2 + gg * h * vo.ic3 + h * vo.ic4;
                                        let u = ((x * (1.0 + 0.5 * kq) - kq * s) / (1.0 + kq * gg * gg * gg * gg)).tanh();
                                        let mut vv = (u - vo.ic1) * gg; let y1 = vv + vo.ic1; vo.ic1 = y1 + vv;
                                        vv = (y1 - vo.ic2) * gg; let y2 = vv + vo.ic2; vo.ic2 = y2 + vv;
                                        vv = (y2 - vo.ic3) * gg; let y3 = vv + vo.ic3; vo.ic3 = y3 + vv;
                                        vv = (y3 - vo.ic4) * gg; f2 = vv + vo.ic4; vo.ic4 = f2 + vv;
                                    } else {
                                        let g = ((PI * fc) / sr).tan();
                                        let a1 = 1.0 / (1.0 + g * (g + k2));
                                        let a2 = g * a1;
                                        let a3 = g * a2;
                                        let v3 = x - vo.ic2;
                                        let v1 = a1 * vo.ic1 + a2 * v3;
                                        f2 = vo.ic2 + a2 * vo.ic1 + a3 * v3;
                                        vo.ic1 = 2.0 * v1 - vo.ic1;
                                        vo.ic2 = 2.0 * f2 - vo.ic2;
                                    }
                                }
                                let y = if drive { (f2 * tr.drive_g).tanh() * tr.drive_norm } else { f2 };
                                (y, e, attacking)
                            };
                            let level = self.tracks[t].params[1];
                            let vo = &mut self.tracks[t].voices[v];
                            mono += y * e * level * vo.amp;
                            if !attacking && e < SILENT { vo.active = false; }
                            continue;
                        }
                        let base = self.tracks[t].voices[v].freq_now * pm * bend;
                        let mv = (1.0 + vel_tone * (2.0 * self.tracks[t].voices[v].vel - 1.0)) * fm_wob;
                        let (mut o3, mut o2, mut o1) = (0.0f64, 0.0f64, 0.0f64);
                        let mut carrier_sum = 0.0;
                        let mut loudest = 0.0;
                        let mut attacking = false;
                        {
                            let tr = &mut self.tracks[t];
                            let vo = &mut tr.voices[v];
                            for op in (0..OPS).rev() {
                                let mut e = vo.env[op];
                                let st = vo.stage[op];
                                if st == 0 {
                                    e += tr.atk_inc[op] * jit;
                                    if e >= 1.0 { e = 1.0; vo.stage[op] = 1; }
                                    attacking = true;
                                } else if st == 1 {
                                    let s = tr.params[op * 6 + 4];
                                    e = s + (e - s) * (if jit == 1.0 { tr.dec_coef[op] } else { 1.0 - (1.0 - tr.dec_coef[op]) * jit });
                                } else { e *= if jit == 1.0 { tr.rel_coef[op] } else { 1.0 - (1.0 - tr.rel_coef[op]) * jit }; }
                                vo.env[op] = e;
                                let m = if op == 3 { (vo.fb1 + vo.fb2) * 0.5 * fb_amt }
                                    else if algo == 0 { (if op == 2 { o3 } else if op == 1 { o2 } else { o1 }) * MOD_DEPTH }
                                    else if algo == 1 { if op == 2 { o3 * MOD_DEPTH } else if op == 0 { o1 * MOD_DEPTH } else { 0.0 } }
                                    else if algo == 2 { if op == 0 { (o1 + o2 + o3) * MOD_DEPTH } else { 0.0 } }
                                    else { 0.0 };
                                let m = m * mv;
                                let ph = vo.phase[op];
                                let y = (TAU * (ph + m)).sin() * e * tr.params[op * 6 + 1];
                                let mut np = ph + (base * tr.params[op * 6]) / sr;
                                np -= np.floor();
                                vo.phase[op] = np;
                                if op == 3 { vo.fb2 = vo.fb1; vo.fb1 = y; o3 = y; }
                                else if op == 2 { o2 = y; }
                                else if op == 1 { o1 = y; }
                                if carriers[op] == 1 { carrier_sum += y; if e > loudest { loudest = e; } }
                            }
                        }
                        let mut ns = 0.0;
                        if noise > 0.0 {
                            let nz = self.next_noise();
                            let noise_coef = self.tracks[t].noise_coef;
                            let vo = &mut self.tracks[t].voices[v];
                            let lp = vo.noise_lp + tone * (nz - vo.noise_lp);
                            vo.noise_lp = lp;
                            ns = lp * vo.noise_env * noise;
                            vo.noise_env *= noise_coef;
                            if vo.noise_env > loudest { loudest = vo.noise_env; }
                        }
                        let vo = &mut self.tracks[t].voices[v];
                        mono += (carrier_sum / nc + ns) * vo.amp;
                        if !attacking && loudest < SILENT { vo.active = false; }
                    }
                    let tr = &mut self.tracks[t];
                    if tr.lp_on { let k = tr.lp_k; let (_, low) = svf(&k, &mut tr.lp_s, mono); mono = low; }
                    if tr.hp_on { let k = tr.hp_k; let (band, low) = svf(&k, &mut tr.hp_s, mono); mono = mono - SQRT2 * band - low; }
                    mono *= tr.gain_now;
                    // the sidechain (engine.ts): this track's level to its follower; ducked under another, it drops by that one's
                    let lvl = match keys { Some(k) => (mono + k[(at + j) * TRACKS + t] as f64).abs(), None => mono.abs() };
                    let from = tr.params[P_DUCK_FROM] as usize;
                    if from >= 1 && from - 1 != t { mono *= 1.0 - tr.params[P_DUCK] * (self.duck_env[from - 1] * DUCK_SENS).min(1.0); }
                    let de = self.duck_env[t];
                    self.duck_env[t] = lvl + (de - lvl) * (if lvl > de { self.duck_atk } else { self.duck_rel });
                    let cb = t * CH_LEN;
                    let cw = self.ch_w;
                    self.ch_buf[cb + cw] = mono;
                    let cm = tr.params[P_CHORUS] as usize;
                    let (ml, mr);
                    if cm > 0 {
                        let cp = tr.ch_ph;
                        let tri = 1.0 - 4.0 * (cp - 0.5).abs();
                        let mut q = cp + CH_RATE[cm] / sr; q -= q.floor(); tr.ch_ph = q;
                        if cm == 7 {
                            let s = (TAU * cp).sin();
                            ml = mono * (1.0 - PAN_DEPTH * (0.5 + 0.5 * s)) * pl;
                            mr = mono * (1.0 - PAN_DEPTH * (0.5 - 0.5 * s)) * pr;
                        } else if cm == 6 {
                            let qr = cp + 0.25 - (cp + 0.25).floor();
                            ml = (mono * ROT_DRY + rot_tap(&self.ch_buf, cb, cw, sr, cp) * ROT_WET) * pl;
                            mr = (mono * ROT_DRY + rot_tap(&self.ch_buf, cb, cw, sr, qr) * ROT_WET) * pr;
                        } else if cm == 5 {
                            let g = ((PI * PH_LO * (PH_HI / PH_LO).powf(0.5 + 0.5 * tri)) / sr).tan();
                            let a = (g - 1.0) / (g + 1.0);
                            let mut y = mono + PH_FB * (tr.ph_y - mono);
                            for z in tr.ph_z.iter_mut() {
                                let o = a * y + *z;
                                *z = y - a * o;
                                y = o;
                            }
                            tr.ph_y = y;
                            let w = 0.5 * (mono + y);
                            ml = w * pl; mr = w * pr;
                        } else {
                            let d = (CH_MIN[cm] + (CH_MAX[cm] - CH_MIN[cm]) * (0.5 + 0.5 * tri)) * sr * 0.001;
                            let rp = cw as f64 - d + CH_LEN as f64;
                            let rf = rp.floor();
                            let fr = rp - rf;
                            let ri = rf as usize;
                            let i0 = if ri >= CH_LEN { ri - CH_LEN } else { ri };
                            let i1 = if i0 + 1 == CH_LEN { 0 } else { i0 + 1 };
                            let raw = self.ch_buf[cb + i0] + (self.ch_buf[cb + i1] - self.ch_buf[cb + i0]) * fr;
                            if cm == 4 {
                                self.ch_buf[cb + cw] = mono + FL_FB * (raw - mono);
                                let w = 0.5 * (mono + raw);
                                ml = w * pl; mr = w * pr;
                            } else {
                                let wet = tr.ch_lp + self.ch_k * (raw - tr.ch_lp);
                                tr.ch_lp = wet;
                                ml = (mono + wet * CH_WET) * pl;
                                mr = (mono - wet * CH_WET) * pr;
                            }
                        }
                    } else { ml = mono * pl; mr = mono * pr; }
                    // a track with a Shape waits in its own chunk; the rest go straight into the sum
                    if self.ins_live[t] || self.tap_now[t] != 0 { let o = (t * CHUNK + j) * 2; self.tb[o] = ml; self.tb[o + 1] = mr; continue; }
                    l += ml;
                    r += mr;
                    let sa = tr.params[P_SEND];
                    sl += ml * sa;
                    sr2 += mr * sa;
                    let sb = tr.params[P_SEND2];
                    al += ml * sb;
                    ar += mr * sb;
                }
                self.ch_w = if self.ch_w + 1 == CH_LEN { 0 } else { self.ch_w + 1 };
                self.beat += beat_inc;
                if self.click_env > SILENT {
                    let c = (TAU * self.click_phase).sin() * self.click_env;
                    self.click_phase += self.click_freq / sr;
                    self.click_phase -= self.click_phase.floor();
                    self.click_env *= self.click_coef;
                    l += c; r += c;
                }
                self.mix[j * 2] = l; self.mix[j * 2 + 1] = r; self.snd[j * 2] = sl; self.snd[j * 2 + 1] = sr2; self.snd2[j * 2] = al; self.snd2[j * 2 + 1] = ar;
            }
            // each Shape on its track's chunk, then into the sum and the send, track by track
            // a tapped one (after its Shape) out to its amp in mono, centred as the amp hears a take
            for t in 0..TRACKS {
                if !self.ins_live[t] && self.tap_now[t] == 0 { continue; }
                let buf = &mut self.tb[t * CHUNK * 2..(t * CHUNK + k) * 2];
                if self.ins_live[t] { self.inserts[t].insert(buf, k); }
                if self.tap_now[t] == 1 { continue; }
                let (sa, sb) = (self.tracks[t].params[P_SEND], self.tracks[t].params[P_SEND2]);
                for j in 0..k * 2 { self.mix[j] += buf[j]; self.snd[j] += buf[j] * sa; self.snd2[j] += buf[j] * sb; }
            }
            if let Some(tp) = taps.as_deref_mut() {
                for t in 0..TRACKS {
                    let o = t * CHUNK * 2;
                    let out1 = self.tap_now[t] == 1;
                    let (pl, pr) = if out1 { (self.tracks[t].pan_l, self.tracks[t].pan_r) } else { (1.0, 1.0) };
                    let g = (pl + pr) * std::f64::consts::FRAC_1_SQRT_2;
                    for j in 0..k {
                        let mut y = if self.tap_now[t] != 0 { (self.tb[o + j * 2] * pl + self.tb[o + j * 2 + 1] * pr) * std::f64::consts::FRAC_1_SQRT_2 } else { 0.0 };
                        // the NaN guard, for a track the master never sees (a listened one's copy is only zeroed: the master counts it)
                        if !y.is_finite() { if self.tap_now[t] == 1 { self.nans += 1.0; self.panic(); self.tb[o + j * 2] = 0.0; self.tb[o + j * 2 + 1] = 0.0; } y = 0.0; }
                        tp[(at + j) * TRACKS + t] = y as f32;
                        if let Some(sd) = sides.as_deref_mut() {
                            let i = ((at + j) * TRACKS + t) * 2;
                            sd[i] = if out1 { (self.tb[o + j * 2] * g) as f32 } else { 0.0 };
                            sd[i + 1] = if out1 { (self.tb[o + j * 2 + 1] * g) as f32 } else { 0.0 };
                        }
                    }
                }
            }
            for j in 0..k {
                let f = at + j;
                let (mut l, mut r) = (self.mix[j * 2], self.mix[j * 2 + 1]);
                let (sl, sr2) = (self.snd[j * 2], self.snd[j * 2 + 1]);
                let yl = l - self.dc_xl + self.dc_r * self.dc_yl;
                self.dc_xl = l; self.dc_yl = yl;
                let yr = r - self.dc_xr + self.dc_r * self.dc_yr;
                self.dc_xr = r; self.dc_yr = yr;
                self.master += (self.master_target - self.master) * MASTER_SMOOTH;
                l = yl * self.master; r = yr * self.master;
                if !l.is_finite() || !r.is_finite() {
                    self.nans += 1.0;
                    self.panic();
                    l = 0.0; r = 0.0;
                }
                let pk = l.abs().max(r.abs());
                self.lim_env = if pk > self.lim_env { pk } else { pk + (self.lim_env - pk) * self.lim_rel };
                let g = if self.lim_env > CEILING { CEILING / self.lim_env } else { 1.0 };
                if g < self.min_gain { self.min_gain = g; }
                l = (l * g).max(-CEILING).min(CEILING);
                r = (r * g).max(-CEILING).min(CEILING);
                if l.abs() > self.peak_l { self.peak_l = l.abs(); }
                if r.abs() > self.peak_r { self.peak_r = r.abs(); }
                out[f * 2] = l as f32;
                out[f * 2 + 1] = r as f32;
                if let Some(s) = send.as_deref_mut() {
                    let a = sl * self.master;
                    let b = sr2 * self.master;
                    let ok = a.is_finite() && b.is_finite();
                    s[f * 2] = if ok { a.max(-1.0).min(1.0) as f32 } else { 0.0 };
                    s[f * 2 + 1] = if ok { b.max(-1.0).min(1.0) as f32 } else { 0.0 };
                }
                if let Some(s) = send2.as_deref_mut() {
                    let a = self.snd2[j * 2] * self.master;
                    let b = self.snd2[j * 2 + 1] * self.master;
                    let ok = a.is_finite() && b.is_finite();
                    s[f * 2] = if ok { a.max(-1.0).min(1.0) as f32 } else { 0.0 };
                    s[f * 2 + 1] = if ok { b.max(-1.0).min(1.0) as f32 } else { 0.0 };
                }
            }
            at += k;
        }
    }

    pub fn meter(&mut self, out: &mut [f32]) {
        if out.len() < 4 { return; }
        out[0] = self.peak_l as f32; out[1] = self.peak_r as f32;
        out[2] = self.min_gain as f32; out[3] = self.nans as f32;
        self.peak_l = 0.0; self.peak_r = 0.0; self.min_gain = 1.0;
    }
}

// ---- C ABI: bun:ffi on the host, WebAssembly exports in the AudioWorklet ----

#[no_mangle]
pub extern "C" fn fm_new(sample_rate: f64) -> *mut Engine {
    if !(sample_rate >= 8000.0 && sample_rate <= 384000.0) { return std::ptr::null_mut(); }
    Box::into_raw(Box::new(Engine::new(sample_rate)))
}

/// # Safety
/// `e` must come from `fm_new` and not be used after this call.
#[no_mangle]
pub unsafe extern "C" fn fm_free(e: *mut Engine) { if !e.is_null() { drop(Box::from_raw(e)); } }

macro_rules! with {
    ($e:ident, $body:expr) => { if let Some($e) = unsafe { $e.as_mut() } { $body } };
}

#[no_mangle]
pub extern "C" fn fm_set_param(e: *mut Engine, track: u32, index: u32, value: f64) { with!(e, e.set_param(track as usize, index as usize, value)) }
#[no_mangle]
pub extern "C" fn fm_set_mute(e: *mut Engine, track: u32, muted: u32) { with!(e, e.set_mute(track as usize, muted != 0)) }
#[no_mangle]
pub extern "C" fn fm_set_master(e: *mut Engine, gain: f64) { with!(e, e.set_master(gain)) }
#[no_mangle]
pub extern "C" fn fm_set_tempo(e: *mut Engine, bpm: f64) { with!(e, e.set_tempo(bpm)) }
#[no_mangle]
pub extern "C" fn fm_set_beat(e: *mut Engine, beats: f64) { with!(e, e.set_beat(beats)) }
#[no_mangle]
pub extern "C" fn fm_set_bend(e: *mut Engine, track: u32, semitones: f64) { with!(e, e.set_bend(track as usize, semitones)) }
#[no_mangle]
pub extern "C" fn fm_note_on(e: *mut Engine, track: u32, id: u32, midi: f64, velocity: f64) { with!(e, e.note_on(track as usize, id, midi, velocity)) }
#[no_mangle]
pub extern "C" fn fm_note_off(e: *mut Engine, track: u32, id: u32) { with!(e, e.note_off(track as usize, id)) }
#[no_mangle]
pub extern "C" fn fm_all_off(e: *mut Engine) { with!(e, e.all_off()) }
#[no_mangle]
pub extern "C" fn fm_panic(e: *mut Engine) { with!(e, e.panic()) }
#[no_mangle]
pub extern "C" fn fm_click(e: *mut Engine, accent: u32) { with!(e, e.click(accent != 0)) }

/// # Safety
/// `out`, and `send` and `send2` unless null, must point to at least `frames * 2` f32s; `taps` and `keys` unless
/// null to `frames * TRACKS`.
#[no_mangle]
pub unsafe extern "C" fn fm_render(e: *mut Engine, out: *mut f32, send: *mut f32, taps: *mut f32, send2: *mut f32, keys: *const f32, frames: u32) {
    fm_render_sides(e, out, send, taps, send2, keys, std::ptr::null_mut(), frames)
}

/// `fm_render`, with the tapped tracks' two sides. A call of its own, so a page and a library from different days still
/// play together (wasm.ts goes without the sides when the library has none).
///
/// # Safety
/// As `fm_render`; `sides` unless null must point to at least `frames * TRACKS * 2` f32s.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn fm_render_sides(e: *mut Engine, out: *mut f32, send: *mut f32, taps: *mut f32, send2: *mut f32, keys: *const f32, sides: *mut f32, frames: u32) {
    if out.is_null() { return; }
    let buf = std::slice::from_raw_parts_mut(out, frames as usize * 2);
    let snd = if send.is_null() { None } else { Some(std::slice::from_raw_parts_mut(send, frames as usize * 2)) };
    let tp = if taps.is_null() { None } else { Some(std::slice::from_raw_parts_mut(taps, frames as usize * TRACKS)) };
    let snd2 = if send2.is_null() { None } else { Some(std::slice::from_raw_parts_mut(send2, frames as usize * 2)) };
    let ks = if keys.is_null() { None } else { Some(std::slice::from_raw_parts(keys, frames as usize * TRACKS)) };
    let sd = if sides.is_null() { None } else { Some(std::slice::from_raw_parts_mut(sides, frames as usize * TRACKS * 2)) };
    with!(e, e.render(buf, snd, tp, snd2, ks, sd, frames as usize))
}

#[no_mangle]
/// `mode`: 0 off, 1 out of the sum (an Amp insert), 2 a copy for the page (the track stays in the sum).
pub extern "C" fn fm_set_tap(e: *mut Engine, track: u32, mode: u32) { with!(e, e.set_tap(track as usize, mode.min(2) as u8)) }

/// # Safety
/// `out` must point to at least 4 f32s.
#[no_mangle]
pub unsafe extern "C" fn fm_meter(e: *mut Engine, out: *mut f32) {
    if out.is_null() { return; }
    let buf = std::slice::from_raw_parts_mut(out, 4);
    with!(e, e.meter(buf))
}

#[no_mangle]
pub extern "C" fn fm_track_eq_set(e: *mut Engine, track: u32, band: u32, kind: u32, freq: f64, gain: f64, width: f64, slope: f64, on: u32) {
    with!(e, e.set_track_band(track as usize, band as usize, kind, freq, gain, width, slope, on != 0))
}

// ---- Shape, the master EQ (src/eq.rs) ----

#[no_mangle]
pub extern "C" fn fm_eq_new(sample_rate: f64) -> *mut eq::Eq {
    if !(sample_rate >= 8000.0 && sample_rate <= 384000.0) { return std::ptr::null_mut(); }
    Box::into_raw(Box::new(eq::Eq::new(sample_rate)))
}

/// # Safety
/// `q` must come from `fm_eq_new` and not be used after this call.
#[no_mangle]
pub unsafe extern "C" fn fm_eq_free(q: *mut eq::Eq) { if !q.is_null() { drop(Box::from_raw(q)); } }

#[no_mangle]
pub extern "C" fn fm_eq_set(q: *mut eq::Eq, band: u32, kind: u32, freq: f64, gain: f64, width: f64, slope: f64, on: u32) {
    with!(q, q.set_band(band as usize, kind, freq, gain, width, slope, on != 0))
}
#[no_mangle]
pub extern "C" fn fm_eq_reset(q: *mut eq::Eq) { with!(q, q.reset()) }

/// # Safety
/// `buf` must point to at least `frames * 2` f32s.
#[no_mangle]
pub unsafe extern "C" fn fm_eq_process(q: *mut eq::Eq, buf: *mut f32, frames: u32) {
    if buf.is_null() { return; }
    let b = std::slice::from_raw_parts_mut(buf, frames as usize * 2);
    with!(q, q.process(b, frames as usize))
}

// ---- Someone else's sound on its beat (src/remote.rs) ----

#[no_mangle]
pub extern "C" fn fm_remote_new(nominal: f64) -> *mut remote::Remote {
    if !(nominal > 0.0 && nominal.is_finite()) { return std::ptr::null_mut(); }
    Box::into_raw(Box::new(remote::Remote::new(nominal)))
}
/// # Safety
/// `r` must come from `fm_remote_new` and not be used after this call.
#[no_mangle]
pub unsafe extern "C" fn fm_remote_free(r: *mut remote::Remote) { if !r.is_null() { drop(Box::from_raw(r)); } }
#[no_mangle]
pub extern "C" fn fm_remote_set_nominal(r: *mut remote::Remote, nominal: f64) { with!(r, r.set_nominal(nominal)) }
/// # Safety
/// `buf` must hold `len` samples.
#[no_mangle]
pub unsafe extern "C" fn fm_remote_push(r: *mut remote::Remote, beat: f64, buf: *const f32, len: u32) {
    if buf.is_null() { return; }
    let b = std::slice::from_raw_parts(buf, len as usize);
    with!(r, r.push(beat, b))
}
/// # Safety
/// `out` must hold `frames` samples.
#[no_mangle]
pub unsafe extern "C" fn fm_remote_mix(r: *mut remote::Remote, out: *mut f32, frames: u32, beat0: f64, bpf: f64, gain: f64) {
    if out.is_null() { return; }
    let o = std::slice::from_raw_parts_mut(out, frames as usize);
    with!(r, r.mix(o, beat0, bpf, gain))
}
#[no_mangle]
pub extern "C" fn fm_remote_late(r: *mut remote::Remote) -> u32 { unsafe { r.as_ref() }.map_or(0, |r| r.late()) }

// ---- The circuit amp (crates/q_amp) ----

/// # Safety
/// `p` must point to `len` f64s, or be null.
unsafe fn desc<'a>(p: *const f64, len: u32) -> &'a [f64] {
    if p.is_null() { &[] } else { std::slice::from_raw_parts(p, len as usize) }
}

#[no_mangle]
pub extern "C" fn fm_amp_new(sample_rate: f64, oversample: u32, input_volts: f64, power: f64, noise: f64) -> *mut circuit::Rig {
    if !(sample_rate >= 8000.0 && sample_rate <= 384000.0) || !(1..=16).contains(&oversample) { return std::ptr::null_mut(); }
    Box::into_raw(Box::new(circuit::Rig::new(sample_rate, oversample as usize, input_volts, power, noise)))
}

/// # Safety
/// `r` must come from `fm_amp_new` and not be used after this call.
#[no_mangle]
pub unsafe extern "C" fn fm_amp_free(r: *mut circuit::Rig) { if !r.is_null() { drop(Box::from_raw(r)); } }

/// Appends a link, with its mods (rig.ts `encodeMods`; len 0 for none): its index, or -1 for a malformed or singular netlist.
/// # Safety
/// `net` must point to `len` f64s, `mods` to `mods_len` (or be null).
#[no_mangle]
pub unsafe extern "C" fn fm_amp_push(r: *mut circuit::Rig, net: *const f64, len: u32, mods: *const f64, mods_len: u32, gain: f64) -> i32 {
    let (d, m) = (desc(net, len), desc(mods, mods_len));
    match r.as_mut() { Some(r) => r.push(d, m, gain).map_or(-1, |i| i as i32), None => -1 }
}

/// # Safety
/// `net` must point to `len` f64s, `mods` to `mods_len` (or be null).
#[no_mangle]
pub unsafe extern "C" fn fm_amp_set_link(r: *mut circuit::Rig, i: u32, net: *const f64, len: u32, mods: *const f64, mods_len: u32) -> u32 {
    let (d, m) = (desc(net, len), desc(mods, mods_len));
    match r.as_mut() { Some(r) => r.set_link(i as usize, d, m) as u32, None => 0 }
}

#[no_mangle]
pub extern "C" fn fm_amp_set_gain(r: *mut circuit::Rig, i: u32, gain: f64) { with!(r, r.set_gain(i as usize, gain)) }
#[no_mangle]
pub extern "C" fn fm_amp_set_pot(r: *mut circuit::Rig, i: u32, pot: u32, at: f64) { with!(r, r.set_pot(i as usize, pot as usize, at)) }
#[no_mangle]
pub extern "C" fn fm_amp_set_power(r: *mut circuit::Rig, power: f64) { with!(r, r.set_power(power)) }
#[no_mangle]
pub extern "C" fn fm_amp_set_noise(r: *mut circuit::Rig, noise: f64) { with!(r, r.set_noise(noise)) }
/// The power stage: tube pairs, the supply's ohms, the ohms on the speaker jack (0 for none).
#[no_mangle]
pub extern "C" fn fm_amp_set_output(r: *mut circuit::Rig, pairs: f64, sag: f64, load: f64) { with!(r, r.set_output(pairs, sag, load)) }
#[no_mangle]
pub extern "C" fn fm_amp_set_load(r: *mut circuit::Rig, load: f64) { with!(r, r.set_load(load)) }
/// The power stage's bias tremolo: rate (Hz) and depth (0 to 1; 0 for none).
#[no_mangle]
pub extern "C" fn fm_amp_set_trem(r: *mut circuit::Rig, hz: f64, depth: f64) { with!(r, r.set_trem(hz, depth)) }
/// The cabinet's impulse response (len 0 for none).
/// # Safety
/// `ir` must point to `len` f64s, or be null.
#[no_mangle]
pub unsafe extern "C" fn fm_amp_set_cab(r: *mut circuit::Rig, ir: *const f64, len: u32) {
    let d = desc(ir, len);
    with!(r, r.set_cab(d))
}
/// 0 while the amp is fine, 1 once it was played with nothing on the speaker jack.
#[no_mangle]
pub extern "C" fn fm_amp_fault(r: *mut circuit::Rig) -> u32 { unsafe { r.as_ref() }.map_or(0, |r| r.fault()) }
#[no_mangle]
pub extern "C" fn fm_amp_supply(r: *mut circuit::Rig) -> f64 { unsafe { r.as_ref() }.map_or(0.0, |r| r.supply()) }

/// Mono, in place: `frames` samples in (full scale ±1), volts at the speaker out.
/// # Safety
/// `buf` must point to at least `frames` f32s.
#[no_mangle]
pub unsafe extern "C" fn fm_amp_process(r: *mut circuit::Rig, buf: *mut f32, frames: u32) {
    if buf.is_null() { return; }
    let b = std::slice::from_raw_parts_mut(buf, frames as usize);
    with!(r, r.process(b))
}

/// Each link's biggest swing since the last call (then cleared), one f32 per link.
/// # Safety
/// `out` must point to at least as many f32s as the rig has links.
#[no_mangle]
pub unsafe extern "C" fn fm_amp_levels(r: *mut circuit::Rig, out: *mut f32) {
    if out.is_null() { return; }
    if let Some(r) = r.as_mut() { let o = std::slice::from_raw_parts_mut(out, r.links()); r.levels(o); }
}

/// A scope on link `link`'s node `node` (`encodeNetlist`'s numbering), or none (`link` < 0): 1 if set as asked.
#[no_mangle]
pub extern "C" fn fm_amp_set_scope(r: *mut circuit::Rig, link: i32, node: i32) -> u32 {
    let at = if link < 0 || node < 0 { None } else { Some((link as usize, node as usize)) };
    unsafe { r.as_mut() }.map_or(0, |r| r.set_scope(at) as u32)
}

/// The scope's samples since the last call (oldest first, at most `max`) into `out`: how many.
/// # Safety
/// `out` must point to at least `max` f32s.
#[no_mangle]
pub unsafe extern "C" fn fm_amp_scope(r: *mut circuit::Rig, out: *mut f32, max: u32) -> u32 {
    if out.is_null() { return 0; }
    match r.as_mut() { Some(r) => r.take_scope(std::slice::from_raw_parts_mut(out, max as usize)) as u32, None => 0 }
}

#[no_mangle]
pub extern "C" fn fm_amp_misses(r: *mut circuit::Rig) -> f64 { unsafe { r.as_ref() }.map_or(0.0, |r| r.misses() as f64) }
#[no_mangle]
pub extern "C" fn fm_amp_iterations(r: *mut circuit::Rig) -> f64 { unsafe { r.as_ref() }.map_or(0.0, |r| r.iterations_per_step()) }

// ---- a player's own CLAP and VST3 plugins (desktop only) ----
//
// Text (a list, a parameter sheet, why something failed) is JSON or plain UTF-8 written into the caller's buffer:
// each call returns the length it needs, so a buffer that was too small is grown and the call made again.

#[cfg(not(target_arch = "wasm32"))]
mod plugin_ffi {
    use super::clap::{describe_json, gui::Kind, params_json};
    use super::hosted::{system_plugins, Bundle, Plugin};
    use std::cell::RefCell;

    thread_local! { static ERROR: RefCell<String> = const { RefCell::new(String::new()) }; }
    fn fail<T>(why: String) -> *mut T { ERROR.with(|e| *e.borrow_mut() = why); std::ptr::null_mut() }

    unsafe fn give(s: &str, out: *mut u8, cap: u32) -> u32 {
        if !out.is_null() && s.len() <= cap as usize { std::ptr::copy_nonoverlapping(s.as_ptr(), out, s.len()); }
        s.len() as u32
    }

    /// Why the last `fm_plugin_open` or `fm_plugin_new` on this thread returned null.
    /// # Safety
    /// `out` must point to `cap` bytes, or be null.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_error(out: *mut u8, cap: u32) -> u32 { ERROR.with(|e| give(&e.borrow(), out, cap)) }

    /// The plugins the system keeps rather than a folder (macOS's Audio Units), as a JSON array of the names
    /// `fm_plugin_open` takes (`au:type:subtype:maker`); `[]` elsewhere.
    /// # Safety
    /// `out` must point to `cap` bytes, or be null.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_system(out: *mut u8, cap: u32) -> u32 {
        let mut s = String::from("[");
        for (i, n) in system_plugins().iter().enumerate() { if i > 0 { s.push(','); } super::clap::json_str(n, &mut s); }
        s.push(']');
        give(&s, out, cap)
    }

    /// Opens an `au:` name, a `.clap` or a `.vst3` (a file, or a bundle folder); null on failure (`fm_plugin_error` says why).
    /// # Safety
    /// `path` must point to `len` bytes of UTF-8.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_open(path: *const u8, len: u32) -> *mut Bundle {
        if path.is_null() { return fail("no path".into()); }
        let Ok(p) = std::str::from_utf8(std::slice::from_raw_parts(path, len as usize)) else { return fail("a path that isn't UTF-8".into()) };
        match Bundle::open(p) { Ok(b) => Box::into_raw(Box::new(b)), Err(why) => fail(why) }
    }

    /// # Safety
    /// `b` from `fm_plugin_open`, not used after; plugins made from it keep the library loaded until they're freed.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_close(b: *mut Bundle) { if !b.is_null() { drop(Box::from_raw(b)); } }

    /// The bundle's plugins as JSON (`clap::describe_json`).
    /// # Safety
    /// `b` from `fm_plugin_open`; `out` must point to `cap` bytes, or be null.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_list(b: *mut Bundle, out: *mut u8, cap: u32) -> u32 {
        b.as_ref().map_or(0, |b| give(&describe_json(&b.plugins()), out, cap))
    }

    /// Starts plugin `index` of the bundle at `sample_rate`; null on failure (`fm_plugin_error` says why).
    /// # Safety
    /// `b` from `fm_plugin_open`.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_new(b: *mut Bundle, index: u32, sample_rate: f64) -> *mut Plugin {
        let Some(b) = b.as_ref() else { return fail("no bundle".into()) };
        if !(8000.0..=384000.0).contains(&sample_rate) { return fail(format!("{sample_rate} Hz isn't a sample rate")); }
        match b.make(index, sample_rate) { Ok(p) => Box::into_raw(Box::new(p)), Err(why) => fail(why) }
    }

    /// # Safety
    /// `p` from `fm_plugin_new`, not used after.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_free(p: *mut Plugin) { if !p.is_null() { drop(Box::from_raw(p)); } }

    /// The plugin's parameters as JSON (`clap::params_json`).
    /// # Safety
    /// `p` from `fm_plugin_new`; `out` must point to `cap` bytes, or be null.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_params(p: *mut Plugin, out: *mut u8, cap: u32) -> u32 {
        p.as_ref().map_or(0, |p| give(&params_json(&p.params()), out, cap))
    }

    #[no_mangle]
    pub extern "C" fn fm_plugin_set_param(p: *mut Plugin, id: u32, value: f64) { if let Some(p) = unsafe { p.as_mut() } { p.set_param(id, value) } }
    #[no_mangle]
    pub extern "C" fn fm_plugin_note_on(p: *mut Plugin, key: u32, velocity: f64, channel: u32) { if let Some(p) = unsafe { p.as_mut() } { p.note_on(key, velocity, channel) } }
    #[no_mangle]
    pub extern "C" fn fm_plugin_note_off(p: *mut Plugin, key: u32, channel: u32) { if let Some(p) = unsafe { p.as_mut() } { p.note_off(key, channel) } }

    /// Adds `frames` of the plugin's sound into `out` (interleaved stereo, like `fm_render`). 0 once it has failed.
    /// # Safety
    /// `p` from `fm_plugin_new`; `out` must point to `frames * 2` f32s.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_render(p: *mut Plugin, out: *mut f32, frames: u32) -> u32 {
        let Some(p) = p.as_mut() else { return 0 };
        if out.is_null() { return 0; }
        p.render(std::slice::from_raw_parts_mut(out, frames as usize * 2), frames as usize) as u32
    }

    /// How the plugin's own editor opens here: 0 it has none (or none we can hold), 1 its own window, 2 inside ours.
    #[no_mangle]
    pub extern "C" fn fm_plugin_editor(p: *mut Plugin) -> u32 {
        match unsafe { p.as_ref() }.and_then(|p| p.editor_kind()) { None => 0, Some(Kind::Floating) => 1, Some(Kind::Window) => 2 }
    }

    /// Opens the plugin's editor titled `title` (or brings it forward): 1, or 0 with `fm_plugin_error` saying why. Main thread.
    /// # Safety
    /// `p` from `fm_plugin_new`; `title` must point to `len` bytes of UTF-8, or be null.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_open_editor(p: *mut Plugin, title: *const u8, len: u32) -> u32 {
        let Some(p) = p.as_mut() else { return 0 };
        let title = if title.is_null() { "" } else { std::str::from_utf8(std::slice::from_raw_parts(title, len as usize)).unwrap_or("") };
        match p.open_editor(title) { Ok(()) => 1, Err(why) => { fail::<u8>(why); 0 } }
    }

    #[no_mangle]
    pub extern "C" fn fm_plugin_close_editor(p: *mut Plugin) { if let Some(p) = unsafe { p.as_mut() } { p.close_editor() } }

    /// Runs the editor's window and what the plugin asked of the host; 1 while the editor is open. Main thread.
    #[no_mangle]
    pub extern "C" fn fm_plugin_pump(p: *mut Plugin) -> u32 { unsafe { p.as_mut() }.is_some_and(|p| p.pump()) as u32 }

    /// The parameter moves the plugin made itself since last asked, as JSON (`Plugin::take_changes`).
    /// # Safety
    /// `p` from `fm_plugin_new`; `out` must point to `cap` bytes, or be null.
    #[no_mangle]
    pub unsafe extern "C" fn fm_plugin_changes(p: *mut Plugin, out: *mut u8, cap: u32) -> u32 {
        let Some(p) = p.as_mut() else { return 0 };
        give(&p.take_changes(if out.is_null() { 0 } else { cap as usize }), out, cap)
    }
}

/// f64 buffers in wasm linear memory (a netlist on its way in). Unused on the host.
#[no_mangle]
pub extern "C" fn fm_alloc_f64(len: u32) -> *mut f64 {
    let mut v = vec![0f64; len as usize].into_boxed_slice();
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// # Safety
/// `p`/`len` must come from one `fm_alloc_f64` call.
#[no_mangle]
pub unsafe extern "C" fn fm_dealloc_f64(p: *mut f64, len: u32) {
    if !p.is_null() { drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(p, len as usize))); }
}

/// Buffers in wasm linear memory for the worklet. Unused on the host.
#[no_mangle]
pub extern "C" fn fm_alloc(len: u32) -> *mut f32 {
    let mut v = vec![0f32; len as usize].into_boxed_slice();
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

/// # Safety
/// `p`/`len` must come from one `fm_alloc` call.
#[no_mangle]
pub unsafe extern "C" fn fm_dealloc(p: *mut f32, len: u32) {
    if !p.is_null() { drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(p, len as usize))); }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn silent_until_gain_set_and_never_past_ceiling() {
        let mut e = Engine::new(48000.0);
        let mut out = vec![0f32; 1024];
        e.note_on(0, 1, 60.0, 1.0);
        e.render(&mut out, None, None, None, None, None, 512);
        assert!(out.iter().all(|x| *x == 0.0));
        for t in 0..TRACKS {
            e.set_param(t, P_GAIN, 1e9);
            e.set_param(t, 1, 1.0);
            e.set_param(t, P_FEEDBACK, 1.0);
            for k in 0..VOICES as u32 { e.note_on(t, k, 30.0 + k as f64, 1.0); }
        }
        e.set_master(1.0);
        for _ in 0..200 { e.render(&mut out, None, None, None, None, None, 512); assert!(out.iter().all(|x| x.abs() as f64 <= CEILING + 1e-6)); }
    }
}
