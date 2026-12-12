// The solver, written once for the float type `R` (lib.rs includes it as `double` and `single`).
// Physical values come in as f64 (the netlist); per-sample state and math are `R`.

use alloc::vec;
use alloc::vec::Vec;
#[cfg(not(feature = "std"))]
use crate::math::Float as _;

pub const PART: usize = 12;
const FLAG: usize = 11;
const VT: R = 0.02585;
const GMIN: R = 1e-12;
const OPAMP_A0: R = 2e5;
const OPAMP_GBW: R = 3e6;
const OPAMP_R0: R = 1e6;
/// Slew rates (V/µs) at or above this aren't modelled (mna.ts `SLEW_AUDIBLE`).
const SLEW_AUDIBLE: R = 2.0;
const MU: R = 100.0;
// f64 in both builds: the tube tables are made from them in f64.
const EX: f64 = 1.4;
const KG1: R = 1060.0;
const KP: R = 600.0;
const KVB: R = 300.0;
const GG: R = 6.062e-4;
const CG: R = 13.9;
const XI: f64 = 1.354;
const IG0: R = 3.917e-8;
const JUNCTION_IS: R = 1e-14;
const LED_IS: R = 1e-18;
const LED_N: R = 2.0;
// A Zener's breakdown (packages/gear/src/circuit/mna.ts): an ideal junction set to carry 5 mA at `bv`.
const ZENER_IS: R = 1e-12;
const LED_FULL: R = 0.01;
const LAMP_FULL: R = 0.04;
const LDR_GAMMA: R = 0.75;
const POT_GLIDE: R = 0.01;

/// A pot's travel through its taper (0 linear, 1 log, 2 reverse log): the share between `a` and the wiper.
fn taper(kind: R, at: R) -> R {
    if kind == 1.0 { ((81.0 as R).powf(at) - 1.0) / 80.0 } else if kind == 2.0 { 1.0 - ((81.0 as R).powf(1.0 - at) - 1.0) / 80.0 } else { at }
}

// The tube model's curves from tables (#4599). A Newton step is one long chain of
// dependent math (exp, log1p, log, exp for the plate, the same again for the grid), and
// the CPU waits on each link. A table lookup and a short cubic is a much shorter link
// than libm's exp or log, in wasm or native. mna.ts keeps Math.exp and Math.log; these
// agree with them within 1e-7 (softplus near -8) and 1e-9 (the powers), and the amp
// with mna.ts well inside test/circuit.test.ts's bound. The tables are made in f64 for
// both builds and rounded to `R` once.

/// A smooth curve on [lo, hi] as cubic Hermite pieces: its value and slope at x.
struct Curve { lo: R, scale: R, last: usize, c: Vec<[R; 4]> }

impl Curve {
    /// `f` gives the value and slope at a point; `steps` pieces across [lo, hi].
    fn new(lo: f64, hi: f64, steps: usize, f: impl Fn(f64) -> (f64, f64)) -> Curve {
        let h = (hi - lo) / steps as f64;
        let c = (0..steps).map(|i| {
            let ((y0, d0), (y1, d1)) = (f(lo + i as f64 * h), f(lo + (i + 1) as f64 * h));
            let (d0, d1) = (d0 * h, d1 * h);
            [y0, d0, 3.0 * (y1 - y0) - 2.0 * d0 - d1, 2.0 * (y0 - y1) + d0 + d1].map(|v| v as R)
        }).collect();
        Curve { lo: lo as R, scale: (1.0 / h) as R, last: steps - 1, c }
    }
    #[inline]
    fn at(&self, x: R) -> (R, R) {
        let t = (x - self.lo) * self.scale;
        let i = (t as usize).min(self.last); // `as` clamps a negative t to 0
        let s = t - i as R;
        let [a, b, c, d] = self.c[i];
        (a + s * (b + s * (c + s * d)), (b + s * (2.0 * c + s * 3.0 * d)) * self.scale)
    }
}

/// x^p for x > 0, and its slope: x = m·2^e, m in [1, 2), so x^p = m^p (a curve) · 2^(pe) (a list).
struct Power { p: R, mant: Curve, two: Vec<R> }

impl Power {
    fn new(p: f64) -> Power {
        // two[e - 1] is 2^(p·(e − bias)) for a biased exponent e; the bias is EXP_TOP / 2 (1023 in f64).
        let below = (EXP_TOP / 2 - 1) as f64;
        Power {
            p: p as R,
            mant: Curve::new(1.0, 2.0, 64, |m| (m.powf(p), p * m.powf(p - 1.0))),
            two: (0..EXP_TOP).map(|e| (p * (e as f64 - below)).exp2() as R).collect(),
        }
    }
    /// x^p; 0 below the normal range (a tube current that small is none).
    #[inline]
    fn at(&self, x: R) -> R {
        let bits = x.to_bits();
        let e = (bits >> MANT_BITS) as usize; // biased exponent: 0 is subnormal, x > 0 so no sign bit
        if e == 0 || e > EXP_TOP { return if e == 0 { 0.0 } else { x.powf(self.p) }; }
        let m = R::from_bits((bits & MANT_MASK) | ONE_BITS);
        self.mant.at(m).0 * self.two[e - 1]
    }
}

/// softplus ln(1 + e^x) and its slope, the sigmoid: a curve on [−8, 8], and past it one
/// exp and three terms of the series, which are exact to 1e-14 out there.
#[inline]
fn softplus(t: &Tables, x: R) -> (R, R) {
    if x < -8.0 {
        let e = x.exp();
        (e * (1.0 - e * (0.5 - e / 3.0)), e / (1.0 + e))
    } else if x > 8.0 {
        let e = (-x).exp();
        (x + e * (1.0 - e * (0.5 - e / 3.0)), 1.0 / (1.0 + e))
    } else {
        t.softplus.at(x)
    }
}

struct Tables { softplus: Curve, plate: Power, grid: Power }

fn make_tables() -> Tables {
    Tables {
        softplus: Curve::new(-8.0, 8.0, 1024, |x: f64| (x.exp().ln_1p(), 1.0 / (1.0 + (-x).exp()))),
        plate: Power::new(EX),
        grid: Power::new(XI - 1.0),
    }
}

#[cfg(feature = "std")]
fn tables() -> &'static Tables {
    static T: std::sync::OnceLock<Tables> = std::sync::OnceLock::new();
    T.get_or_init(make_tables)
}

/// Without std there is no OnceLock: the first caller to finish building the tables publishes them,
/// and a caller that lost the race drops its copy. Built once in practice (`Circuit::new` calls it).
#[cfg(not(feature = "std"))]
fn tables() -> &'static Tables {
    use alloc::boxed::Box;
    use core::ptr::null_mut;
    use core::sync::atomic::{AtomicPtr, Ordering};
    static T: AtomicPtr<Tables> = AtomicPtr::new(null_mut());
    let now = T.load(Ordering::Acquire);
    if !now.is_null() {
        // SAFETY: a published pointer came from Box::into_raw below and is never freed.
        return unsafe { &*now };
    }
    let mine = Box::into_raw(Box::new(make_tables()));
    match T.compare_exchange(null_mut(), mine, Ordering::AcqRel, Ordering::Acquire) {
        // SAFETY: `mine` is now published and lives for the program.
        Ok(_) => unsafe { &*mine },
        Err(won) => {
            // SAFETY: `mine` was never published, so this is its only owner; `won` is published.
            drop(unsafe { Box::from_raw(mine) });
            unsafe { &*won }
        }
    }
}

