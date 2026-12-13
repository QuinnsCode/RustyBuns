//! The circuit amp in Rust: packages/gear/src/circuit/mna.ts (the solver) and rig.ts
//! (the oversampler), power.ts (the push-pull power stage) and cab.ts (the cabinet's
//! convolution; its impulse response is made on the TypeScript side), step for step,
//! so test/circuit.test.ts can hold both to the same output.
//!
//! One solver (`solver.rs`), built twice: [`double`] in f64, what fm_daw plays and the golden test
//! holds to mna.ts, and [`single`] in f32, for a chip whose FPU is single precision (a Cortex-M7, #5150).
//! The crate root is `double`. `single` builds each circuit in f64 (the matrix inverse, once) and rounds
//! the result; every sample after that is f32. Each has its own float constants below: the pivot floor,
//! and the Newton and rest tolerances (f64's 1e-7 is under f32's epsilon).
//!
//! The netlist comes in already numbered (`encodeNetlist` in mna.ts), f64 for both builds: node names
//! are the TypeScript side's business, so both sides number nodes the same way.
//! Layout: `[nodes, input, output, parts]`, then `PART` f64s per part:
//! `[kind, n0, n1, n2, n3, v0, v1, v2, v3, v4, v5, flag]`, node −1 is ground.
//!   0 R: a b, ohms, flag noisy      1 C: a b, farads       2 V: a b, volts
//!   3 D: a k, is n                  4 Opamp: plus minus out hidden, rail   5 Triode: p g k
//!   6 L: a b, henries wire-ohms     7 BJT: c b e, is bf br leak, flag pnp
//!   8 JFET: d g s, idss vp lambda, flag p-channel    9 Pot: a w b, ohms at taper
//!   10 LDR: a b la lk, dark lit rise fall lamp       11 OTA: plus minus out abc
//!   12 VarR: a b, hi lo slot, flag switch                14 MOSFET: d g s, beta vth lambda, flag p-channel
//!   (13 I is TypeScript's only.) A rig link's mods come beside its netlist: rig.ts `encodeMods`.
//!
//! Without the `std` feature it is `no_std` (with `libm`): it still needs `alloc`, as a circuit's
//! size is only known from its netlist.
#![cfg_attr(not(feature = "std"), no_std)]

#[cfg(not(any(feature = "std", feature = "libm")))]
compile_error!("q_amp needs `std` (the default) or, for no_std, `libm`");

extern crate alloc;

#[cfg(not(feature = "std"))]
mod math;

/// The solver in f64: fm_daw's engine, held to mna.ts by the golden test.
#[allow(clippy::unnecessary_cast)]
pub mod double {
    type R = f64;
    type Bits = u64;
    use core::f64::consts::{PI, SQRT_2};
    const MANT_BITS: u32 = 52;
    const MANT_MASK: Bits = 0x000f_ffff_ffff_ffff;
    const ONE_BITS: Bits = 0x3ff0_0000_0000_0000;
    /// The biggest biased exponent of a normal number.
    const EXP_TOP: usize = 2046;
    /// A pivot under this is a singular matrix.
    const TINY: R = 1e-300;
    /// Newton's step (relative and absolute) under which a sample is done.
    const NEWTON_TOL: R = 1e-7;
    /// The same for the rest state.
    const SETTLE_TOL: R = 1e-9;
    include!("solver.rs");
    #[cfg(test)]
    mod tests {
        use super::*;
        include!("tests.rs");
    }
}

/// The solver in f32, for a single-precision FPU. Its output is held near `double`'s by
/// apps/fm-daw/test/solver-f32.test.ts (through `pedal_bench`).
#[allow(clippy::unnecessary_cast)]
pub mod single {
    type R = f32;
    type Bits = u32;
    use core::f32::consts::{PI, SQRT_2};
    const MANT_BITS: u32 = 23;
    const MANT_MASK: Bits = 0x007f_ffff;
    const ONE_BITS: Bits = 0x3f80_0000;
    const EXP_TOP: usize = 254;
    const TINY: R = 1e-30;
    /// About 80 of f32's steps at 1 V. Newton converges quadratically, so what is left after the
    /// last step is far smaller than this; a tolerance near epsilon only adds misses.
    const NEWTON_TOL: R = 1e-5;
    const SETTLE_TOL: R = 1e-5;
    include!("solver.rs");
}

pub use double::*;
