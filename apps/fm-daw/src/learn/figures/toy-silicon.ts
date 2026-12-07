// Explore toy `toy-silicon` (#7361, "Silicon, the in-between stuff"): a flat picture of silicon, every atom joined to
// four neighbours by bonds of two shared electrons (teal). Pure and very cold, no electron is loose; warm it and a few
// bonds shake loose, each freeing an electron and leaving a hole (a clay ring). Swap in phosphorus: it brings a fifth
// electron that no bond needs, which wanders off once the silicon is warm (the atom left behind is a + ion): N type.
// Swap in boron: it brings only three, so one bond is short an electron, a hole that hops from bond to bond as
// neighbours fill it (the boron is left a − ion): P type. Flat, not to scale, and far more swapped atoms than a real
// chip: the picture says so. Presets: data-mix="pure|phosphorus|boron" (default pure), data-warm="0|1|2" (default 1).
import { choice, dataNumber, dataPick, ELECTRON, HOLE, legendItem, LOOK, note, palette, ring, setReadout, slider } from "./figure-ui.ts";
import { say, seeded, toyFrame, toyHeight } from "./toy-kit.ts";

const MIXES = ["pure", "phosphorus", "boron"] as const;
type Mix = (typeof MIXES)[number];
const WARM = ["Very cold, −250 °C", "Room, 20 °C", "Hot, 150 °C"] as const;
/** Bonds shaken loose by heat in the picture (far more than in real silicon). */
const PAIRS = [0, 1, 3] as const;

