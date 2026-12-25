//! The blown brass voice (mode 4): src/engine/brass.ts, line for line. That file says how it works.
use std::f64::consts::PI;
const TAU: f64 = 2.0 * PI;
const WAVE: usize = 1024;
const COUNTS: [usize; 15] = [130, 96, 72, 48, 36, 27, 20, 15, 11, 8, 6, 4, 3, 2, 1];
const TOP_HZ: f64 = 11000.0;
const BELL_HZ: [[f64; 4]; 3] = [[560.0, 1250.0, 2450.0, 4200.0], [380.0, 750.0, 1900.0, 4200.0], [230.0, 520.0, 1050.0, 2100.0]];
const BELL_WIDE: [[f64; 4]; 3] = [[320.0, 480.0, 700.0, 1300.0], [260.0, 330.0, 800.0, 1300.0], [170.0, 260.0, 450.0, 800.0]];
const BELL_GAIN: [[f64; 4]; 3] = [[0.5, 1.25, 0.7, 0.25], [1.1, 0.9, 0.3, 0.0], [1.0, 1.2, 0.8, 0.45]];
const BELL_BASE: [f64; 3] = [0.34, 0.5, 0.7];
const CUT_LOW: [f64; 3] = [420.0, 260.0, 130.0];
const CUT_SPAN: [f64; 3] = [13.0, 9.5, 17.0];
const DARK: [f64; 3] = [1.0, 0.8, 1.0];
const EVEN_F: usize = 34;
const EVEN_B: usize = 20;
const EVEN_MIDI: f64 = 20.0;
const BEATS: [f64; 3] = [0.0, 0.7, -1.1];
const SIDE: f64 = 0.6;
/// One voice's state: 4 phases, attack, glow, drift, rough, air x2, the low-pass x2, the bell x8.
pub const Z: usize = 20;
/// One track's bell: 4 resonances of [a1, a2, a3, gain].
pub const K: usize = 16;

#[inline]
fn lerp(a: f64, b: f64, k: f64) -> f64 { a + (b - a) * k }
#[inline]
fn lower(kind: f64) -> usize { if kind >= 0.5 { 1 } else { 0 } }
#[inline]
fn between(xs: &[f64; 3], kind: f64) -> f64 { let i = lower(kind); lerp(xs[i], xs[i + 1], kind * 2.0 - i as f64) }

/// What a sample of a note is played with (brass.ts step()).
pub struct Blow {
    pub f: f64, pub loud: f64, pub x: f64, pub lag: f64, pub settle: f64, pub wob: f64, pub hiss: f64,
    pub kind: f64, pub section: f64, pub low: f64, pub air: f64, pub tone: f64,
}

pub struct Brass { sr: f64, limit: f64, src: Vec<f64>, even: Vec<f64> }

impl Brass {
    pub fn new(sr: f64) -> Brass {
        let limit = TOP_HZ.min(sr * 0.45);
        let mut src = vec![0.0; COUNTS.len() * WAVE];
        for (c, &count) in COUNTS.iter().enumerate() {
            for n in 1..=count {
                let nf = n as f64;
                let amp = nf.powf(-0.35);
                let turn = (WAVE as f64 * (0.25 + (0.012 * nf * nf) / (1.0 + nf * 0.16))).floor() as usize;
                for i in 0..WAVE { src[c * WAVE + i] += amp * ((TAU * ((i * n + turn) % WAVE) as f64) / WAVE as f64).sin(); }
            }
        }
        let mut even = vec![0.0; 3 * EVEN_F * EVEN_B];
        for kind in 0..3 {
            for fi in 0..EVEN_F {
                let f = 440.0 * (2.0f64).powf((EVEN_MIDI + fi as f64 * 3.0 - 69.0) / 12.0);
                let top = ((limit / f).floor() as usize).min(COUNTS[0]).max(1);
                for b in 0..EVEN_B {
                    let hard = b as f64 / (EVEN_B - 1) as f64;
                    let cut = CUT_LOW[kind] * CUT_SPAN[kind].powf(hard);
                    let shape = (0.15 + hard * 1.7).min(1.0);
                    let mut power = 0.0;
                    for n in 1..=top {
                        let h = n as f64 * f;
                        let mut bell = BELL_BASE[kind];
                        for i in 0..4 { let d = (h - BELL_HZ[kind][i]) / BELL_WIDE[kind][i]; bell += BELL_GAIN[kind][i] * (-d * d).exp(); }
                        let amp = ((bell * shape + 1.0 - shape) / (1.0 + (h / cut) * (h / cut))) * (n as f64).powf(-0.35);
                        power += amp * amp;
                    }
                    even[(kind * EVEN_F + fi) * EVEN_B + b] = 1.0 / (power / 2.0f64).sqrt();
                }
            }
        }
        Brass { sr, limit, src, even }
    }