fn pnjlim(v: R, vold: R, nvt: R, vcrit: R) -> R {
    if v > vcrit && (v - vold).abs() > 2.0 * nvt {
        if vold > 0.0 {
            let arg = 1.0 + (v - vold) / nvt;
            return if arg > 0.0 { vold + nvt * arg.ln() } else { vcrit };
        }
        return nvt * (v / nvt).ln();
    }
    v
}

/// `$name` solves A x = b in place (n×n inside a row stride of `m`), partial pivoting, in `$t`. False if singular.
macro_rules! lu {
    ($name:ident, $t:ty, $tiny:expr) => {
        fn $name(a: &mut [$t], b: &mut [$t], n: usize, m: usize) -> bool {
            for c in 0..n {
                let mut p = c;
                let mut best = a[c * m + c].abs();
                for r in c + 1..n {
                    let v = a[r * m + c].abs();
                    if v > best { best = v; p = r; }
                }
                if best < $tiny { return false; }
                if p != c {
                    for k in c..n { a.swap(c * m + k, p * m + k); }
                    b.swap(c, p);
                }
                let inv = 1.0 / a[c * m + c];
                for r in c + 1..n {
                    let f = a[r * m + c] * inv;
                    if f == 0.0 { continue; }
                    for k in c + 1..n { a[r * m + k] -= f * a[c * m + k]; }
                    b[r] -= f * b[c];
                }
            }
            for r in (0..n).rev() {
                let mut s = b[r];
                for k in r + 1..n { s -= a[r * m + k] * b[k]; }
                b[r] = s / a[r * m + r];
            }
            true
        }
    };
}
// The per-sample and rest solves, in `R`.
lu!(solve, R, TINY);
// The transient matrix's inverse, once per circuit, in f64 for both builds (rounded to `R` after).
lu!(solve_wide, f64, 1e-300);

struct Cap { a: usize, b: usize, g: R, v: R, i: R, ieq: R }
struct Hiss { a: usize, b: usize, sigma: R }
struct Diode { port: usize, is: R, nvt: R }
struct Junction { port: usize, nvt: R, vcrit: R }
struct Triode { pk: usize, gk: usize }
struct Inductor { a: usize, b: usize, gl: R, rw: R, g: R, v: R, i: R, ieq: R }
struct Bjt { be: usize, bc: usize, is: R, bf: R, br: R, leak: R }
struct Jfet { ds: usize, gs: usize, beta: R, vp: R, lambda: R }
struct Ota { vd: usize, abc: usize, out: usize }
struct Slew { vd: usize, out: usize, gm: R, imax: R }
struct VRes { port: usize, g0: R, g: R }
struct Pot { r1: usize, r2: usize, ohms: R, taper: R, at: R, to: R }
/// A `VarR`: its `vres` index and control slot, swept on a log scale from `hi` (a switch: `hi` below 0.5, else `lo`).
struct VarR { r: usize, slot: usize, ln_hi: R, ln_span: R, sw: bool, hi: R, lo: R }
struct Ldr { r: usize, led: Option<usize>, la: usize, lk: usize, lamp: R, dark: R, lit: R, up: R, down: R, light: R }

/// The parts with ports, for `currents` (split from `Circuit` so the solver's buffers can be borrowed beside them).
#[derive(Default)]
/// MOSFETs ride on `jfets` (the same square law, vp = −vth); `gates` are their gate ports, which carry nothing.
struct Ports { diodes: Vec<Diode>, triodes: Vec<Triode>, bjts: Vec<Bjt>, jfets: Vec<Jfet>, gates: Vec<usize>, otas: Vec<Ota>, slews: Vec<Slew>, vres: Vec<VRes> }

pub struct Circuit {
    size: usize,
    m: usize,
    pub misses: u64,
    pub iterations: u64,
    /// Newton iterations allowed per sample (50 by default). Under that, a hard sample stops early and the
    /// next one starts from where it left off: the cost of a sample has a ceiling, for a chip with a fixed budget.
    pub max_iterations: u64,
    pub noise: R,
    seed: u32,
    base_dc: Vec<R>,
    x: Vec<R>,
    out: usize,
    in_row: usize,
    supplies: Vec<(usize, R)>,
    caps: Vec<Cap>,
    hiss: Vec<Hiss>,
    pa: Vec<usize>,
    pb: Vec<usize>,
    poff: Vec<R>,
    ports: Ports,
    junctions: Vec<Junction>,
    inds: Vec<Inductor>,
    pots: Vec<Pot>,
    pot_glide: R,
    ldrs: Vec<Ldr>,
    varrs: Vec<VarR>,
    i_now: Vec<R>,
    k: usize,
    ainv: Vec<R>,
    w: Vec<R>,
    h: Vec<R>,
    z: Vec<R>,
    v: Vec<R>,
    v_new: Vec<R>,
    ip: Vec<R>,
    j: Vec<R>,
    /// The ports' Jacobian `j` as (row, column) pairs it can be nonzero at, row first: `currents` writes only these.
    nz: Vec<(usize, usize)>,
    f: Vec<R>,
    jf: Vec<R>,
    p: Vec<R>,
}

