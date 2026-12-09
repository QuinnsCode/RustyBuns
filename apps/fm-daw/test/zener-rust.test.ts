// The Zener in Rust (#7601): a 4.7 V Zener divider and a back-to-back pair, fed a 10 V sine through 1 kΩ, play
// the same in the wasm solver as in the TypeScript one (skipped, with a note, when the wasm isn't built).
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "bun:test";
import { Rig, type Part, type RigSpec } from "@rustybuns/gear/circuit";
import { WasmRig } from "../src/circuit/wasm.ts";
import { instantiateFm } from "../src/engine/wasm.ts";

const SR = 48000;

const clamp = (zener: Part): RigSpec => ({
  inputVolts: 10, power: 0, cab: null,
  links: [{ net: { input: "in", output: "x", parts: [{ kind: "R", a: "in", b: "x", ohms: 1000 }, zener] } }],
});

test("rust (wasm) clamps like ts with a Zener divider and a back-to-back pair", async () => {
  const f = new URL("../public/fm_daw.wasm", import.meta.url);
  if (!existsSync(f)) { console.log("  (skipped: wasm not built; run `bun run build:native`)"); return; }
  const x = await instantiateFm(readFileSync(f));
  const input = Float32Array.from({ length: SR / 20 }, (_, i) => Math.sin((2 * Math.PI * 200 * i) / SR));
  const cases: [string, Part, number, number][] = [
    // name, the part, and where ts should clamp each way (the Zener's knee, and a forward drop or the pair's mirror)
    ["divider", { kind: "D", a: "gnd", k: "x", bv: 4.7 }, 4.7, -0.7],
    ["pair", { kind: "D", a: "x", k: "gnd", bv: 4.7, pair: true }, 5.3, -5.3],
  ];
  for (const [name, part, hi, lo] of cases) {
    const spec = clamp(part), ts = new Rig(spec, SR), rust = new WasmRig(x, spec, SR);
    const a = new Float32Array(input.length), b = new Float32Array(input.length);
    ts.process(input, a); rust.process(input, b);
    let diff = 0, top = -Infinity, bottom = Infinity;
    for (let i = 0; i < a.length; i++) { diff = Math.max(diff, Math.abs(a[i] - b[i])); top = Math.max(top, a[i]); bottom = Math.min(bottom, a[i]); }
    console.log(`  ${name}: ts ${bottom.toFixed(3)} to ${top.toFixed(3)} V, max |rust - ts| = ${diff.toExponential(2)} V`);
    // The clamp really bit (not a plain diode, not the sine's 10 V) and both solvers agree on it.
    expect([name, Math.abs(top - hi) < 0.6, Math.abs(bottom - lo) < 0.6]).toEqual([name, true, true]);
    expect([name, rust.misses, rust.fault]).toEqual([name, ts.misses, ts.fault]);
    expect([name, diff <= 1e-6]).toEqual([name, true]);
    rust.free();
  }
});
