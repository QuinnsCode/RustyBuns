// A sesh's own instruments (#8417) through the real World: shared by one person, there for the others and for whoever comes
// later, through a new song and a restart; only their owner or a leader takes one out.
import { expect, test } from "bun:test";
import World from "../packages/desktop/world.ts";
import { NPARAMS, clampParam } from "../src/engine/params.ts";
import { newProject } from "../src/presets.ts";
import { decodeSharedServer, MAX_SHARED, type Shared } from "../src/shared-instruments.ts";
import { heard, setup, Sock, useWorld } from "./world-kit.ts";

useWorld();
const params = Array.from({ length: NPARAMS }, (_, i) => clampParam(i, 0.5));
/** The list as one page has it. */
const page = (ws: Sock) => ws.sent.reduce<Shared[]>((list, m) => decodeSharedServer(m)?.list ?? list, []);
const names = (ws: Sock) => page(ws).map((s) => s.name);

async function sesh() {
  const kit = await setup({}, "band");
  const say = (ws: Sock, m: unknown) => kit.world.webSocketMessage(ws as never, JSON.stringify(m));
  const person = async (key: string, name: string) => {
    const { ws } = await kit.join({}, key.repeat(32));
    say(ws, { t: "hello", key: key.repeat(32), name });
    const { you } = await heard(ws, "chat");
    return { ws, you: String(you), share: (n: string) => say(ws, { t: "instrument-share", name: n, params }), out: (who: string, n: string) => say(ws, { t: "instrument-unshare", who, name: n }) };
  };
  return { ...kit, say, person };
}

test("a shared instrument is there for the others, and after a new song and a restart", async () => {
  const { say, person, ctx } = await sesh();
  const ana = await person("a", "Ana"), bo = await person("b", "Bo");
  say(ana.ws, { t: "init", project: newProject() });
  ana.share("Harp");
  expect(page(bo.ws)).toEqual([{ who: ana.you, name: "Harp", params }]);
  ana.share("Harp"); // again: over the first, not beside it
  bo.share("Harp");  // Bo's own of that name sits beside it
  expect(page(ana.ws).map((s) => s.who)).toEqual([ana.you, bo.you]);

  say(bo.ws, { t: "op", op: { t: "replace", project: newProject() } });
  expect(names((await person("c", "Cy")).ws)).toEqual(["Harp", "Harp"]);
  await Bun.sleep(0);
  // the room wakes with nothing in memory
  const again = new World(ctx as never, {});
  await ctx.gate;
  await again.fetch(new Request("http://x/ws", { headers: { Upgrade: "websocket", "X-User-Id": "u", "X-Room": "band" } }));
  expect(names(ctx.sockets.at(-1)!)).toEqual(["Harp", "Harp"]);
});

test("only its owner or a leader takes one out; a wrong shape, or one past the most, isn't kept", async () => {
  const { say, person } = await sesh();
  const ana = await person("a", "Ana"), bo = await person("b", "Bo"), cy = await person("c", "Cy"); // Ana made the sesh, so she leads
  bo.share("Bells");
  cy.out(bo.you, "Bells");
  expect(names(ana.ws)).toEqual(["Bells"]);
  bo.out(bo.you, "Bells");
  expect(names(ana.ws)).toEqual([]);
  bo.share("Bells");
  ana.out(bo.you, "Bells");
  expect(names(bo.ws)).toEqual([]);

  say(bo.ws, { t: "instrument-share", name: "Bad", params: "loud" });
  say(bo.ws, { t: "instrument-share", name: "", params });
  for (let i = 0; i <= MAX_SHARED; i++) bo.share(`B${i}`);
  expect(names(ana.ws)).toHaveLength(MAX_SHARED);
  expect(names(ana.ws)).not.toContain("Bad");
});

test("someone the maker hasn't let edit can't share", async () => {
  const { say, person } = await sesh();
  const ana = await person("a", "Ana"), bo = await person("b", "Bo");
  say(ana.ws, { t: "floor", state: "held" });
  bo.share("Bells");
  expect(names(ana.ws)).toEqual([]);
});