impl Circuit {
    /// A netlist (see the module doc) compiled for one sample rate; None if it's malformed or singular.
    pub fn new(desc: &[f64], sample_rate: R) -> Option<Circuit> {
        if desc.len() < 4 { return None; }
        let node_count = desc[0] as usize;
        let parts = desc[3] as usize;
        if desc.len() != 4 + parts * PART || desc[1] < 0.0 || desc[2] < 0.0 { return None; }
        let part = |i: usize| &desc[4 + i * PART..4 + (i + 1) * PART];
        let mut branches = 1;
        for i in 0..parts {
            let k = part(i)[0] as u32;
            if k > 12 && k != 14 { return None; }
            if k == 2 || k == 4 { branches += 1; }
        }
        let n = node_count + branches;
        let m = n + 1;
        // Ground (−1) and anything out of range land on the unread index n.
        let g = |v: R| -> Option<usize> {
            if v < 0.0 { Some(n) } else if (v as usize) < node_count { Some(v as usize) } else { None }
        };
        let mut tr = vec![0.0; m * m];
        let mut dc = vec![0.0; m * m];
        fn both(tr: &mut [R], dc: &mut [R], m: usize, r: usize, c: usize, v: R) { tr[r * m + c] += v; dc[r * m + c] += v; }
        fn conductance(base: &mut [R], m: usize, a: usize, b: usize, v: R) {
            base[a * m + a] += v; base[b * m + b] += v; base[a * m + b] -= v; base[b * m + a] -= v;
        }
        for i in 0..node_count { both(&mut tr, &mut dc, m, i, i, GMIN); }
        let mut row = node_count;
        let t = 1.0 / sample_rate;
        let mut c = Circuit {
            size: n, m, misses: 0, iterations: 0, max_iterations: 50, noise: 0.0, seed: 0x9e3779b9,
            base_dc: Vec::new(), x: vec![0.0; m], out: desc[2] as usize, in_row: 0,
            supplies: Vec::new(), caps: Vec::new(), hiss: Vec::new(),
            pa: Vec::new(), pb: Vec::new(), poff: Vec::new(), ports: Ports::default(), junctions: Vec::new(),
            inds: Vec::new(), pots: Vec::new(), pot_glide: 1.0 - (-t / POT_GLIDE).exp(), ldrs: Vec::new(), varrs: Vec::new(), i_now: Vec::new(),
            k: 0, ainv: Vec::new(), w: Vec::new(), h: Vec::new(), z: vec![0.0; m],
            v: Vec::new(), v_new: Vec::new(), ip: Vec::new(), j: Vec::new(), nz: Vec::new(), f: Vec::new(), jf: Vec::new(), p: Vec::new(),
        };
        if c.out >= node_count || desc[1] as usize >= node_count { return None; }
        fn source(tr: &mut [R], dc: &mut [R], m: usize, row: &mut usize, a: usize, b: usize) -> usize {
            let j = *row; *row += 1;
            both(tr, dc, m, a, j, 1.0); both(tr, dc, m, b, j, -1.0); both(tr, dc, m, j, a, 1.0); both(tr, dc, m, j, b, -1.0);
            j
        }
        fn port(c: &mut Circuit, a: usize, b: usize, off: R) -> usize { c.pa.push(a); c.pb.push(b); c.poff.push(off); c.pa.len() - 1 }
        fn junction(c: &mut Circuit, port: usize, is: R, nvt: R) {
            c.junctions.push(Junction { port, nvt, vcrit: nvt * (nvt / (SQRT_2 * is)).ln() });
        }
        fn diode(c: &mut Circuit, a: usize, k: usize, off: R, is: R, nf: R) -> usize {
            let nvt = nf * VT;
            let at = port(c, a, k, off);
            c.ports.diodes.push(Diode { port: at, is, nvt });
            junction(c, at, is, nvt);
            at
        }
        fn moving(c: &mut Circuit, tr: &mut [R], dc: &mut [R], m: usize, a: usize, b: usize, g0: R) -> usize {
            conductance(tr, m, a, b, g0); conductance(dc, m, a, b, g0);
            let at = port(c, a, b, 0.0);
            c.ports.vres.push(VRes { port: at, g0, g: g0 });
            c.ports.vres.len() - 1
        }
        c.in_row = source(&mut tr, &mut dc, m, &mut row, desc[1] as usize, n);
        for i in 0..parts {
            let p: [R; PART] = core::array::from_fn(|k| part(i)[k] as R);
            let kind = p[0] as u32;
            let (a, b) = (g(p[1])?, g(p[2])?);
            let flag = p[FLAG] != 0.0;
            match kind {
                0 => {
                    conductance(&mut tr, m, a, b, 1.0 / p[5]); conductance(&mut dc, m, a, b, 1.0 / p[5]);
                    if flag { c.hiss.push(Hiss { a, b, sigma: (((4.0 * 1.380649e-23 * 300.0) / p[5]) * (sample_rate / 2.0)).sqrt() }); }
                }
                1 => {
                    let gc = (2.0 * p[5]) / t;
                    conductance(&mut tr, m, a, b, gc);
                    c.caps.push(Cap { a, b, g: gc, v: 0.0, i: 0.0, ieq: 0.0 });
                }
                2 => { let r = source(&mut tr, &mut dc, m, &mut row, a, b); c.supplies.push((r, p[5])); }
                3 => {
                    // v2 = bv: a Zener, its breakdown a second junction turned round and offset by bv less its knee;
                    // with the flag, two back to back as one pair of offset junctions (n + 1, the Is blended), like mna.ts.
                    let bv = p[7];
                    if bv == 0.0 { diode(&mut c, a, b, 0.0, p[5], p[6]); } else {
                        let off = bv - VT * ((5e-3 as R) / ZENER_IS).ln();
                        if !flag {
                            diode(&mut c, a, b, 0.0, p[5], p[6]); diode(&mut c, b, a, off, ZENER_IS, 1.0);
                        } else {
                            let n2 = p[6] + 1.0;
                            let is2 = ((p[6] * p[5].ln() + ZENER_IS.ln()) / n2).exp();
                            diode(&mut c, a, b, off, is2, n2); diode(&mut c, b, a, off, is2, n2);
                        }
                    }
                }
                4 => {
                    let (plus, minus, out, hid) = (a, b, g(p[3])?, g(p[4])?);
                    // v1, v2: the chip's open-loop gain and gain-bandwidth (mna.ts `OPAMPS`); 0 is a TL072's.
                    let a0 = if p[6] > 0.0 { p[6] } else { OPAMP_A0 };
                    let gbw = if p[7] > 0.0 { p[7] } else { OPAMP_GBW };
                    let gm = a0 / OPAMP_R0;
                    let c0 = a0 / (2.0 * PI * gbw * OPAMP_R0);
                    both(&mut tr, &mut dc, m, hid, plus, -gm); both(&mut tr, &mut dc, m, hid, minus, gm);
                    // v3: slew rate (V/µs); 0 is a TL072's, too fast to model. Under SLEW_AUDIBLE the input stage is
                    // Imax·tanh(gm·vd/Imax), Imax = SR·C0: the stamp above is its linear part, a port adds the rest.
                    if p[8] > 0.0 && p[8] < SLEW_AUDIBLE {
                        let vd = port(&mut c, plus, minus, 0.0);
                        let out = port(&mut c, n, hid, 0.0);
                        c.ports.slews.push(Slew { vd, out, gm, imax: p[8] * 1e6 * c0 });
                    }
                    conductance(&mut tr, m, hid, n, 1.0 / OPAMP_R0 + (2.0 * c0) / t); conductance(&mut dc, m, hid, n, 1.0 / OPAMP_R0);
                    c.caps.push(Cap { a: hid, b: n, g: (2.0 * c0) / t, v: 0.0, i: 0.0, ieq: 0.0 });
                    let vr = p[5] - 0.5;
                    diode(&mut c, hid, n, vr, 2.52e-9, 1.752); diode(&mut c, n, hid, vr, 2.52e-9, 1.752);
                    let j = row; row += 1;
                    both(&mut tr, &mut dc, m, out, j, 1.0); both(&mut tr, &mut dc, m, j, out, 1.0); both(&mut tr, &mut dc, m, j, hid, -1.0);
                }
                5 => {
                    let k = g(p[3])?;
                    let pk = port(&mut c, a, k, 0.0);
                    let gk = port(&mut c, b, k, 0.0);
                    c.ports.triodes.push(Triode { pk, gk });
                }
                6 => {
                    let (gl, rw) = (t / (2.0 * p[5]), p[6].max(1e-3));
                    let gi = gl / (1.0 + rw * gl);
                    conductance(&mut tr, m, a, b, gi); conductance(&mut dc, m, a, b, 1.0 / rw);
                    c.inds.push(Inductor { a, b, gl, rw, g: gi, v: 0.0, i: 0.0, ieq: 0.0 });
                }
                7 => {
                    let (col, base, em) = (a, b, g(p[3])?);
                    let be = if flag { port(&mut c, em, base, 0.0) } else { port(&mut c, base, em, 0.0) };
                    let bc = if flag { port(&mut c, col, base, 0.0) } else { port(&mut c, base, col, 0.0) };
                    junction(&mut c, be, p[5], VT); junction(&mut c, bc, p[5], VT);
                    c.ports.bjts.push(Bjt { be, bc, is: p[5], bf: p[6], br: p[7], leak: p[8] });
                }
                8 => {
                    let (dr, gate, src) = (a, b, g(p[3])?);
                    let gs = if flag { diode(&mut c, src, gate, 0.0, JUNCTION_IS, 1.0) } else { diode(&mut c, gate, src, 0.0, JUNCTION_IS, 1.0) };
                    let ds = if flag { port(&mut c, src, dr, 0.0) } else { port(&mut c, dr, src, 0.0) };
                    c.ports.jfets.push(Jfet { ds, gs, beta: p[5] / (p[6] * p[6]), vp: p[6], lambda: p[7] });
                }
                9 => {
                    let (ohms, at, tp) = (p[5], p[6], p[7]);
                    let w = taper(tp, at);
                    let r1 = moving(&mut c, &mut tr, &mut dc, m, a, b, 1.0 / (ohms * w).max(1.0));
                    let r2 = moving(&mut c, &mut tr, &mut dc, m, b, g(p[3])?, 1.0 / (ohms * (1.0 - w)).max(1.0));
                    c.pots.push(Pot { r1, r2, ohms, taper: tp, at, to: at });
                }
                10 => {
                    let (la, lk) = (g(p[3])?, g(p[4])?);
                    let (dark, lit, rise, fall, lamp) = (p[5], p[6], p[7], p[8], p[9]);
                    let led = if lamp > 0.0 {
                        conductance(&mut tr, m, la, lk, 1.0 / lamp); conductance(&mut dc, m, la, lk, 1.0 / lamp);
                        None
                    } else { Some(diode(&mut c, la, lk, 0.0, LED_IS, LED_N)) };
                    let r = moving(&mut c, &mut tr, &mut dc, m, a, b, 1.0 / (dark * lit).sqrt());
                    c.ldrs.push(Ldr { r, led, la, lk, lamp, dark, lit, up: 1.0 - (-t / rise).exp(), down: 1.0 - (-t / fall).exp(), light: 0.0 });
                }
                12 => {
                    let (hi, lo) = (p[5], p[6]);
                    let r = moving(&mut c, &mut tr, &mut dc, m, a, b, 1.0 / hi);
                    c.varrs.push(VarR { r, slot: p[7] as usize, ln_hi: hi.ln(), ln_span: (lo / hi).ln(), sw: flag, hi, lo });
                }
                14 => {
                    let (dr, gate, src) = (a, b, g(p[3])?);
                    let gs = if flag { port(&mut c, src, gate, 0.0) } else { port(&mut c, gate, src, 0.0) };
                    let ds = if flag { port(&mut c, src, dr, 0.0) } else { port(&mut c, dr, src, 0.0) };
                    c.ports.gates.push(gs);
                    c.ports.jfets.push(Jfet { ds, gs, beta: p[5], vp: -p[6], lambda: p[7] });
                }
                _ => {
                    let (out, abc) = (g(p[3])?, g(p[4])?);
                    let vd = port(&mut c, a, b, 0.0);
                    let abc = diode(&mut c, abc, n, 0.0, JUNCTION_IS, 1.0);
                    let out = port(&mut c, n, out, 0.0);
                    c.ports.otas.push(Ota { vd, abc, out });
                }
            }
        }
        if row != n { return None; }
        let kk = c.pa.len();
        c.k = kk;
        // Invert the transient matrix once, column by column, in f64 (an op-amp's open-loop gain can make it
        // badly conditioned for f32); its products with the ports too. Then rounded to `R` for every sample.
        let tr: Vec<f64> = tr.iter().map(|&v| v as f64).collect();
        let mut ainv = vec![0.0f64; m * m];
        let mut a = vec![0.0f64; m * m];
        let mut col = vec![0.0f64; m];
        for j in 0..n {
            a.copy_from_slice(&tr);
            col.fill(0.0); col[j] = 1.0;
            if !solve_wide(&mut a, &mut col, n, m) { return None; }
            ainv[j * m..j * m + n].copy_from_slice(&col[..n]);
        }
        let mut w = vec![0.0f64; m * kk];
        let mut h = vec![0.0f64; kk * kk];
        for k in 0..kk { for r in 0..n { w[k * m + r] = ainv[c.pa[k] * m + r] - ainv[c.pb[k] * m + r]; } }
        for j in 0..kk { for k in 0..kk { h[j * kk + k] = w[k * m + c.pa[j]] - w[k * m + c.pb[j]]; } }
        let narrow = |v: Vec<f64>| -> Vec<R> { v.into_iter().map(|x| x as R).collect() };
        c.ainv = narrow(ainv); c.w = narrow(w); c.h = narrow(h); c.base_dc = dc;
        c.v = vec![0.0; kk]; c.v_new = vec![0.0; kk]; c.ip = vec![0.0; kk]; c.p = vec![0.0; kk];
        c.j = vec![0.0; kk * kk]; c.f = vec![0.0; kk]; c.jf = vec![0.0; kk * kk]; c.i_now = vec![0.0; kk];
        // Where the Jacobian can be nonzero is set by the parts, not the voltages: mark what `currents` writes.
        let mut probe = vec![R::NAN; kk * kk];
        Self::currents(&c.ports, &c.poff, kk, &c.v, &mut c.ip, &mut probe);
        c.nz = (0..kk * kk).filter(|&e| !probe[e].is_nan()).map(|e| (e / kk, e % kk)).collect();
        c.ip.fill(0.0);
        Some(c)
    }

