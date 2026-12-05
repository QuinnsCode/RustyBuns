import { afterAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { readJson } from "@rustybuns/util/http";
import { handleEngines, handleRender } from "../src/api.ts";
import { EngineList, ErrorReply, readScript } from "../src/wire.ts";

setDefaultTimeout(15_000);

const render = (body: unknown, env = {}) =>
  handleRender(new Request("http://x/api/render", { method: "POST", body: JSON.stringify(body) }), env);

/** Seconds of 16 kHz mono 16-bit audio in a WAV reply. */
const seconds = async (res: Response) => ((await res.arrayBuffer()).byteLength - 44) / 2 / 16000;

// A stand-in for scripts/voxcpm_bridge.py: the same two calls, so any model behind them plugs in.
const heard: unknown[] = [];
const bridge = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  async fetch(req) {
    const path = new URL(req.url).pathname;
    if (path === "/voices") return Response.json([{ id: "me", label: "me" }]);
    if (path === "/render") { heard.push(await req.json()); return new Response(new Uint8Array(64), { headers: { "content-type": "audio/wav" } }); }
    return new Response("no", { status: 404 });
  },
});
afterAll(() => bridge.stop(true));

describe("render", () => {
  test("punctuation changes the pacing: '...' holds longer than ','", async () => {
    const comma = await render({ engine: "pacing", voice: "slow", text: "Breathe in, and let it go." });
    const dots = await render({ engine: "pacing", voice: "slow", text: "Breathe in... and let it go." });
    expect(comma.headers.get("content-type")).toBe("audio/wav");
    expect((await seconds(dots)) - (await seconds(comma))).toBeGreaterThan(0.5);
  });

  test("a request of the wrong shape gets a reason, not audio", async () => {
    for (const bad of [{}, { engine: "pacing", voice: "slow", text: "" }, { engine: "pacing", voice: "slow", text: 7 }, { engine: "pacing", voice: "slow", text: "x".repeat(1501) }]) {
      const res = await render(bad);
      expect(res.status).toBe(400);
      expect((await readJson(res, ErrorReply))?.error).toContain("text");
    }
    expect((await render({ engine: "nope", voice: "", text: "hi" })).status).toBe(404);
  });

  test("a local bridge is an engine: listed, ready, and handed the words", async () => {
    const env = { VOXCPM_URL: `http://127.0.0.1:${bridge.port}` };
    const list = await readJson(await handleEngines(env), EngineList);
    expect(list?.engines.find((e) => e.id === "voxcpm2")).toMatchObject({ ready: true, voices: [{ id: "me", label: "me" }] });
    const res = await render({ engine: "voxcpm2", voice: "me", text: "easy now." }, env);
    expect(res.status).toBe(200);
    expect(heard.at(-1)).toEqual({ text: "easy now.", voice: "me" });
  });

  test("with no bridge running, the engine says how to start it", async () => {
    const env = { VOXCPM_URL: "http://127.0.0.1:9" };
    const vox = (await readJson(await handleEngines(env), EngineList))?.engines.find((e) => e.id === "voxcpm2");
    expect(vox?.ready).toBe(false);
    expect(vox?.why).toContain("bun run bridge");
    const res = await render({ engine: "voxcpm2", voice: "me", text: "hi" }, env);
    expect(res.status).toBe(503);
  });
});

describe("script files", () => {
  test("opens both shapes and refuses anything else", () => {
    const seg = { text: "hi", pauseAfter: 8, tone: "cue" };
    expect(readScript(JSON.stringify([seg]))).toEqual({ segments: [seg], shape: "array" });
    expect(readScript(JSON.stringify({ segments: [seg] }))?.shape).toBe("object");
    expect(readScript("[{\"words\": \"hi\"}]")).toBeNull();
    expect(readScript("not json")).toBeNull();
  });
});
