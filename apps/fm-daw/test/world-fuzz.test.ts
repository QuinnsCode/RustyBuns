// The World fuzzed: a few players edit the sesh while their lines drop and come back (inside the leave grace and past
// it), with what the World sends each page reaching it late and in its own time. Each player is a page as net.ts
// runs it: its own edits are stamped on the shared clock (src/stamps.ts) and go on its screen at once, held while
// it's offline (src/held-edits.ts), and the room's edits and snapshots go on as they arrive. Once everyone has caught
// up, every page shows the World's groove. The first seeds give each player its own track, as a track grant has it;
// the next put every hand on one knob (#8022), and the last has the maker reorder the queue mid-sesh as they go.
import { expect, test } from "bun:test";
import { mulberry32 } from "@rustybuns/util";
import { heard, setup, useWorld, type Sock } from "./world-kit.ts";
import World from "../packages/desktop/world.ts";
import { apply, type Op, type Project } from "../src/project.ts";
import { demoProject } from "../src/presets.ts";
import { NPARAMS } from "../src/engine/params.ts";
import { HeldEdits } from "../src/held-edits.ts";
import { Stamper } from "../src/stamps.ts";

useWorld();

type Room = Awaited<ReturnType<typeof setup>>;

class Page {
  ws: Sock | null = null;
  read = 0;
  groove: Project | null = null;
  held = new HeldEdits<Op>();
  stamper = new Stamper();
  /** `me`: the person this page says hello as, if any. `key`: the maker's key, for the page that made the sesh. */
  constructor(private room: Room, readonly tab: string, private clock: () => number, private me?: string, private key = "") {}

  send(m: unknown) { if (this.ws) this.room.world.webSocketMessage(this.ws, JSON.stringify(m)); }

  async open() {
    this.ws = (await this.room.join({}, this.key, `tab=${this.tab}`)).ws;
    this.read = 0;
    if (this.me) { this.send({ t: "hello", key: this.me.repeat(48), name: this.me }); await heard(this.ws, "chat"); }
  }
  drop() { if (!this.ws) return; this.room.leave(this.ws); this.ws = null; this.held.down(); }

  /** An edit here: stamped, on this screen now, and to the room now or once the line is back. */
  edit(raw: Op) {
    if (!this.groove) return;
    const op = this.stamper.stamp(raw, this.clock());
    this.groove = apply(this.groove, op);
    if (this.held.edit(op) && this.ws) this.send({ t: "op", op });
  }

  /** What the World sent this page, read up to now. */
  catchUp() {
    if (!this.ws) return;
    while (this.read < this.ws.sent.length) {
      const m = this.ws.sent[this.read++];
      this.stamper.heard(m);
      if (m.t === "snapshot") {
        if (!m.project) { this.groove = demoProject(); this.send({ t: "init", project: this.groove }); }
        else this.groove = m.project;
        for (const op of this.held.snapshot()) { this.groove = apply(this.groove!, op); this.send({ t: "op", op }); }
      } else if (m.t === "op" && this.groove) this.groove = apply(this.groove, m.op);
    }
  }
}

// The World's 1 ms leave grace (LEAVE_GRACE_MS) is a timer inside it with nothing to await: this lets it run out.
const tick = () => new Promise((r) => setTimeout(r, 2)); // sleep: past the leave grace, so the rejoin is a fresh join