    fn gauss(&mut self) -> R {
        let mut s = self.seed;
        s ^= s << 13; s ^= s >> 17; s ^= s << 5;
        let u1 = (s as R + 1.0) / 4294967297.0;
        s ^= s << 13; s ^= s >> 17; s ^= s << 5;
        let u2 = s as R / 4294967296.0;
        self.seed = s;
        (-2.0 * u1.ln()).sqrt() * (2.0 * PI * u2).cos()
    }

    fn currents(ps: &Ports, poff: &[R], kk: usize, v: &[R], i: &mut [R], jm: &mut [R]) {
        for d in &ps.diodes {
            let vd = v[d.port] - poff[d.port];
            let e = (vd / d.nvt).min(80.0).exp();
            i[d.port] = d.is * (e - 1.0);
            jm[d.port * kk + d.port] = (d.is * e) / d.nvt + GMIN;
        }
        let tb = tables();
        for t in &ps.triodes {
            let (vpk, vgk) = (v[t.pk], v[t.gk]);
            let s = (KVB + vpk * vpk).sqrt();
            let u = KP * (1.0 / MU + vgk / s);
            let (l, sg) = softplus(tb, u);
            let e1 = (vpk / KP) * l;
            let (mut ip, mut gm, mut gp) = (0.0, 0.0, 0.0);
            if e1 > 0.0 {
                ip = tb.plate.at(e1) / KG1;
                let dip = (EX as R * ip) / e1;
                gm = dip * ((vpk * sg) / s);
                gp = dip * (l / KP - (vpk * vpk * vgk * sg) / (s * s * s));
            }
            i[t.pk] = ip;
            jm[t.pk * kk + t.pk] = gp + GMIN;
            jm[t.pk * kk + t.gk] = gm;
            if vgk < -1.0 {
                i[t.gk] = IG0;
                jm[t.gk * kk + t.gk] = GMIN;
            } else {
                let (spc, sgc) = softplus(tb, CG * vgk);
                let sp = spc / CG;
                let pw = tb.grid.at(sp);
                i[t.gk] = GG * pw * sp + IG0;
                jm[t.gk * kk + t.gk] = GG * XI as R * pw * sgc + GMIN;
            }
        }
        for q in &ps.bjts {
            let (vbe, vbc) = (v[q.be], v[q.bc]);
            let ef = (vbe / VT).min(80.0).exp();
            let er = (vbc / VT).min(80.0).exp();
            let (gf, gr, th) = ((q.is * ef) / VT, (q.is * er) / VT, (vbc / VT).tanh());
            i[q.be] = q.is * (ef - er) + (q.is / q.bf) * (ef - 1.0);
            jm[q.be * kk + q.be] = gf * (1.0 + 1.0 / q.bf) + GMIN;
            jm[q.be * kk + q.bc] = -gr;
            i[q.bc] = (q.is / q.br) * (er - 1.0) - q.is * (ef - er) + q.leak * th;
            jm[q.bc * kk + q.be] = -gf;
            jm[q.bc * kk + q.bc] = gr * (1.0 + 1.0 / q.br) + (q.leak * (1.0 - th * th)) / VT + GMIN;
        }
        for f in &ps.jfets {
            let (vds, vgs) = (v[f.ds], v[f.gs]);
            let rev = vds < 0.0;
            let og = (if rev { vgs - vds } else { vgs }) + f.vp;
            let od = if rev { -vds } else { vds };
            let (mut id, mut dg, mut dd) = (0.0, 0.0, 0.0);
            if og > 0.0 {
                let l = 1.0 + f.lambda * od;
                if od < og {
                    let q = 2.0 * og * od - od * od;
                    id = f.beta * q * l; dg = 2.0 * f.beta * od * l; dd = 2.0 * f.beta * (og - od) * l + f.beta * q * f.lambda;
                } else {
                    id = f.beta * og * og * l; dg = 2.0 * f.beta * og * l; dd = f.beta * og * og * f.lambda;
                }
            }
            i[f.ds] = if rev { -id } else { id };
            jm[f.ds * kk + f.ds] = (if rev { dg + dd } else { dd }) + GMIN;
            jm[f.ds * kk + f.gs] = if rev { -dg } else { dg };
        }
        for &g in &ps.gates { i[g] = 0.0; }
        for o in &ps.otas {
            let ib = i[o.abc];
            let iabc = if ib > 0.0 { ib } else { 0.0 };
            let th = (v[o.vd] / (2.0 * VT)).tanh();
            i[o.vd] = 0.0;
            i[o.out] = iabc * th;
            jm[o.out * kk + o.vd] = (iabc * (1.0 - th * th)) / (2.0 * VT);
            jm[o.out * kk + o.abc] = if ib > 0.0 { jm[o.abc * kk + o.abc] * th } else { 0.0 };
        }
        for o in &ps.slews {
            let th = ((o.gm * v[o.vd]) / o.imax).tanh();
            i[o.vd] = 0.0;
            i[o.out] = o.imax * th - o.gm * v[o.vd];
            jm[o.out * kk + o.vd] = -o.gm * th * th;
        }
        for r in &ps.vres {
            let dg = r.g - r.g0;
            i[r.port] = dg * v[r.port];
            jm[r.port * kk + r.port] = dg;
        }
    }

