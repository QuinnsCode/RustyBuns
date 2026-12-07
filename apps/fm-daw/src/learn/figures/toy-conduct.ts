// Explore toy `toy-conduct` (#7361, "Metal lets it through, plastic doesn't"): a block of stuff between a battery's
// two ends. Copper: each atom has let go of an outer electron, so a crowd of free electrons (teal) roams between the
// atoms (clay, each now a + ion), and with the battery on they all drift toward its + end. Plastic: long chains of
// atoms, every electron held in a bond along a chain, so the battery moves none of them. Silicon sits in between: its
// electrons are in bonds too, but a few shake loose, each leaving a hole (a clay ring), so a trickle flows. Flat and not
// to scale, and the picture says so. Preset: data-stuff="copper|silicon|plastic" (default copper), data-on="0|1".
import { choice, dataPick, ELECTRON, HOLE, legendItem, LOOK, note, palette, ring, setReadout } from "./figure-ui.ts";
import { say, seeded, toyFrame, toyHeight } from "./toy-kit.ts";

const STUFF = ["copper", "silicon", "plastic"] as const;
type Stuff = (typeof STUFF)[number];
const FLOW: Record<Stuff, string> = { copper: "lots", silicon: "a trickle", plastic: "almost none" };

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let stuff: Stuff = dataPick(el, "stuff", STUFF) ?? "copper";
  let on = (dataPick(el, "on", ["0", "1"] as const) ?? "1") === "1";
  const pal = palette(), rnd = seeded(5);
  // positions are fractions of the block, so they survive a resize
  const free = Array.from({ length: 160 }, () => ({ x: rnd(), y: rnd(), vx: rnd() - 0.5, vy: rnd() - 0.5 }));
  const loose = Array.from({ length: 2 }, () => ({ x: rnd(), y: 0.25 + rnd() * 0.5, vx: rnd() - 0.5, vy: rnd() - 0.5 }));
  const holes = [{ c: 3, r: 1 }, { c: 1, r: 2 }];
  let hop = 0;

  const { f, redraw } = toyFrame(el, {
    name: "Copper, silicon or plastic between the two ends of a battery",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => {
      const drift = on ? 0.12 : 0;
      const move = (p: { x: number; y: number; vx: number; vy: number }, speed: number) => {
        p.x += (p.vx * speed + drift) * dt;
        p.y += p.vy * speed * dt;
        if (p.y < 0.04 || p.y > 0.96) { p.vy = -p.vy; p.y = Math.min(0.96, Math.max(0.04, p.y)); }
        // battery on: one goes out at the + end as the battery pushes another in at the − end; off: they bounce
        if (on) p.x = ((p.x % 1) + 1) % 1;
        else if (p.x < 0.02 || p.x > 0.98) { p.vx = -p.vx; p.x = Math.min(0.98, Math.max(0.02, p.x)); }
      };
      for (const p of free) move(p, 0.5);
      for (const p of loose) move(p, 0.35);
      hop += dt;
      if (hop > 0.9) {
        hop = 0;
        // a neighbour's electron drops into the hole, so the hole moves: toward − with the battery on
        for (const hl of holes) hl.c = on ? (hl.c + 6) % 7 : Math.max(0, Math.min(6, hl.c + (rnd() < 0.5 ? -1 : 1)));
      }
    },
    draw: ({ ctx: g, w, h }, sec) => {
      const x0 = w * 0.12, x1 = w * 0.88, y0 = h * 0.12, y1 = h * 0.8, bw = x1 - x0, bh = y1 - y0;
      g.fillStyle = pal.bg;
      g.beginPath(); g.roundRect(x0, y0, bw, bh, 10); g.fill();
      // the battery's ends
      g.fillStyle = on ? ELECTRON : pal.line; g.fillRect(x0 - 16, y0, 8, bh);
      g.fillStyle = on ? HOLE : pal.line; g.fillRect(x1 + 8, y0, 8, bh);
      say(g, "−", x0 - 12, y0 - 12, { px: 18, weight: 700, color: pal.text });
      say(g, "+", x1 + 12, y0 - 12, { px: 18, weight: 700, color: pal.text });
      const jig = (i: number) => (opts.still ? 0 : Math.sin(sec * 9 + i * 1.3) * 1.5);
      if (stuff === "copper") {
        const cols = Math.max(5, Math.round(bw / 52)), rows = Math.max(3, Math.round(bh / 52));
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const x = x0 + ((c + 0.5) * bw) / cols, y = y0 + ((r + 0.5) * bh) / rows;
          g.fillStyle = HOLE; g.beginPath(); g.arc(x, y, 9, 0, 6.283); g.fill();
          say(g, "+", x, y + 1, { px: 13, weight: 700, color: pal.bg });
        }
        g.fillStyle = ELECTRON;
        for (const p of free.slice(0, cols * rows)) { g.beginPath(); g.arc(x0 + p.x * bw, y0 + p.y * bh, 3.6, 0, 6.283); g.fill(); }
      } else if (stuff === "silicon") {
        const cols = 8, rows = 4, at = (c: number, r: number): [number, number] => [x0 + ((c + 0.5) * bw) / cols, y0 + ((r + 0.5) * bh) / rows];
        g.strokeStyle = pal.line; g.lineWidth = 2;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const [x, y] = at(c, r);
          if (c < cols - 1) { const [nx] = at(c + 1, r); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, y); g.stroke(); }
          if (r < rows - 1) { const [, ny] = at(c, r + 1); g.beginPath(); g.moveTo(x, y); g.lineTo(x, ny); g.stroke(); }
        }
        // two electrons on every bond, across and down, but where a hole sits one is missing
        let i = 0;
        for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols; c++) {
          const [x, y] = at(c, r), [, ny] = at(c, r + 1), my = (y + ny) / 2;
          g.fillStyle = ELECTRON;
          g.beginPath(); g.arc(x + jig(i++), my - 5, 3, 0, 6.283); g.fill();
          g.beginPath(); g.arc(x + jig(i++), my + 5, 3, 0, 6.283); g.fill();
        }
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols - 1; c++) {
          const [x, y] = at(c, r), [nx] = at(c + 1, r), mx = (x + nx) / 2;
          const hole = holes.some((hl) => hl.c === c && hl.r === r);
          if (hole) ring(g, mx - 5, y, 4.5, HOLE); else { g.fillStyle = ELECTRON; g.beginPath(); g.arc(mx - 5, y + jig(i++), 3, 0, 6.283); g.fill(); }
          g.fillStyle = ELECTRON; g.beginPath(); g.arc(mx + 5, y + jig(i++), 3, 0, 6.283); g.fill();
        }
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const [x, y] = at(c, r);
          g.fillStyle = LOOK.dim; g.beginPath(); g.arc(x, y, 11, 0, 6.283); g.fill();
          say(g, "Si", x, y + 1, { px: 11, weight: 700, color: pal.bg });
        }
        g.fillStyle = ELECTRON;
        for (const p of loose) { g.beginPath(); g.arc(x0 + p.x * bw, y0 + p.y * bh, 4, 0, 6.283); g.fill(); }
      } else {
        // long chains of atoms, each electron held in a bond along its chain
        const rows = 4, n = Math.max(7, Math.round(bw / 34));
        let i = 0;
        for (let r = 0; r < rows; r++) {
          const pts = Array.from({ length: n }, (_, k): [number, number] => [x0 + 14 + (k * (bw - 28)) / (n - 1), y0 + ((r + 0.5) * bh) / rows + (k % 2 ? 9 : -9)]);
          g.strokeStyle = pal.line; g.lineWidth = 2;
          g.beginPath(); pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
          for (let k = 0; k < n - 1; k++) {
            const [ax, ay] = pts[k]!, [bx, by] = pts[k + 1]!;
            g.fillStyle = ELECTRON;
            g.beginPath(); g.arc((ax * 2 + bx) / 3, (ay * 2 + by) / 3 + jig(i++), 2.6, 0, 6.283); g.fill();
            g.beginPath(); g.arc((ax + bx * 2) / 3, (ay + by * 2) / 3 + jig(i++), 2.6, 0, 6.283); g.fill();
          }
          for (const [x, y] of pts) { g.fillStyle = LOOK.dim; g.beginPath(); g.arc(x, y, 6, 0, 6.283); g.fill(); }
        }
      }
      const words = stuff === "copper" ? "free electrons drift toward +" : stuff === "silicon" ? "a few loose ones: a trickle" : "every electron held: no flow";
      say(g, on ? words : "battery off: nothing pushes", w / 2, y1 + (h - y1) / 2, { px: 13, color: pal.soft });
    },
  });
  // the legend names only what this stuff shows
  const keys = () => {
    f.legend.replaceChildren();
    legendItem(f, ELECTRON, "dot", "electron (− charge)");
    if (stuff === "copper") legendItem(f, HOLE, "dot", "copper atom short one electron (+)");
    if (stuff === "silicon") legendItem(f, HOLE, "ring", "hole (a missing electron)");
    if (stuff !== "copper") legendItem(f, LOOK.dim, "dot", stuff === "silicon" ? "silicon atom" : "atom in a chain");
  };
  const read = () => setReadout(f, [["Stuff", stuff[0]!.toUpperCase() + stuff.slice(1)], ["Flow", on ? FLOW[stuff] : "none: battery off"]]);
  choice(f, "Stuff", STUFF.map((id) => ({ id, words: id[0]!.toUpperCase() + id.slice(1) })), stuff, (id) => { stuff = id; keys(); read(); redraw(); });
  choice(f, "Battery", [{ id: "0", words: "Off" }, { id: "1", words: "On" }], on ? "1" : "0", (id) => { on = id === "1"; read(); redraw(); });
  note(f, "Flat and not to scale: real atoms sit in 3D, packed far closer, and pure silicon has far fewer loose electrons than this.");
  keys();
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
