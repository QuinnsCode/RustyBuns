// The fake platform (world-kit.ts) puts back what was up when its file started, not what was up when it first loaded:
// shell-bun's serve() puts its own Response (the one that carries a socket) up once a process, in between, and the
// show desk's rooms after it never opened a socket when a world file put the bare one back (#7284).
import { afterAll, describe, expect, test } from "bun:test";
import { useWorld } from "./world-kit.ts";

const g = globalThis as { Response: typeof Response; WebSocketPair?: unknown };
const before = { Response: g.Response, had: "WebSocketPair" in g, pair: g.WebSocketPair };
const Served = class extends before.Response {}, ServedPair = class {};
g.Response = Served; g.WebSocketPair = ServedPair;
afterAll(() => { g.Response = before.Response; if (before.had) g.WebSocketPair = before.pair; else delete g.WebSocketPair; });

describe("a world file", () => {
  useWorld();
  test("has the fakes up", () => {
    expect(g.Response).not.toBe(Served);
    expect(g.WebSocketPair).not.toBe(ServedPair);
  });
});

test("the next file gets shell-bun's Response and WebSocketPair back", () => {
  expect(g.Response).toBe(Served);
  expect(g.WebSocketPair).toBe(ServedPair);
});