    fn limit(junctions: &[Junction], poff: &[R], v: &mut [R], old: &[R]) {
        for d in junctions {
            let off = poff[d.port];
            v[d.port] = pnjlim(v[d.port] - off, old[d.port] - off, d.nvt, d.vcrit) + off;
        }
    }

    /// Turns pot `i` (in netlist order) to `at`, 0 to 1 (mna.ts `setPot`): it glides there over about 10 ms.
    /// How big the solve is: the unknowns (nodes and branch currents), and the nonlinear ports Newton iterates over.
    pub fn shape(&self) -> (usize, usize) { (self.size, self.k) }
    /// The voltage on node `i` (`encodeNetlist`'s numbering) after the last step; 0 past the end.
    pub fn volts(&self, i: usize) -> R { if i < self.size { self.x[i] } else { 0.0 } }

    /// Control `slot` (0 to 1) for the `VarR`s on it (mna.ts `setCtl`).
    pub fn set_ctl(&mut self, slot: usize, value: R) {
        for r in &self.varrs {
            if r.slot != slot { continue; }
            self.ports.vres[r.r].g = if r.sw { 1.0 / (if value < 0.5 { r.hi } else { r.lo }) } else { (-(r.ln_hi + value * r.ln_span)).exp() };
        }
    }
    /// How many controls its `VarR`s listen to.
    pub fn controls(&self) -> usize { self.varrs.iter().map(|r| r.slot + 1).max().unwrap_or(0) }

    pub fn set_pot(&mut self, i: usize, at: R) {
        if let Some(p) = self.pots.get_mut(i) { p.to = at.clamp(0.0, 1.0); }
    }

    fn turn_pots(&mut self, share: R) {
        for p in &mut self.pots {
            if p.at == p.to { continue; }
            p.at += (p.to - p.at) * share;
            if (p.to - p.at).abs() < 1e-6 { p.at = p.to; }
            let t = taper(p.taper, p.at);
            self.ports.vres[p.r1].g = 1.0 / (p.ohms * t).max(1.0);
            self.ports.vres[p.r2].g = 1.0 / (p.ohms * (1.0 - t)).max(1.0);
        }
    }

    /// Each LDR's light `share` of the way to what its source gives now (None: at its own pace up or down).
    fn light(&mut self, share: Option<R>) {
        for d in &mut self.ldrs {
            let target = match d.led {
                Some(k) => self.i_now[k].max(0.0) / LED_FULL,
                None => { let a = (self.x[d.la] - self.x[d.lk]) / d.lamp / LAMP_FULL; a * a }
            };
            d.light += (target - d.light) * share.unwrap_or(if target > d.light { d.up } else { d.down });
            self.ports.vres[d.r].g = 1.0 / d.dark + d.light.powf(LDR_GAMMA) / d.lit;
        }
    }

    /// The resting state with `vin` on the input (mna.ts `settle`); the output's volts. None if singular.
    pub fn settle(&mut self, vin: R) -> Option<R> {
        let (m, n, kk) = (self.m, self.size, self.k);
        let mut a = vec![0.0; m * m];
        let mut b = vec![0.0; m];
        let mut old = vec![0.0; kk];
        self.x.fill(0.0); self.v.fill(0.0);
        self.turn_pots(1.0);
        for d in &mut self.ldrs { d.light = 0.0; self.ports.vres[d.r].g = 1.0 / d.dark; }
        let passes = if self.ldrs.is_empty() { 10 } else { 11 };
        for s in 1..=passes {
            for it in 0..200 {
                a.copy_from_slice(&self.base_dc); b.fill(0.0);
                b[self.in_row] = vin;
                for &(row, volts) in &self.supplies { b[row] = (volts * s.min(10) as R) / 10.0; }
                old.copy_from_slice(&self.v);
                for k in 0..kk { self.v[k] = self.x[self.pa[k]] - self.x[self.pb[k]]; }
                if it > 0 { Self::limit(&self.junctions, &self.poff, &mut self.v, &old); }
                self.j.fill(0.0);
                Self::currents(&self.ports, &self.poff, kk, &self.v, &mut self.ip, &mut self.j);
                let (pa, pb) = (&self.pa, &self.pb);
                for j in 0..kk {
                    let mut rest = self.ip[j];
                    for k in 0..kk {
                        let jk = self.j[j * kk + k];
                        if jk == 0.0 { continue; }
                        rest -= jk * self.v[k];
                        a[pa[j] * m + pa[k]] += jk; a[pa[j] * m + pb[k]] -= jk; a[pb[j] * m + pa[k]] -= jk; a[pb[j] * m + pb[k]] += jk;
                    }
                    b[pa[j]] -= rest; b[pb[j]] += rest;
                }
                if !solve(&mut a, &mut b, n, m) { return None; }
                let mut done = true;
                for i in 0..n {
                    if (b[i] - self.x[i]).abs() > SETTLE_TOL + SETTLE_TOL * b[i].abs() { done = false; }
                    self.x[i] = b[i];
                }
                self.x[n] = 0.0;
                if done { break; }
            }
            if !self.ldrs.is_empty() {
                for k in 0..kk { self.v[k] = self.x[self.pa[k]] - self.x[self.pb[k]]; }
                self.j.fill(0.0);
                Self::currents(&self.ports, &self.poff, kk, &self.v, &mut self.i_now, &mut self.j);
                self.light(Some(1.0));
            }
        }
        for k in 0..kk { self.v[k] = self.x[self.pa[k]] - self.x[self.pb[k]]; }
        for c in &mut self.caps { c.v = self.x[c.a] - self.x[c.b]; c.i = 0.0; }
        for l in &mut self.inds { l.v = self.x[l.a] - self.x[l.b]; l.i = l.v / l.rw; }
        Some(self.x[self.out])
    }

