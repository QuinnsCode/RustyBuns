//! src/sim/trig.ts, op for op, plus JavaScript's Math.round. The dice (src/sim/rng.ts) are rb_core::rng.

pub use rb_core::rng::{between, int_between, next, pick};

/// Math.round: halves go up, toward +infinity.
pub fn js_round(x: f64) -> f64 {
    let f = x.floor();
    if x - f >= 0.5 { f + 1.0 } else { f }
}

const HALF_PI: f64 = core::f64::consts::PI / 2.0;

pub fn cos_sin(a: f64) -> (f64, f64) {
    let k = (a / HALF_PI + 0.5).floor();
    let r = a - k * HALF_PI;
    let r2 = r * r;
    let s = r * (1.0 - r2 / 6.0 * (1.0 - r2 / 20.0 * (1.0 - r2 / 42.0 * (1.0 - r2 / 72.0 * (1.0 - r2 / 110.0 * (1.0 - r2 / 156.0 * (1.0 - r2 / 210.0)))))));
    let c = 1.0 - r2 / 2.0 * (1.0 - r2 / 12.0 * (1.0 - r2 / 30.0 * (1.0 - r2 / 56.0 * (1.0 - r2 / 90.0 * (1.0 - r2 / 132.0 * (1.0 - r2 / 182.0 * (1.0 - r2 / 240.0)))))));
    match (k as i64).rem_euclid(4) { 0 => (c, s), 1 => (-s, c), 2 => (-c, -s), _ => (s, -c) }
}

pub fn len(x: f64, y: f64) -> f64 { (x * x + y * y).sqrt() }
