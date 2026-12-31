// A builder slot must never test a wasm older than its Rust (scripts/fresh-wasm.ts), nor build one again for nothing.
import { expect, test } from "bun:test";
import { mkdtempSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { freshen, noteWasm, sourcesOf } from "../scripts/fresh-wasm.ts";

test("an old wasm is built again when the Rust changed, and left alone when it didn't", async () => {
  const app = mkdtempSync(join(tmpdir(), "fresh-wasm-")), at = (f: string) => join(app, f);
  const lib = "native/crates/fm_daw/src/lib.rs", wasm = "public/fm_daw.wasm";
  await Bun.write(at(lib), "one"); await Bun.write(at("native/Cargo.toml"), "[workspace]");
  // as build-native.ts does: the wasm, then what it came from
  let builds = 0;
  const run = async () => {
    const before = builds;
    expect(await freshen(app, async () => { const from = sourcesOf(app); builds++; await Bun.write(at(wasm), `built from ${await Bun.file(at(lib)).text()}`); await noteWasm(app, from); return 0; })).toBe(0);
    return builds - before;
  };

  // a slot as they are today: a wasm from some other day, and nothing to say which
  await Bun.write(at(wasm), "six weeks old");
  expect(await run()).toBe(1);
  expect(await run(), "nothing changed").toBe(0);

  // a checkout gives every file a new time, and cargo fills target/: neither is a change
  utimesSync(at(lib), new Date(), new Date(Date.now() + 60_000));
  await Bun.write(at("native/target/release/fm_daw.d"), "cargo's own");
  expect(await run(), "only times and cargo's files moved").toBe(0);

  await Bun.write(at(lib), "two");
  expect(await run(), "the Rust changed").toBe(1);
  expect(await Bun.file(at(wasm)).text()).toBe("built from two");
  await Bun.write(at("native/crates/q_amp/src/lib.rs"), "a crate it uses");
  expect(await run(), "so did a crate under it").toBe(1);

  // a branch from before this script rebuilds the wasm from its own code and leaves the note as it was
  await Bun.write(at(wasm), "built by an older branch");
  expect(await run(), "the wasm isn't the one in the note").toBe(1);
  expect(await run()).toBe(0);
});

test("a build that fails fails the run, and isn't written down as fresh", async () => {
  const app = mkdtempSync(join(tmpdir(), "fresh-wasm-")), asked: boolean[] = [];
  await Bun.write(join(app, "native/lib.rs"), "one");
  const broken = async (optional: boolean) => { asked.push(optional); return 101; };
  expect(await freshen(app, broken)).toBe(101);
  await Bun.write(join(app, "public/fm_daw.wasm"), "old");
  expect(await freshen(app, broken)).toBe(101);
  expect(asked, "without a wasm, cargo may be missing; with an old one it may not").toEqual([true, false]);
});