    #[inline]
    fn add_col(z: &mut [R], ainv: &[R], m: usize, n: usize, j: usize, val: R) {
        let o = j * m;
        for r in 0..n { z[r] += ainv[o + r] * val; }
    }

    /// One sample: `vin` volts on the input, the output's volts back.
    pub fn step(&mut self, vin: R) -> R {
        let (m, n, kk) = (self.m, self.size, self.k);
        self.z.fill(0.0);
        if !self.pots.is_empty() { self.turn_pots(self.pot_glide); }
        Self::add_col(&mut self.z, &self.ainv, m, n, self.in_row, vin);
        for &(row, volts) in &self.supplies { Self::add_col(&mut self.z, &self.ainv, m, n, row, volts); }
        for c in &mut self.caps {
            c.ieq = c.g * c.v + c.i;
            if c.a < n { Self::add_col(&mut self.z, &self.ainv, m, n, c.a, c.ieq); }
            if c.b < n { Self::add_col(&mut self.z, &self.ainv, m, n, c.b, -c.ieq); }
        }
        for l in &mut self.inds {
            l.ieq = (l.i + l.gl * (l.v - l.rw * l.i)) / (1.0 + l.rw * l.gl);
            if l.a < n { Self::add_col(&mut self.z, &self.ainv, m, n, l.a, -l.ieq); }
            if l.b < n { Self::add_col(&mut self.z, &self.ainv, m, n, l.b, l.ieq); }
        }
        if self.noise > 0.0 {
            for h in 0..self.hiss.len() {
                let i = self.hiss[h].sigma * self.noise * self.gauss();
                let (a, b) = (self.hiss[h].a, self.hiss[h].b);
                if a < n { Self::add_col(&mut self.z, &self.ainv, m, n, a, i); }
                if b < n { Self::add_col(&mut self.z, &self.ainv, m, n, b, -i); }
            }
        }
        self.x.copy_from_slice(&self.z);
        if kk > 0 {
            for k in 0..kk { self.p[k] = self.z[self.pa[k]] - self.z[self.pb[k]]; }
            let mut it = 0u64;
            let (mut converged, mut singular) = (false, false);
            while it < self.max_iterations.max(1) && !converged {
                Self::currents(&self.ports, &self.poff, kk, &self.v, &mut self.ip, &mut self.j);
                // F = v - p + H i(v), and its Jacobian I + H J, from J's nonzeros only (most of J is zero).
                // Each entry adds its terms in the same order the dense product did, so the sums come out the same.
                self.jf.fill(0.0);
                for j in 0..kk {
                    let mut f = self.v[j] - self.p[j];
                    for k in 0..kk { f += self.h[j * kk + k] * self.ip[k]; }
                    self.f[j] = -f;
                    self.jf[j * kk + j] = 1.0;
                }
                for &(l, k) in &self.nz {
                    let jl = self.j[l * kk + k];
                    for j in 0..kk { self.jf[j * kk + k] += self.h[j * kk + l] * jl; }
                }
                if !solve(&mut self.jf, &mut self.f, kk, kk) { singular = true; break; }
                converged = true;
                for k in 0..kk {
                    self.v_new[k] = self.v[k] + self.f[k];
                    if self.f[k].abs() > NEWTON_TOL + NEWTON_TOL * self.v[k].abs() { converged = false; }
                }
                Self::limit(&self.junctions, &self.poff, &mut self.v_new, &self.v);
                self.v.copy_from_slice(&self.v_new);
                it += 1;
            }
            self.iterations += it;
            // A sample stopped by a cap under 50 keeps its last Newton step's linear prediction (the currents
            // of the linearised circuit, which can't run away), and the next sample carries on from its `v`.
            // Only a real miss takes the currents at `v` as they are, as mna.ts does.
            let capped = !converged && !singular && it < 50;
            if !converged { self.misses += 1; }
            if !converged && !capped {
                Self::currents(&self.ports, &self.poff, kk, &self.v, &mut self.ip, &mut self.j);
                self.f.fill(0.0);
            }
            self.i_now.copy_from_slice(&self.ip);
            for &(k, l) in &self.nz { self.i_now[k] += self.j[k * kk + l] * self.f[l]; }
            for k in 0..kk {
                let ik = self.i_now[k];
                let o = k * m;
                for r in 0..n { self.x[r] -= self.w[o + r] * ik; }
            }
        } else {
            self.iterations += 1;
        }
        for c in &mut self.caps { c.v = self.x[c.a] - self.x[c.b]; c.i = c.g * c.v - c.ieq; }
        for l in &mut self.inds { l.v = self.x[l.a] - self.x[l.b]; l.i = l.g * l.v + l.ieq; }
        if !self.ldrs.is_empty() { self.light(None); }
        self.x[self.out]
    }
}

/// RBJ cookbook low-pass biquad, transposed direct form II (filters.ts `Biquad`; the oversampler only needs the low-pass).
#[derive(Clone, Copy)]
struct Biquad { b0: R, b1: R, b2: R, a1: R, a2: R, z1: R, z2: R }

impl Biquad {
    fn lp(hz: R, q: R, sr: R) -> Biquad {
        let w = (2.0 * PI * hz) / sr;
        let cw = w.cos();
        let al = w.sin() / (2.0 * q);
        let a0 = 1.0 + al;
        let k = (1.0 - cw) / 2.0;
        Biquad { b0: k / a0, b1: (2.0 * k) / a0, b2: k / a0, a1: (-2.0 * cw) / a0, a2: (1.0 - al) / a0, z1: 0.0, z2: 0.0 }
    }
    #[inline]
    fn run(&mut self, x: R) -> R {
        let y = self.b0 * x + self.z1;
        self.z1 = self.b1 * x - self.a1 * y + self.z2;
        self.z2 = self.b2 * x - self.a2 * y;
        y
    }
}

#[inline]
fn chain(fs: &mut [Biquad], mut x: R) -> R { for f in fs { x = f.run(x); } x }

fn butter8(hz: R, sr: R) -> Vec<Biquad> {
    [0.5098, 0.6013, 0.9, 2.5629].iter().map(|&q| Biquad::lp(hz, q, sr)).collect()
}

// The push-pull power stage (power.ts `PushPull`, constant for constant).
const B_PLUS: R = 450.0;
const KNEE: R = 50.0;
const BIAS: R = -36.0;
const CUTOFF: R = -45.0;
const WIDTH: R = 3.0;
const K_PLATE: R = 6.6e-3;
const ZAA: R = 4300.0;
const TAP: R = 8.0;
const FLYBACK_AMPS: R = 0.1;
const GRID: R = 0.9;
const TREM_VOLTS: R = 8.0;

#[inline]
fn softplus_exact(x: R) -> R { if x > 30.0 { x } else { x.exp().ln_1p() } }
#[inline]
fn plate(g: R) -> R {
    let gg = g - softplus_exact(g);
    K_PLATE * softplus_exact((gg - CUTOFF) / WIDTH).powf(1.5)
}

/// Output tubes in push-pull, the supply that sags under them, the output transformer and the speaker on it.
pub struct PushPull {
    pairs: R, sag: R, load: R, draw: R, idle: R,
    attack: R, release: R, hp_x: R, hp_y: R, lp: R, hp_a: R, lp_a: R,
    /// The bias tremolo: its rate (Hz), depth (0 to 1), and the LFO's phase (radians).
    trem_hz: R, trem_depth: R, phase: R, sample_rate: R,
    pub supply: R,
    /// 0 fine, 1 played through an open speaker jack.
    pub fault: u32,
}

