//! mulberry32 on a `u32`, as `@rustybuns/util` `nextRandom` draws it: JS's `>>> 0` and `Math.imul` are wrapping
//! `u32` math here. The state is one plain `u32` the caller keeps, so a snapshot of a sim holds its randomness.

/// One step. Returns a number in [0, 1).
#[inline]
pub fn next(state: &mut u32) -> f64 {
    *state = state.wrapping_add(0x6d2b_79f5);
    let mut t = *state;
    t = (t ^ (t >> 15)).wrapping_mul(t | 1);
    t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
    (t ^ (t >> 14)) as f64 / 4294967296.0
}

/// Uniform in [lo, hi).
#[inline]
pub fn between(state: &mut u32, lo: f64, hi: f64) -> f64 {
    lo + (hi - lo) * next(state)
}

/// A whole number from lo to hi, both included: `lo + Math.floor(next() * (hi - lo + 1))`.
#[inline]
pub fn int_between(state: &mut u32, lo: i64, hi: i64) -> i64 {
    lo + (next(state) * (hi - lo + 1) as f64).floor() as i64
}

/// An index into a weight table, in proportion to the weights. The last index when rounding runs past the end.
pub fn pick(state: &mut u32, weights: &[f64]) -> usize {
    let mut total = 0.0;
    for w in weights {
        total += w;
    }
    let mut r = next(state) * total;
    for (i, w) in weights.iter().enumerate() {
        r -= w;
        if r < 0.0 {
            return i;
        }
    }
    weights.len() - 1
}

#[cfg(test)]
mod tests {
    // `mulberry32(1)` from @rustybuns/util, its first three draws: the TS side is the source of truth.
    #[test]
    fn draws_what_util_draws() {
        let mut s = 1u32;
        let got = [super::next(&mut s), super::next(&mut s), super::next(&mut s)];
        assert_eq!(got, [0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
    }
}
