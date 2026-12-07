//! The bottom layer of the game kit: what every deterministic game core needs, written once.
//!
//! - [`dmath`]: sin, cos, atan2, exp, pow and friends that give the same bits on every machine and in wasm,
//!   line for line with `packages/util/src/dmath.ts`.
//! - [`rng`]: mulberry32, the seeded stream `@rustybuns/util` `nextRandom` draws, on a plain `u32`.
//! - [`hash`]: FNV-1a over a state, the tick-for-tick check a Rust core runs against its TypeScript twin.
//!
//! No I/O, no clock, no globals, no dependencies. A game core (Mythic Masters' `sim-rs`, Hippo Tycoon's `hippo_sim`)
//! takes it as a path dependency and builds it into its own wasm or native library.
// dmath's constants are fdlibm's, digit for digit the same literals as packages/util/src/dmath.ts.
#![allow(clippy::approx_constant, clippy::excessive_precision)]

pub mod dmath;
pub mod hash;
pub mod rng;