impl PushPull {
    pub fn new(pairs: R, sag: R, load: R, sample_rate: R) -> PushPull {
        let idle = plate(BIAS);
        PushPull {
            pairs, sag, load, draw: 2.0 * idle * pairs, idle,
            attack: 1.0 - (-1.0 / (0.015 * sample_rate)).exp(), release: 1.0 - (-1.0 / (0.12 * sample_rate)).exp(),
            hp_x: 0.0, hp_y: 0.0, lp: 0.0,
            hp_a: (-2.0 * PI * 35.0 / sample_rate).exp(), lp_a: (-2.0 * PI * 9000.0 / sample_rate).exp(),
            trem_hz: 0.0, trem_depth: 0.0, phase: 0.0, sample_rate,
            supply: B_PLUS, fault: 0,
        }
    }
    pub fn set_load(&mut self, ohms: R) { self.load = ohms; }
    /// The bias tremolo's rate and depth; depth 0 holds the bias still. The LFO keeps its phase.
    pub fn set_trem(&mut self, hz: R, depth: R) { self.trem_hz = hz.max(0.0); self.trem_depth = depth.clamp(0.0, 1.0); }

    #[inline]
    pub fn step(&mut self, x: R, drive: R) -> R {
        if self.fault != 0 { return 0.0; }
        let d = x * drive * GRID;
        let mut bias = BIAS;
        if self.trem_depth > 0.0 {
            bias -= self.trem_depth * TREM_VOLTS * (0.5 - 0.5 * self.phase.cos());
            self.phase += (2.0 * PI * self.trem_hz) / self.sample_rate;
            if self.phase > 2.0 * PI { self.phase -= 2.0 * PI; }
        }
        let (a, b) = (plate(bias + d), plate(bias - d));
        let n = self.pairs;
        let now = (a + b) * n;
        self.draw += (now - self.draw) * (if now > self.draw { self.attack } else { self.release });
        let supply = B_PLUS - self.sag * (self.draw - 2.0 * self.idle * n);
        self.supply = supply;
        let swing = (a - b) * n;
        if self.load <= 0.0 {
            if swing.abs() > FLYBACK_AMPS { self.fault = 1; }
            return 0.0;
        }
        let raw = (swing * (ZAA / n) * (self.load / TAP)) / 2.0;
        let ceiling = 2.0 * (supply - KNEE).max(1.0);
        let vp = ceiling * (raw / ceiling).tanh();
        let hp = self.hp_a * (self.hp_y + vp - self.hp_x);
        self.hp_x = vp; self.hp_y = hp;
        self.lp = hp + self.lp_a * (self.lp - hp);
        self.lp / (ZAA / n / TAP).sqrt()
    }
}

/// Direct convolution with the history kept twice over (cab.ts `Convolver`).
pub struct Convolver { ir: Vec<R>, buf: Vec<R>, at: usize }

impl Convolver {
    pub fn new(ir: &[R]) -> Convolver { Convolver { ir: ir.to_vec(), buf: vec![0.0; 2 * ir.len()], at: 0 } }
    pub fn set(&mut self, ir: &[R]) {
        if ir.len() != self.ir.len() { self.buf = vec![0.0; 2 * ir.len()]; self.at = 0; }
        self.ir = ir.to_vec();
    }
    #[inline]
    pub fn run(&mut self, x: R) -> R {
        let n = self.ir.len();
        if n == 0 { return x; }
        self.at = (if self.at == 0 { n } else { self.at }) - 1;
        let at = self.at;
        self.buf[at] = x; self.buf[at + n] = x;
        let mut y = 0.0;
        for (k, h) in self.ir.iter().zip(&self.buf[at..at + n]) { y += k * h; }
        y
    }
}

/// What moves one control of a link, once an output sample (rig.ts `ModRun`): an LFO (`hz`) or the link's own
/// swing times `sens`, mapped onto `from`..`to`, raised to `pow`, then through each lag (rise, fall).
struct ModRun { slot: usize, hz: R, sens: R, from: R, to: R, pow: R, coef: Vec<(R, R)>, ys: Vec<R>, phase: R }

impl ModRun {
    /// A link's mods from rig.ts `encodeMods` (empty for none); None if one is malformed or listens to no control.
    fn parse(d: &[f64], sample_rate: R, controls: usize) -> Option<Vec<ModRun>> {
        let Some(&count) = d.first() else { return Some(Vec::new()) };
        let (mut at, mut out) = (1, Vec::new());
        for _ in 0..count as usize {
            let h = d.get(at..at + 7)?;
            let lags = h[6] as usize;
            let l = d.get(at + 7..at + 7 + 2 * lags)?;
            let slot = h[0] as usize;
            if slot >= controls { return None; }
            let a = |sec: R| if sec > 0.0 { 1.0 - (-1.0 / (sec * sample_rate)).exp() } else { 1.0 };
            let coef: Vec<(R, R)> = l.chunks(2).map(|c| (a(c[0] as R), a(c[1] as R))).collect();
            let mut m = ModRun { slot, hz: h[1] as R, sens: h[2] as R, from: h[3] as R, to: h[4] as R, pow: h[5] as R, ys: Vec::new(), coef, phase: 0.0 };
            m.ys = vec![m.shape(0.0); m.coef.len()];
            out.push(m);
            at += 7 + 2 * lags;
        }
        if at == d.len() { Some(out) } else { None }
    }
    fn shape(&self, raw: R) -> R {
        let v = self.from + (self.to - self.from) * raw.max(0.0).min(1.0);
        if self.pow == 1.0 { v } else { v.powf(self.pow) }
    }
    /// The value at rest, before a sample has run.
    fn rest(&self) -> R { match self.ys.last() { Some(&y) => y, None => self.shape(0.0) } }
    /// One output sample: `swing` is the link's biggest swing over the last one.
    fn step(&mut self, swing: R, sample_rate: R) -> R {
        let raw = if self.hz != 0.0 {
            let r = 0.5 - 0.5 * self.phase.cos();
            self.phase += (2.0 * PI * self.hz) / sample_rate;
            if self.phase > 2.0 * PI { self.phase -= 2.0 * PI; }
            r
        } else { swing * self.sens };
        let mut y = self.shape(raw);
        for (k, &(up, down)) in self.coef.iter().enumerate() {
            let prev = self.ys[k];
            y = prev + (if y > prev { up } else { down }) * (y - prev);
            self.ys[k] = y;
        }
        y
    }
}

/// Circuits in a row, oversampled, then the power stage and the cabinet (rig.ts `Rig`).
/// The power stage starts as power.ts `DEFAULT_POWER` until `set_output`; no cab until `set_cab`.
pub struct Rig {
    circuits: Vec<Circuit>,
    /// Each link's mods, and its biggest swing over the last output sample (what an envelope mod reads).
    mods: Vec<Vec<ModRun>>,
    swing: Vec<R>,
    gains: Vec<R>,
    rest: Vec<R>,
    peaks: Vec<R>,
    up: Vec<Biquad>,
    down: Vec<Biquad>,
    amp: PushPull,
    cab: Option<Convolver>,
    input_volts: R,
    power: R,
    noise: R,
    steps: u64,
    sample_rate: R,
    oversample: usize,
    /// The scope (rig.ts `setScope`): link and node, read once per output sample into a ring of `SCOPE_SAMPLES`.
    scope: Option<(usize, usize)>,
    scope_buf: Vec<f32>,
    scope_n: usize,
}

