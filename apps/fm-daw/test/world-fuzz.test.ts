// The World fuzzed: a few players edit the sesh while their lines drop and come back (inside the leave grace and past
// it), with what the World sends each page reaching it late and in its own time. Each player is a page as net.ts
// runs it: its own edits go on its screen at once, held while it's offline (src/held-edits.ts), and the room's
// edits and snapshots go on as they arrive. Once everyone has caught up, every page shows the World's groove.
// Each player knobs its own track, as a track grant has it; two hands on one knob is #8022.
import { expect, test } from "bun:test";
import { mulberry32 } from "@rustybuns/util";
import { setup, useWorld, type Sock } from "./world-kit.ts";
import { apply, type Op, type Project } from "../src/project.ts";
import { demoProject } from "../src/presets.ts";
import { NPARAMS } from "../src/engine/params.ts";
import { HeldEdits } from "../src/held-edits.ts";

useWorld();

type Room = Awaited<ReturnType<typeof setup>>;

class Page {
  ws: Sock | null = null;
  read = 0;
  groove: Project | null = null;
  held = new HeldEdits<Op>();
  constructor(private room: Room, readonly tab: string) {}

  private send(m: unknown) { if (this.ws) this.room.world.webSocketMessage(this.ws, JSON.stringify(m)); }

  async open() { this.ws = (await this.room.join({}, "", `tab=${this.tab}`)).ws; this.read = 0; }
  drop() { if (!this.ws) return; this.room.leave(this.ws); this.ws = null; this.held.down(); }

  /** An edit here: on this screen now, and to the room now or once the line is back. */
  edit(op: Op) {
    if (!this.groove) return;
    this.groove = apply(this.groove, op);
    if (this.held.edit(op) && this.ws) this.send({ t: "op", op });
  }

  /** What the World sent this page, read up to now. */
  catchUp() {
    if (!this.ws) return;
    while (this.read < this.ws.sent.length) {
      const m = this.ws.sent[this.read++];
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

for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
  test(`fuzz seed ${seed}: players drop and come back mid-sesh, and every page ends on the World's groove`, async () => {
    const rnd = mulberry32(seed);
    const room = await setup({ LEAVE_GRACE_MS: "1" });
    const pages = Array.from({ length: 4 }, (_, i) => new Page(room, `fuzzpage${seed}x${i}`.padEnd(16, "0")));
    for (const p of pages) await p.open();
    for (const p of pages) p.catchUp();
    let drops = 0, offlineEdits = 0;
    for (let step = 0; step < 400; step++) {
      const who = Math.floor(rnd() * pages.length), p = pages[who], r = rnd();
      if (r < 0.55) {
        if (!p.ws) offlineEdits++;
        p.edit({ t: "param", track: who, i: Math.floor(rnd() * NPARAMS), v: rnd() });
      } else if (r < 0.8) p.catchUp();
      else if (r < 0.9) { if (p.ws) { p.drop(); drops++; } }
      else if (!p.ws) { if (rnd() < 0.5) await tick(); await p.open(); }   // back inside the grace, or past it
    }
    for (const p of pages) if (!p.ws) await p.open();
    for (const p of pages) p.catchUp();
    for (const p of pages) p.catchUp();
    expect(drops).toBeGreaterThan(5);
    expect(offlineEdits).toBeGreaterThan(5);
    // the World's own groove: a fresh page's snapshot
    const fresh = new Page(room, `fuzzfresh${seed}`.padEnd(16, "0"));
    await fresh.open();
    fresh.catchUp();
    for (const [i, p] of pages.entries()) expect({ page: i, groove: p.groove }).toEqual({ page: i, groove: fresh.groove });
  });
}