type Mover = { x: number; y: number; vx: number; vy: number };

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let mix: Mix = dataPick(el, "mix", MIXES) ?? "pure";
  let warm = Math.round(dataNumber(el, "warm", 0, 2) ?? 1);
  const pal = palette(), rnd = seeded(23);
  const cols = 6, rows = 4;
  // bonds between neighbours, as pairs of atom indexes
  const bonds: [number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    if (c < cols - 1) bonds.push([i, i + 1]);
    if (r < rows - 1) bonds.push([i, i + cols]);
  }
  const next = (b: number) => {
    const [a, z] = bonds[b]!, near = bonds.flatMap((o, k) => (k !== b && (o.includes(a) || o.includes(z)) ? [k] : []));
    return near[Math.floor(rnd() * near.length)] ?? b;
  };
  const dopants = [cols + 1, 2 * cols + cols - 2];
  const bondOf = (atom: number) => bonds.findIndex(([a]) => a === atom);
  // three loose pairs at most from heat, plus one carrier for each dopant
  const mover = (): Mover => ({ x: rnd(), y: rnd(), vx: rnd() - 0.5, vy: rnd() - 0.5 });
  const heat = [5, 14, 25].map((b) => ({ hole: b, e: mover() }));
  const spare = dopants.map((d) => ({ hole: bondOf(d), e: mover() }));
  let hop = 0, sec0 = 0;
  const pairs = () => (mix === "pure" ? PAIRS[warm]! : warm === 2 ? 1 : 0);
  const loose = () => mix !== "pure" && warm > 0;

  const wander = (p: Mover, dt: number) => {
    p.x += p.vx * 0.3 * dt; p.y += p.vy * 0.3 * dt;
    if (p.x < 0.03 || p.x > 0.97) { p.vx = -p.vx; p.x = Math.min(0.97, Math.max(0.03, p.x)); }
    if (p.y < 0.05 || p.y > 0.95) { p.vy = -p.vy; p.y = Math.min(0.95, Math.max(0.05, p.y)); }
  };

  const { f, redraw } = toyFrame(el, {
    name: "Silicon atoms joined by bonds, pure or with phosphorus or boron swapped in",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => {
      sec0 += dt;
      for (const h of heat) wander(h.e, dt);
      for (const s of spare) wander(s.e, dt);
      hop += dt;
      if (hop > 0.7) {
        hop = 0;
        for (const h of heat) h.hole = next(h.hole);
        if (mix === "boron" && loose()) for (const s of spare) s.hole = next(s.hole);
      }
    },
    draw: ({ ctx: g, w, h }) => {
      const x0 = w * 0.08, x1 = w * 0.92, y0 = h * 0.08, y1 = h * 0.82, bw = x1 - x0, bh = y1 - y0;
      const at = (i: number): [number, number] => [x0 + (((i % cols) + 0.5) * bw) / cols, y0 + ((Math.floor(i / cols) + 0.5) * bh) / rows];
      g.fillStyle = pal.bg;
      g.beginPath(); g.roundRect(x0, y0, bw, bh, 10); g.fill();
      // where electrons are missing from a bond: heat's holes, and boron's
      const missing = new Set<number>(heat.slice(0, pairs()).map((p) => p.hole));
      if (mix === "boron") for (const s of spare) missing.add(s.hole);
      let j = 0;
      bonds.forEach(([a, z], b) => {
        const [ax, ay] = at(a), [zx, zy] = at(z);
        g.strokeStyle = pal.line; g.lineWidth = 2;
        g.beginPath(); g.moveTo(ax, ay); g.lineTo(zx, zy); g.stroke();
        const p1: [number, number] = [(ax * 2 + zx) / 3, (ay * 2 + zy) / 3], p2: [number, number] = [(ax + zx * 2) / 3, (ay + zy * 2) / 3];
        const wob = () => (opts.still ? 0 : Math.sin(sec0 * 8 + j++ * 1.7) * 1.2);
        if (missing.has(b)) ring(g, p1[0], p1[1], 4.5, HOLE); else { g.fillStyle = ELECTRON; g.beginPath(); g.arc(p1[0] + wob(), p1[1] + wob(), 3, 0, 6.283); g.fill(); }
        g.fillStyle = ELECTRON; g.beginPath(); g.arc(p2[0] + wob(), p2[1] + wob(), 3, 0, 6.283); g.fill();
      });
      for (let i = 0; i < cols * rows; i++) {
        const [x, y] = at(i), d = mix !== "pure" && dopants.includes(i);
        // a dopant is named in full, so no letter P sits beside "P type" (that is boron)
        const name = d ? (mix === "phosphorus" ? "phos." : "boron") : "Si", r = d ? 16 : 12;
        g.fillStyle = d ? LOOK.silk : LOOK.dim;
        g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill();
        if (d) { g.strokeStyle = HOLE; g.lineWidth = 2; g.stroke(); }
        say(g, name, x, y + 1, { px: d ? 9 : 11, weight: 700, color: pal.bg });
        // the ion's charge once its carrier has gone
        if (d && (mix === "phosphorus" ? loose() : spare[dopants.indexOf(i)]?.hole !== bondOf(i))) {
          const plus = mix === "phosphorus";
          g.fillStyle = plus ? HOLE : ELECTRON;
          g.beginPath(); g.arc(x + 13, y - 13, 7, 0, 6.283); g.fill();
          say(g, plus ? "+" : "−", x + 13, y - 12, { px: 12, weight: 700, color: pal.bg });
        }
      }
      g.fillStyle = ELECTRON;
      for (const p of heat.slice(0, pairs())) { g.beginPath(); g.arc(x0 + p.e.x * bw, y0 + p.e.y * bh, 4.2, 0, 6.283); g.fill(); }
      if (mix === "phosphorus") for (let k = 0; k < spare.length; k++) {
        const s = spare[k]!;
        let ex = x0 + s.e.x * bw, ey = y0 + s.e.y * bh;
        // very cold, the spare electron stays close to its phosphorus atom
        // (it keeps that spot, so when it warms up it wanders off from where it is)
        if (!loose()) { const [px, py] = at(dopants[k]!), a = opts.still ? 0.8 : sec0 * 3 + k; ex = px + Math.cos(a) * 24; ey = py + Math.sin(a) * 24; s.e.x = (ex - x0) / bw; s.e.y = (ey - y0) / bh; }
        g.beginPath(); g.arc(ex, ey, 4.2, 0, 6.283); g.fill();
      }
      const words = mix === "pure" ? (pairs() ? "heat shook a few bonds loose" : "every electron held in a bond") : mix === "phosphorus" ? (loose() ? "N type: spare electrons wander" : "too cold: each spare stays home") : loose() ? "P type: holes wander" : "too cold: each hole stays home";
      say(g, words, w / 2, y1 + (h - y1) / 2, { px: 13, color: pal.soft });
    },
  });
  legendItem(f, ELECTRON, "dot", "electron");
  legendItem(f, HOLE, "ring", "hole (an electron missing)");
  legendItem(f, HOLE, "plus", "+ badge: a phosphorus atom that gave its spare electron away");
  legendItem(f, ELECTRON, "minus", "− badge: a boron atom that took in an electron to fill its bond");
  const read = () => {
    // too cold to wander: each boron's hole goes back to its own bond
    if (!loose()) spare.forEach((s, k) => { s.hole = bondOf(dopants[k]!); });
    const e = pairs() + (mix === "phosphorus" && loose() ? spare.length : 0), holes = pairs() + (mix === "boron" ? spare.length : 0);
    setReadout(f, [["Kind", mix === "pure" ? "pure" : mix === "phosphorus" ? "N type" : "P type"], ["Free electrons", String(e)], ["Holes", String(holes)]]);
  };
  choice(f, "Mix in", MIXES.map((id) => ({ id, words: id === "pure" ? "Nothing" : id[0]!.toUpperCase() + id.slice(1) })), mix, (id) => { mix = id; read(); redraw(); });
  slider(f, { label: "Warmth", min: 0, max: 2, step: 1, value: warm, show: (v) => WARM[v] ?? "", onInput: (v) => { warm = v; read(); redraw(); } });
  note(f, "Flat and not to scale: real silicon is a 3D crystal, warm pure silicon has only about one loose electron for every few million million atoms, and a real chip swaps far fewer atoms than this.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