/** `knob`: every player on track 1's first knob. `reorder`: the room has a maker (page 0), everyone says hello, and the maker shuffles the queue order now and then. */
async function fuzz(seed: number, { knob = false, reorder = false } = {}) {
  const rnd = mulberry32(seed);
  const room = await setup({ LEAVE_GRACE_MS: "1" }, reorder ? `fuzz-order-${seed}` : "");
  // the shared clock: edits a few ms apart, so plenty land inside one tie window and the queue order picks; it starts
  // a few seconds behind the World's, so its run of 400 edits never gets further ahead than the World lets one (#8041)
  let now = Date.now() - 5_000;
  const pages = ["a", "b", "c", "d"].map((me, i) =>
    new Page(room, `fuzzpage${seed}x${i}`.padEnd(16, "0"), () => now, reorder ? me : undefined, reorder && i === 0 ? "a".repeat(32) : ""));
  for (const p of pages) await p.open();
  for (const p of pages) p.catchUp();
  const ids = reorder ? await Promise.all(pages.map(async (p) => (await heard(p.ws!, "chat")).you)) : [];
  let drops = 0, offlineEdits = 0, reorders = 0;
  for (let step = 0; step < 400; step++) {
    now += Math.floor(rnd() * 12);
    const who = Math.floor(rnd() * pages.length), p = pages[who], r = rnd();
    if (r < 0.55) {
      if (!p.ws) offlineEdits++;
      p.edit({ t: "param", track: knob ? 0 : who, i: knob ? 0 : Math.floor(rnd() * NPARAMS), v: rnd() });
    } else if (r < 0.8) p.catchUp();
    else if (r < 0.9) { if (p.ws) { p.drop(); drops++; } }
    else if (!p.ws) { if (rnd() < 0.5) await tick(); await p.open(); }   // back inside the grace, or past it
    if (reorder && step % 37 === 0 && pages[0].ws) {
      pages[0].send({ t: "order", who: [...ids].sort(() => rnd() - 0.5) });
      reorders++;
      await tick();                                                         // the World saves the grants, then tells everyone
    }
  }
  for (const p of pages) if (!p.ws) await p.open();
  for (const p of pages) p.catchUp();
  for (const p of pages) p.catchUp();
  expect(drops).toBeGreaterThan(5);
  expect(offlineEdits).toBeGreaterThan(5);
  if (reorder) expect(reorders).toBeGreaterThan(3);
  // the World's own groove: a fresh page's snapshot
  const fresh = new Page(room, `fuzzfresh${seed}`.padEnd(16, "0"), () => now);
  await fresh.open();
  fresh.catchUp();
  for (const [i, p] of pages.entries()) expect({ page: i, groove: p.groove }).toEqual({ page: i, groove: fresh.groove });
}

for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
  test(`fuzz seed ${seed}: players drop and come back mid-sesh, and every page ends on the World's groove`, () => fuzz(seed));
}
for (const seed of [11, 12, 13, 14, 15, 16, 17, 18]) {
  test(`one knob, seed ${seed}: every player turns track 1's first knob, and every page ends on the same value`, () => fuzz(seed, { knob: true }));
}
test("one knob, seed 21: the maker reorders the queue mid-sesh, and every page still ends on the World's groove", () => fuzz(21, { knob: true, reorder: true }));

test("a page that stamps a knob an hour ahead doesn't hold it: the next page's turn still goes on everywhere (#8041)", async () => {
  const room = await setup({}, "");
  const liar = new Page(room, "fuzzliar".padEnd(16, "0"), () => Date.now() + 3_600_000);
  const honest = new Page(room, "fuzzhonest".padEnd(16, "0"), () => Date.now() + 20);   // a turn just after, past one tie window (TIE_MS)
  for (const p of [liar, honest]) { await p.open(); p.catchUp(); }
  liar.edit({ t: "param", track: 0, i: 0, v: 7 });          // op 1's ratio: 0.25 to 16
  honest.catchUp();
  honest.edit({ t: "param", track: 0, i: 0, v: 3 });
  for (const p of [liar, honest]) p.catchUp();
  const fresh = new Page(room, "fuzzfresh8041".padEnd(16, "0"), () => Date.now());
  await fresh.open();
  fresh.catchUp();
  expect(fresh.groove!.tracks[0].params[0]).toBe(3);
  expect(liar.groove).toEqual(fresh.groove);
  expect(honest.groove).toEqual(fresh.groove);
});

test("a World woken from hibernation keeps the leader's clock: a guest's edit right after, 2 s off the World's own, isn't put back (#8052)", async () => {
  const room = await setup({}, "fuzz-wake-8052");
  const leaderClock = () => Date.now() + 2_000;                 // the leader's machine runs 2 s ahead, and the band keeps its time
  const leader = new Page(room, "fuzzleader".padEnd(16, "0"), leaderClock, undefined, "a".repeat(32));
  const guest = new Page(room, "fuzzguest".padEnd(16, "0"), leaderClock);
  for (const p of [leader, guest]) { await p.open(); p.catchUp(); }
  // the guest pings, the World hands it to the leader, and the leader answers on its clock
  guest.send({ t: "tick", n: 1, sent: Date.now() });
  const ping = leader.ws!.sent.findLast((m) => m.t === "tick");
  leader.send({ t: "tock", to: ping.from, n: ping.n, sent: ping.sent, at: leaderClock() });
  await tick();
  await room.world.alarm();                                     // the groove saved, as it is before a room can sleep
  // the room hibernates: the same storage and sockets, a fresh World
  room.world = new World(room.ctx, {});
  await room.ctx.gate;
  for (const p of [leader, guest]) p.catchUp();
  const before = guest.ws!.sent.length;
  guest.edit({ t: "param", track: 0, i: 0, v: 5 });
  expect(guest.ws!.sent.slice(before).filter((m) => m.t === "snapshot")).toEqual([]);
  leader.catchUp();
  expect(leader.groove!.tracks[0].params[0]).toBe(5);
});
