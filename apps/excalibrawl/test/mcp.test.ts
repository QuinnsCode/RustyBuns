// The pen's MCP door, as a person's own Claude Code uses it: connect, read the card, draw, say done, open the file.
import { expect, test } from "bun:test";
import { check, obj, str, arr, raw } from "@rustybuns/util/guard";
import { fileIdOf, mcp, onTheHour, readPen, sweepPens, type PenStore, type PenSweepStore } from "../src/mcp.ts";
import { toExcalidraw } from "../src/engine/excalidraw.ts";

const memory = (): PenStore & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, get: async (k) => (m.has(k) ? JSON.parse(m.get(k)!) : null), put: async (k, v) => m.set(k, v) };
};
const Reply = obj({ result: obj({ content: arr(obj({ text: str(100_000) }), 4) }) });
const Answer = obj({ canvas: str(100_000, { min: 0 }), skipped: arr(str(1000), 64), done: raw, file: str(500) });

test("connect, draw, done, and the file opens as an Excalidraw scene", async () => {
  const store = memory();
  const door = { store, allow: async () => true };
  const post = (body: object, session?: string) => mcp(new Request("https://eb.test/api/mcp", {
    method: "POST", body: JSON.stringify({ jsonrpc: "2.0", ...body }), headers: { "content-type": "application/json", ...(session && { "mcp-session-id": session }) },
  }), door);

  const init = await post({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } });
  const session = init.headers.get("mcp-session-id")!;
  expect(session).toMatch(/^p-/);
  const tools = JSON.stringify(await (await post({ id: 2, method: "tools/list" }, session)).json());
  for (const name of ["eb_pen_card", "eb_draw", "eb_clear"]) expect(tools).toContain(name);
  // Drawing without the session is refused, not drawn on someone else's canvas.
  expect((await post({ id: 3, method: "tools/call", params: { name: "eb_draw", arguments: { lines: "o a 1 1 1 1 red" } } })).status).toBe(400);

  const call = async (id: number, name: string, args: object = {}) => {
    const r = check(Reply, await (await post({ id, method: "tools/call", params: { name, arguments: args } }, session)).json());
    return r!.result.content[0]!.text;
  };
  expect(await call(4, "eb_pen_card")).toContain("EXCALIDRAW PEN");
  const first = check(Answer, JSON.parse(await call(5, "eb_draw", { lines: "o head 350 300 160 140 orange\nb hat head.top 120 40 black" })))!;
  expect(first.skipped).toEqual([]);
  expect(first.done).toBe(false);
  const last = check(Answer, JSON.parse(await call(6, "eb_draw", { lines: "o eye head.c 20 20 blue\ndone" })))!;
  expect(last.done).toBe(true);
  expect(last.canvas).toContain("o head");
  const fileId = await fileIdOf(session);
  expect(last.file).toBe(`https://eb.test/api/pens/${fileId}/excalidraw`);

  // What GET /api/pens/<id>/excalidraw serves.
  const file = toExcalidraw([(await readPen(store, fileId))!.scene], "excalibrawl");
  expect(file.type).toBe("excalidraw");
  expect(file.elements.map((e) => e.type)).toEqual(["ellipse", "rectangle", "ellipse"]);
  for (const e of file.elements) expect(e).toMatchObject({ isDeleted: false, opacity: 100, angle: 0, groupIds: [] });
  expect(new Set(file.elements.map((e) => e.seed)).size).toBe(3);

  await call(7, "eb_clear");
  expect((await readPen(store, fileId))!.scene).toEqual([]);
});

// Round 24: the file link is what people share, so it reads the drawing but can't draw on or wipe it.
test("someone with a drawing's file link can't wipe or redraw it", async () => {
  const store = memory();
  const door = { store, allow: async () => true };
  const post = (body: object, session?: string) => mcp(new Request("https://eb.test/api/mcp", {
    method: "POST", body: JSON.stringify({ jsonrpc: "2.0", ...body }), headers: { "content-type": "application/json", ...(session && { "mcp-session-id": session }) },
  }), door);
  const session = (await post({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })).headers.get("mcp-session-id")!;
  const drew = check(Reply, await (await post({ id: 2, method: "tools/call", params: { name: "eb_draw", arguments: { lines: "o head 350 300 160 140 orange" } } }, session)).json());
  const link = check(Answer, JSON.parse(drew!.result.content[0]!.text))!.file;
  const shared = link.split("/api/pens/")[1]!.split("/")[0]!;
  const before = [...store.m.values()];

  await post({ id: 3, method: "tools/call", params: { name: "eb_clear", arguments: {} } }, shared);
  await post({ id: 4, method: "tools/call", params: { name: "eb_draw", arguments: { lines: "r graffiti 0 0 700 700 red" } } }, shared);
  expect([...store.m.values()]).toEqual(before);
  expect((await readPen(store, shared))!.scene.map((e) => e.id)).toEqual(["0-head"]);
});

test("a drawing that isn't one, or an id that isn't ours, reads as none", async () => {
  const store = memory();
  const id = "0".repeat(64);
  store.m.set(`pens/${id}.json`, JSON.stringify({ scene: [{ id: "x", type: "blob" }], turn: "one" }));
  expect(await readPen(store, id)).toBeNull();
  expect(await readPen(store, "../matches/m-1")).toBeNull();
});

test("the hourly sweep deletes week-old pen drawings and leaves replays alone", async () => {
  const now = Date.parse("2026-12-06T12:00:00Z"), day = 86_400_000;
  const files = new Map<string, Date>([
    ["pens/p-old.json", new Date(now - 8 * day)],
    ["pens/p-new.json", new Date(now - 1 * day)],
    ["matches/m-old.json", new Date(now - 90 * day)],
    ["index.json", new Date(now - 90 * day)],
  ]);
  const bucket: PenSweepStore = {
    list: async ({ prefix }) => ({ objects: files.entries().filter(([k]) => k.startsWith(prefix)).map(([key, uploaded]) => ({ key, uploaded })).toArray(), truncated: false }),
    delete: async (keys) => keys.forEach((k) => files.delete(k)),
  };
  expect(await sweepPens(bucket, now)).toBe(1);
  expect([...files.keys()].sort()).toEqual(["index.json", "matches/m-old.json", "pens/p-new.json"]);
});

test("an hour whose fight fails still expires old pen drawings", async () => {
  const now = Date.parse("2026-12-09T12:00:00Z"), day = 86_400_000;
  const files = new Map<string, Date>([["pens/p-old.json", new Date(now - 8 * day)], ["pens/p-new.json", new Date(now - day)]]);
  const bucket: PenSweepStore = {
    list: async ({ prefix }) => ({ objects: files.entries().filter(([k]) => k.startsWith(prefix)).map(([key, uploaded]) => ({ key, uploaded })).toArray(), truncated: false }),
    delete: async (keys) => keys.forEach((k) => files.delete(k)),
  };
  const fight = async () => { throw new Error("eqosys down"); };
  await expect(onTheHour(fight, bucket, now)).rejects.toThrow("eqosys down");
  expect([...files.keys()]).toEqual(["pens/p-new.json"]);
});
