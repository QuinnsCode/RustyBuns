// An agent and a page turn one knob (#8038): the agent turns it first, but its edit reaches the World after the
// page's later one. Both stamp their edits on the shared clock (src/stamps.ts), so the World, the page and the agent
// all keep the later turn, whatever order the edits came in.
import { expect, test } from "bun:test";
import { mulberry32 } from "@rustybuns/util";
import { randomAvatar } from "@rustybuns/util/avatar";
import { heard, setup, useWorld } from "./world-kit.ts";
import { apply, type ClientMsg, type Op, type Project } from "../src/project.ts";
import { demoProject } from "../src/presets.ts";
import { Stamper } from "../src/stamps.ts";
import { remotePlayer } from "../src/studio/agent.ts";
import { newArena } from "../src/studio/stage-build.ts";

useWorld();

const knob = (p: Project | null) => p?.tracks[0].params[0];

test("an agent and a page turn one knob, the agent's edit arrives last, and everyone ends on the later turn", async () => {
  const { world, join } = await setup({}, "brisk-teal-knob");
  // the page: says hello, seeds the groove, stamps its own edits on its clock, which it leads as the maker
  const pageWs = (await join({}, "a".repeat(32), `tab=${"agentstamppage".padEnd(16, "0")}`)).ws;
  world.webSocketMessage(pageWs, JSON.stringify({ t: "hello", key: "a".repeat(48), name: "Amy" }));
  await heard(pageWs, "chat");
  let page: Project = demoProject();
  world.webSocketMessage(pageWs, JSON.stringify({ t: "init", project: page }));
  const stamper = new Stamper();
  let read = 0;
  const pageCatchUp = () => {
    for (; read < pageWs.sent.length; read++) {
      const m = pageWs.sent[read];
      stamper.heard(m);
      if (m.t === "op") page = apply(page, m.op);
      // the maker leads the clock: it answers the agent's pings with its own time
      else if (m.t === "tick") world.webSocketMessage(pageWs, JSON.stringify({ t: "tock", to: m.from, n: m.n, sent: m.sent, at: Date.now() }));
    }
  };

  // the agent: its own socket, whose edits we hold back to deliver late
  const botWs = (await join({}, "", `tab=${"agentstampbot".padEnd(16, "0")}`)).ws;
  const late: ClientMsg[] = [];
  let holding = false;
  const deliver = (m: unknown) => world.webSocketMessage(botWs, JSON.stringify(m));
  const bot = remotePlayer({ base: newArena({ outdoor: false, w: 12, d: 10 }), name: "Bot", avatar: randomAvatar(mulberry32(3)), wait: async () => {},
    send: (m) => { if (holding && m.t === "op") late.push(m); else deliver(m); } });
  const pump = () => { for (const m of botWs.sent.splice(0)) bot.hear(m); };
  await heard(botWs, "chat");
  pump();
  // the agent keeps the World's clock, as it does between tool calls
  for (let i = 0; i < 4; i++) { bot.ping(); pageCatchUp(); pump(); }
  expect(bot.player.clock?.()?.source).toBe("leader");
  pageCatchUp();

  // the agent turns the knob; its edit is slow to reach the World
  holding = true;
  bot.player.edit({ t: "param", track: 0, i: 0, v: 0.2 } satisfies Op);
  holding = false;
  await new Promise((r) => setTimeout(r, 30)); // sleep: past the 10 ms tie window, so the page's turn is the later one
  // the page turns it later, and its edit gets there first
  const op = stamper.stamp({ t: "param", track: 0, i: 0, v: 0.9 } satisfies Op, Date.now());
  page = apply(page, op);
  world.webSocketMessage(pageWs, JSON.stringify({ t: "op", op }));
  for (const m of late) deliver(m);
  pump();
  pageCatchUp();

  // the World's own groove: a fresh page's snapshot
  const fresh = (await join()).ws;
  const snap = await heard(fresh, "snapshot");
  expect({ world: knob(snap.project), page: knob(page), agent: knob(bot.player.project()) }).toEqual({ world: 0.9, page: 0.9, agent: 0.9 });
});
