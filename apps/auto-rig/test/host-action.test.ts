// The host's "use server" action takes whatever the page posts to /__rb/action.
// Security round 24: it now reads it through a guard before any of it reaches Rust.
import { describe, expect, test } from "bun:test";
import { toB64 } from "@rustybuns/rig";
import { MAX_VERTICES, rigOnHost } from "../src/actions/rig.ts";

const tri = toB64(new Uint32Array([0, 1, 2]));
const verts = (n: number) => toB64(new Float32Array(n * 3).map((_, i) => i % 7));

describe("rigOnHost refuses a request the page never sends", () => {
  test("a float count that isn't three a vertex", async () => {
    // Before: pos.length / 3 went to bun:ffi as a fractional vertex count.
    await expect(rigOnHost(toB64(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0, 9])), tri, {}, "auto")).rejects.toThrow("three floats a vertex");
  });

  test("an index count that isn't three a triangle", async () => {
    await expect(rigOnHost(verts(3), toB64(new Uint32Array([0, 1, 2, 1])), {}, "auto")).rejects.toThrow("three indices a triangle");
  });

  test("options that aren't numbers in range", async () => {
    await expect(rigOnHost(verts(3), tri, { resolution: "x" }, "auto")).rejects.toThrow("resolution");
    await expect(rigOnHost(verts(3), tri, { threads: 1e9 }, "auto")).rejects.toThrow("threads");
  });

  test("an engine that isn't one of the three", async () => {
    await expect(rigOnHost(verts(3), tri, {}, "gpu")).rejects.toThrow("one of");
  });

  test("a mesh past the vertex cap, before it's decoded", async () => {
    await expect(rigOnHost("A".repeat(Math.ceil((MAX_VERTICES * 12) / 3) * 4 + 4), 7, {}, "auto")).rejects.toThrow("text in the right form"); // valid base64, one block too long
  });
});