    pub fn tune(sr: f64, kind: f64) -> [f64; K] {
        let mut out = [0.0; K];
        let l = lower(kind);
        let u = kind * 2.0 - l as f64;
        for i in 0..4 {
            let f = lerp(BELL_HZ[l][i], BELL_HZ[l + 1][i], u);
            let k = (1.18 * lerp(BELL_WIDE[l][i], BELL_WIDE[l + 1][i], u)) / f;
            let g = ((PI * f) / sr).tan();
            let a1 = 1.0 / (1.0 + g * (g + k));
            out[i * 4] = a1; out[i * 4 + 1] = g * a1; out[i * 4 + 2] = g * g * a1; out[i * 4 + 3] = k * lerp(BELL_GAIN[l][i], BELL_GAIN[l + 1][i], u);
        }
        out
    }

    #[inline]
    fn even_at(&self, f: f64, hard: f64, kind: f64) -> f64 {
        let x = ((69.0 + 12.0 * (f / 440.0).log2() - EVEN_MIDI) / 3.0).max(0.0).min(EVEN_F as f64 - 1.001);
        let y = (hard * (EVEN_B - 1) as f64).min(EVEN_B as f64 - 1.001);
        let (xi, yi) = (x.floor(), y.floor());
        let (u, v) = (x - xi, y - yi);
        let e = &self.even;
        let at = |k: usize| {
            let o = (k * EVEN_F + xi as usize) * EVEN_B + yi as usize;
            lerp(lerp(e[o], e[o + 1], v), lerp(e[o + EVEN_B], e[o + EVEN_B + 1], v), u)
        };
        let l = lower(kind);
        lerp(at(l), at(l + 1), kind * 2.0 - l as f64)
    }

    #[inline]
    fn buzz(&self, ph: &mut f64, f: f64) -> f64 {
        let mut c = 0;
        while c < COUNTS.len() - 1 && COUNTS[c] as f64 * f > self.limit { c += 1; }
        let x = *ph * WAVE as f64;
        let fl = x.floor();
        let w = x - fl;
        let i = fl as usize;
        let a = self.src[c * WAVE + (i & (WAVE - 1))];
        let b = self.src[c * WAVE + ((i + 1) & (WAVE - 1))];
        let q = *ph + f / self.sr;
        *ph = q - q.floor();
        a + (b - a) * w
    }

    pub fn step(&self, z: &mut [f64; Z], bell: &[f64; K], p: &Blow) -> f64 {
        let Blow { f, loud, x, lag, settle, wob, hiss, kind, section, low, air, tone } = *p;
        z[6] += hiss * 0.45 - z[6] * 0.0012;
        z[7] += (hiss * 0.5 - z[7]) * 0.012;
        let base = (f * (2.0f64).powf((z[6] * 0.22) / 1200.0)).max(8.0);
        let bright = (0.2 + 0.8 * x.powf(1.3)) * between(&DARK, kind);
        z[5] += (bright * loud.powf(1.7) - z[5]) * lag;
        let hard = (z[5] * 1.02 + wob * 0.035 + z[7] * 0.5 * (0.5 + 0.5 * x)).max(0.0).min(1.0);
        let side = SIDE * (section * 2.0).min(1.0);
        let ev = self.even_at(base, hard, kind);
        let mut s = self.buzz(&mut z[0], base);
        if side > 0.0 { for i in 1..3 { s += self.buzz(&mut z[i], (base + BEATS[i] * section * 2.0).max(8.0)) * side; } }
        s *= ev;
        if low > 0.0 { s += self.buzz(&mut z[3], base * 0.5) * self.even_at(base * 0.5, hard, kind) * low; }
        s /= (1.0 + 2.0 * side * side + low * low).sqrt();
        let cut = (between(&CUT_LOW, kind) * between(&CUT_SPAN, kind).powf(hard)).min(self.sr * 0.45);
        let g = ((PI * cut) / self.sr).tan();
        let a1 = 1.0 / (1.0 + g * (g + 2.0));
        let a2 = g * a1;
        let a3 = g * a2;
        let v3 = s - z[11];
        let v1 = a1 * z[10] + a2 * v3;
        let v2 = z[11] + a2 * z[10] + a3 * v3;
        z[10] = 2.0 * v1 - z[10]; z[11] = 2.0 * v2 - z[11];
        let mut ring = 0.0;
        for i in 0..4 {
            let (c, q) = (i * 4, 12 + i * 2);
            let u3 = v2 - z[q + 1];
            let u1 = bell[c] * z[q] + bell[c + 1] * u3;
            let u2 = z[q + 1] + bell[c + 1] * z[q] + bell[c + 2] * u3;
            z[q] = 2.0 * u1 - z[q]; z[q + 1] = 2.0 * u2 - z[q + 1];
            ring += u1 * bell[c + 3];
        }
        let shape = (0.15 + hard * 1.7).min(1.0);
        let y = v2 * (between(&BELL_BASE, kind) * shape + 1.0 - shape) + ring * shape;
        z[8] += (hiss - z[8]) * (0.2 + 0.44 * tone);
        z[9] += (z[8] - z[9]) * 0.09;
        let puff = (z[8] - z[9]) * air * (0.04 + 0.05 * settle + 0.045 * y.max(0.0));
        loud * ((y + 0.12 * y * y - 0.12) * (1.0 + z[7] * 0.7 * x) * 0.42 + puff)
    }
}