/// Samples the scope keeps between reads (rig.ts `SCOPE_SAMPLES`).
pub const SCOPE_SAMPLES: usize = 4096;

impl Rig {
    pub fn new(sample_rate: R, oversample: usize, input_volts: R, power: R, noise: R) -> Rig {
        let hi = sample_rate * oversample as R;
        Rig {
            circuits: Vec::new(), mods: Vec::new(), swing: Vec::new(), gains: Vec::new(), rest: Vec::new(), peaks: Vec::new(),
            up: butter8(0.45 * sample_rate, hi), down: butter8(0.45 * sample_rate, hi),
            amp: PushPull::new(1.0, 120.0, 8.0, hi), cab: None,
            input_volts, power, noise, steps: 0, sample_rate, oversample,
            scope: None, scope_buf: Vec::new(), scope_n: 0,
        }
    }

    /// A link's circuit and mods (each control at rest, LFOs where `old`'s were), settled: rig.ts `setLink`'s order.
    fn build(&self, desc: &[f64], mods: &[f64], i: usize, old: &[ModRun]) -> Option<(Circuit, Vec<ModRun>, R)> {
        let mut c = Circuit::new(desc, self.sample_rate * self.oversample as R)?;
        c.noise = self.noise;
        let mut ms = ModRun::parse(mods, self.sample_rate, c.controls())?;
        for (k, m) in ms.iter_mut().enumerate() {
            c.set_ctl(m.slot, m.rest());
            if let Some(o) = old.get(k) { m.phase = o.phase; }
        }
        let r = c.settle(if i > 0 { self.rest[i - 1] } else { 0.0 })?;
        Some((c, ms, r))
    }

    /// Appends a link (a circuit with a volume pot ahead of it, and `mods` from rig.ts `encodeMods` moving its
    /// controls), resting on the last link's output. Its index, or None.
    pub fn push(&mut self, desc: &[f64], mods: &[f64], gain: R) -> Option<usize> {
        let i = self.circuits.len();
        let (c, ms, r) = self.build(desc, mods, i, &[])?;
        self.circuits.push(c); self.mods.push(ms); self.swing.push(0.0); self.rest.push(r); self.gains.push(gain); self.peaks.push(0.0);
        Some(i)
    }

    /// Link `i` becomes a new circuit with new mods (their LFOs carry on), starting from its rest state. False if `i` or the netlist is bad.
    pub fn set_link(&mut self, i: usize, desc: &[f64], mods: &[f64]) -> bool {
        if i >= self.circuits.len() { return false; }
        match self.build(desc, mods, i, &self.mods[i]) {
            Some((c, ms, r)) => { self.rest[i] = r; self.circuits[i] = c; self.mods[i] = ms; true }
            None => false,
        }
    }

    pub fn set_gain(&mut self, i: usize, g: R) { if let Some(x) = self.gains.get_mut(i) { *x = g; } }
    /// Turns pot `pot` (in netlist order) of link `i` to `at`, 0 to 1.
    pub fn set_pot(&mut self, i: usize, pot: usize, at: R) { if let Some(c) = self.circuits.get_mut(i) { c.set_pot(pot, at); } }
    pub fn set_power(&mut self, p: R) { self.power = p; }
    pub fn set_noise(&mut self, n: R) { self.noise = n; for c in &mut self.circuits { c.noise = n; } }
    /// The power stage's parts, fresh (rig.ts builds it from `RigSpec.output` the same way).
    pub fn set_output(&mut self, pairs: R, sag: R, load: R) {
        self.amp = PushPull::new(pairs, sag, load, self.sample_rate * self.oversample as R);
    }
    pub fn set_load(&mut self, ohms: R) { self.amp.set_load(ohms); }
    pub fn set_trem(&mut self, hz: R, depth: R) { self.amp.set_trem(hz, depth); }
    /// The cabinet's impulse response at the rig's sample rate; empty for no cab.
    pub fn set_cab(&mut self, ir: &[R]) {
        match (&mut self.cab, ir.is_empty()) {
            (_, true) => self.cab = None,
            (Some(c), false) => c.set(ir),
            (None, false) => self.cab = Some(Convolver::new(ir)),
        }
    }
    /// A scope on link `link`'s node `node`, or none. False, and no scope, when there is no such link or node.
    pub fn set_scope(&mut self, at: Option<(usize, usize)>) -> bool {
        self.scope = at.filter(|&(l, n)| self.circuits.get(l).is_some_and(|c| n < c.size));
        self.scope_n = 0;
        if self.scope.is_some() && self.scope_buf.is_empty() { self.scope_buf = vec![0.0; SCOPE_SAMPLES]; }
        self.scope.is_some() == at.is_some()
    }
    /// The scope's samples since the last call into `out`, oldest first (the newest that fit): how many. Then cleared.
    pub fn take_scope(&mut self, out: &mut [f32]) -> usize {
        let n = self.scope_n.min(SCOPE_SAMPLES).min(out.len());
        for (k, o) in out.iter_mut().take(n).enumerate() { *o = self.scope_buf[(self.scope_n - n + k) % SCOPE_SAMPLES]; }
        self.scope_n = 0;
        n
    }
    pub fn fault(&self) -> u32 { self.amp.fault }
    pub fn supply(&self) -> R { self.amp.supply }

    /// Mono, in place: full scale ±1 in, volts at the speaker out (each sample is read before it is written).
    pub fn process(&mut self, io: &mut [f32]) {
        let n = io.len();
        if self.circuits.is_empty() { return; }
        let last = self.rest.len() - 1;
        let os = self.oversample;
        let sr = self.sample_rate;
        for s in 0..n {
            let mut acc = 0.0;
            for i in 0..self.circuits.len() {
                for m in &mut self.mods[i] { let v = m.step(self.swing[i], sr); self.circuits[i].set_ctl(m.slot, v); }
                self.swing[i] = 0.0;
            }
            for k in 0..os {
                let mut x = chain(&mut self.up, if k == 0 { io[s] as R * self.input_volts * os as R } else { 0.0 });
                for i in 0..self.circuits.len() {
                    let r = if i > 0 { self.rest[i - 1] } else { 0.0 };
                    x = self.circuits[i].step(r + (x - r) * self.gains[i]);
                    let swing = (x - self.rest[i]).abs();
                    if swing > self.peaks[i] { self.peaks[i] = swing; }
                    if swing > self.swing[i] { self.swing[i] = swing; }
                }
                x -= self.rest[last];
                if self.power > 0.0 { x = self.amp.step(x, self.power); }
                acc = chain(&mut self.down, x);
            }
            io[s] = (match &mut self.cab { Some(c) => c.run(acc), None => acc }) as f32;
            if let Some((l, node)) = self.scope {
                self.scope_buf[self.scope_n % SCOPE_SAMPLES] = self.circuits[l].volts(node) as f32;
                self.scope_n += 1;
            }
        }
        self.steps += (n * os * self.circuits.len()) as u64;
    }

    /// Each link's biggest swing since the last call, then cleared.
    pub fn levels(&mut self, out: &mut [f32]) {
        for (o, p) in out.iter_mut().zip(self.peaks.iter_mut()) { *o = *p as f32; *p = 0.0; }
    }
    pub fn links(&self) -> usize { self.circuits.len() }
    pub fn misses(&self) -> u64 { self.circuits.iter().map(|c| c.misses).sum() }
    pub fn iterations_per_step(&self) -> R {
        self.circuits.iter().map(|c| c.iterations).sum::<u64>() as R / (self.steps.max(1)) as R
    }
}

