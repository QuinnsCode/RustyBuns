# rb_core: the bottom of the game kit

What every deterministic game core needs, written once in Rust. A game's sim built on it gives the same bits on a
phone, a desktop, a server and in a browser, so two players and a server can step the same tick and agree.

| Module | What it gives you | Its TypeScript twin |
| --- | --- | --- |
| `dmath` | sin, cos, tan, atan, atan2, exp, log, pow, hypot, plus JS's `Math.min`, `max`, `round` | `@rustybuns/util/dmath`, line for line |
| `rng` | mulberry32 on a plain `u32`: `next`, `between`, `int_between`, `pick` | `@rustybuns/util` `nextRandom` / `mulberry32` |
| `hash` | FNV-1a over a state, by byte, word or f64 | each game's own `hash.ts` |

No I/O, no clock, no globals, no dependencies. It is an `rlib` only: a game core takes it as a path dependency and
builds it into its own wasm or native library.

```toml
[dependencies]
rb_core = { path = "../../../native/crates/rb_core" }
```

## Who uses it

- Mythic Masters' fight sim (`apps/mythic-masters/sim-rs`): `dmath`, `rng`, `hash`. `bun scripts/sim-rust.ts` checks
  24 fights hash for hash against `src/sim.ts`, native and wasm.
- Hippo Tycoon's rules (`apps/hippo-tycoon/native/crates/hippo_sim`): `rng`, `hash`. Its cos/sin stay its own Taylor
  series, because its TypeScript twin (`src/sim/trig.ts`) uses that series. `test/sim-native.test.ts` checks every tick.

A change here runs both games' tests in CI (`crateUsers` in `scripts/ci-apps.ts`).

## Changing it

- A change to `dmath.rs` goes into `packages/util/src/dmath.ts` in the same PR, and the other way round.
- Mythic Masters' `src/sim.wasm` is checked in. If a change here alters its bits, rebuild it with
  `bun scripts/sim-rust.ts` in `apps/mythic-masters` and commit the new wasm.
- `cargo test --manifest-path native/crates/rb_core/Cargo.toml` checks the stream against `@rustybuns/util` and the
  hash against the published FNV-1a vector.

## Next layers

Physics goes on top of this, each layer shipped inside a real game first: flat physics ([#7366](https://github.com/QuinnsCode/RustyBuns/issues/7366)), then
3D bodies with Skate Tech Park ([#7367](https://github.com/QuinnsCode/RustyBuns/issues/7367)). A world with save and rewind comes after.
