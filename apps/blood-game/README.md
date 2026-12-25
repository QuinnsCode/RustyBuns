# Five Buoys

> **What it proves:** a whole game sim can be written in Blood ([anomalyco/blood](https://github.com/anomalyco/blood), a pre-alpha systems language) and run here as 9 KB of wasm with no host imports. **Our answer on Blood for game code: watch it, don't use it yet.** [Why](#what-it-was-like).

## Play it

**What it is:** a 90-second game. Steer a lantern boat through fog, between the rocks, and light five buoys before dawn.

**Play:** not online yet. Run it yourself: `bun install`, then `bun run dev` in `apps/blood-game`.

**How to play:** your lantern shows only what is close. The dark buoys ring in turn, and the rings show through the fog, so steer for them. Wait beside a buoy for a moment to light it. Three hard knocks on the rocks and the lantern goes out.

**Controls:** Desktop: arrow keys or WASD, or hold the mouse where you want to go. M turns the bells off. · Phone: hold a finger where you want to go.

**Account:** not needed.

## Run it

```
bun run dev        # the page
bun run wasm       # rebuild src/sim.wasm from blood/ (Apple silicon Mac; installs nothing)
```

`bun run probe blood-game --js "bloodGame.play(7)"` plays night 7. `src/sim.wasm` is checked in, so only a change in `blood/` needs the compiler. `scripts/wasm.ts --help` says how it fetches, checks and boxes in the pinned release.

## How it's built

- `blood/sim.blood`: all the rules. The seeded night, the boat, the tide, rocks, buoys, bells and the end of the run, on a 60 Hz tick. It uses only `+ - * /` and `sqrt`, so every engine gets the same bits.
- `src/sim.ts`: puts one `World` in the module's memory and reads it by offset. Change it together with the `World` struct.
- `src/draw.ts`, `src/sound.ts`, `src/main.ts`: the picture, the bells and the input. No rules.
- `test/night.test.ts`: plays whole nights on the committed `.wasm`, so CI needs no Blood compiler. `blood/sim_tests.blood` runs only where Blood is: `bun run wasm`.

## What it was like

Blood 0.0.22, tried on 2026-12-24.

**Watch it.** The language is good to write and the errors are the best part. But it changes too fast to build on, and a Mac needs extra tools before it can make wasm at all. Rust stays our language for sims. Look again when Blood promises that old code keeps building.

| Measured | Blood, this sim |
| --- | --- |
| First small wasm running, from starting the download | 4 minutes |
| The whole sim | 272 lines, one file |
| The wasm, checked in | 8,916 bytes, no host imports |
| Build time, cold and after a one-line change | not measured: the builder was too busy for a fair number |
| Beside one of our Rust cores | not measured, for the same reason |

**What was good**

- **It worked early.** 4 minutes from starting the download to a first small wasm running, most of it spent on the wasm tools below. The whole sim then passed the checker on its first try.
- **The errors name the fix.** We made mistakes on purpose. A misspelt field: "no `sigth` field on buoys.World: did you mean `sight`?" A float added to a whole number: "convert it with `.to_u32()`". Writing to a borrowed value: "declare it `mut` in the signature (`mut x: T`) and pass `mut x` at every call site".
- **Structs cross to JavaScript simply.** `@repr(C)` and `mut [World]` arrive as a pointer and a length. No glue code and no `unsafe`. A Rust core here needs `unsafe` for the same thing.
- **Safe by default.** Whole-number overflow and out-of-range indexes stop the program in release builds too.

**What broke**

- **No wasm with Apple's clang.** Blood says so clearly and suggests `brew install llvm lld`. We wanted nothing installed, so `scripts/wasm.ts` joins Apple's clang to the linker inside Rust. That took a stand-in compiler that drops one attribute (`memory(...)`) Apple's clang 15 can't read and adds a data layout line. A Blood update can break it.
- **Native tests don't link on macOS 14.** `blood test` stops with `Undefined symbols: _inline-asm`. Blood asks for macOS 15, so that is fair. `blood test --engine vm` works.
- **Two rules we met by hitting them.** An `@export` function can't be called from Blood code, and the entry you build from can take no parameters. So the sim has a `root()` that does nothing useful.

**What was missing**

- **A promise about tomorrow.** The README says early pre-alpha, with no backward compatibility before 1.0. Four releases came out between 22 and 24 December. It also says the ownership checker has known gaps.
- **A way to share code with our Rust.** `rb_core` (same-bits math, dice, hash) would have to be written again. This sim has its own copy of the dice.

Not tried: threads, packages, the debugger, Blood on Linux or Windows, and anything larger than one file.
