// The Q Amp solver for a DSP chip (#5150): crates/q_amp builds without std, and its f32 build plays
// Q Drive and Q Fuzz close to the f64 one, through the same bench `scripts/pedal-bench.ts` prints.
// Skips (with a note) without cargo, like the other Rust checks.
import { test, expect, setDefaultTimeout } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { encodeNetlist } from "@rustybuns/gear/circuit";
import { PEDALS } from "../src/circuit/amps.ts";
import { riff } from "../src/circuit/riff.ts";

setDefaultTimeout(300_000); // the first cargo run compiles the crate, and libm for the no_std build

const app = join(import.meta.dir, "..");
const cargo = (...args: string[]) => {
  const r = Bun.spawnSync(["cargo", ...args, "--manifest-path", "native/Cargo.toml"], { cwd: app, stdout: "pipe", stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`cargo ${args.join(" ")} failed:\n${r.stderr.toString()}`);
  return r.stdout.toString();
};

// How far f32 may land from f64, RMS error below the signal's RMS (each output about its own mean).
const BOUND_DB = -60;

test("the solver builds without std, and in f32 plays Q Drive and Q Fuzz within 60 dB of f64", () => {
  if (!Bun.which("cargo")) return console.log("  (skipped: no cargo)");
  cargo("build", "--quiet", "-p", "q_amp", "--no-default-features", "--features", "libm");

  const dir = mkdtempSync(join(tmpdir(), "q-amp-f32-"));
  const f64 = (name: string, a: ArrayLike<number>) => {
    const path = join(dir, name);
    writeFileSync(path, new Uint8Array(Float64Array.from(a).buffer));
    return path;
  };
  const sr = 48000;
  const input = f64("in.f64", Float64Array.from(riff(sr), (v) => v * 0.5));
  const pedals = PEDALS.filter((p) => p.id === "drive" || p.id === "fuzz");
  const args = pedals.map((p) => `${p.id}=${f64(`${p.id}.f64`, encodeNetlist(p.net(10)))}`);
  const out = cargo("run", "--release", "--quiet", "-p", "q_amp", "--example", "pedal_bench", "--", String(sr), input, "12", ...args);

  const rows = new Map(out.trim().split("\n").map((l) => { const c = l.split("\t"); return [c[0], c] as const; }));
  const seen = pedals.map((p) => {
    const c = rows.get(p.id);
    if (!c) throw new Error(`no bench row for ${p.id}:\n${out}`);
    // f64 ns, f32 ns, Newton its (f64, f32), f32 misses, f32 error in dB and its peak in mV.
    console.log(`  ${p.name}: f64 ${c[3]} ns, f32 ${c[14]} ns, its ${c[5]} / ${c[16]}, f32 misses ${c[17]}, error ${c[18]} dB, peak ${c[19]} mV`);
    return [p.id, c[18] === "-inf" || Number(c[18]) < BOUND_DB];
  });
  expect(seen).toEqual(pedals.map((p) => [p.id, true]));
});
