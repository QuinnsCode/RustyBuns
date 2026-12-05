# What our games can take from deadbolt

[deadbolt](https://github.com/anomalyco/deadbolt) (MIT) is a peer-to-peer password manager in Rust, not a game.
Its structure still has four habits our games lack. Read on 2026-12-05 from the `dev` branch.

## 1. The sim's purity is checked, not hoped for

deadbolt's `crates/engine` is "sans-IO": the host gives it storage and a `Clock`, and CI builds it for
`wasm32-unknown-unknown`, so a socket, file or clock call fails the build.

Ours: of 87 `src/sim*`, `src/rules*` and `src/engine*` files, only 8 call the DOM or the clock
(`git-recon/src/sim/credits.ts` touches the DOM). So the habit is mostly there, but nothing keeps it.
**Take:** a lint rule that `sim/` and `rules/` folders import no `three`, no DOM, and no `Math.random` or
`Date.now`. Time and randomness come in as arguments.

## 2. Seed sweeps with properties, for multiplayer

`docs/simulation.md`: four simulated devices, no sockets or sleeps. One seed picks every action *and* the order
messages arrive in, partitions and crashes included. Properties are checked after every step (convergence,
nothing leaks to a removed device). Two seeds run on every PR, `DEADBOLT_SIM_SEEDS=1000` runs nightly, and a replay
compares a digest of every message so a trace is byte-for-byte the same.

Ours: games are seeded, but no multiplayer game (park-hide-seek, Qollab rooms) runs clients and server in one
process under a seeded network. **Take:** one harness in `@rustybuns/util` that runs N clients plus the room
in one process, with a seeded order and drops, and checks "all clients agree" at the end.

## 3. Frame budgets as plain tests

`crates/app/tests/app/budget.rs` counts allocations per frame with a counting allocator and fails if a hot path
starts allocating more ("find what, rather than raising it"). `motion.rs` checks nothing pops in or out.

Ours: frame budgets live in memory notes and climbs, not in tests. **Take:** a headless test per big game:
step the sim 600 ticks and fail on a tick-time or object-count ceiling.

## 4. File sizes only go down

`scripts/file-size.sh`: warn above 800 lines, fail above 1,500, unless an exceptions file lists the file with a
ceiling. `--update-exceptions` only lowers the ceilings.

Ours: 39 game and app files are over 800 lines, and 8 are over 1,500 (`mythic-masters/src/main.ts` 2,813,
`git-recon/src/sim/game.ts` 1,943, `two-fronts/src/battle/sim.ts` 1,923). **Take:** the same ratchet in
`scripts/lint.ts`, with today's sizes as the starting ceilings.

## What we already do as well

- Named scenes rendered headless (`scenes.rs` + `snap.sh`) match our `bun run scene` and `probe --before-after`.
- One wire schema shared by both ends (`crates/proto`, TS made from it) matches our guards in `@rustybuns/util/guard`.
