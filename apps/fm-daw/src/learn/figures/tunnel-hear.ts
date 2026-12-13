// Figure `tunnel-hear` (#7509, Tour page "Quantum, honestly."): quantum tunnelling, seen and heard. An electron with
// 1 eV of energy meets a wall it can't climb: a barrier `height` eV higher than the electron, `width` nm thick. The
// chance it comes out the far side is the textbook answer for a square barrier (`through`, below), worked out exactly:
// T = 1 / (1 + V₀² sinh²(κa) / (4E(V₀ − E))), with κ = √(2m(V₀ − E)) / ħ. Its wave (drawn as how big it is, not its
// wiggle) shrinks exponentially inside the wall, and what is left on the far side is the chance of getting through.
// Electrons are fired at the wall a few a second on the picture: each one goes through or bounces back, rolled on
// that chance. Tap Listen and 400 electrons a second hit the wall: every one that gets through is a click, like a
// radiation counter's. A few tenths of a nanometre more wall and the clicks thin from a crackle to almost nothing.
// That steep fall is why the Zener effect needs a junction only a few nm thick, and why a chip's thinnest layers leak.
//
// Presets, as data attributes on the element: data-width (nm, 0.1 to 2, default 0.3), data-height (eV above the
// electron, 0.2 to 5, default 1.12, silicon's gap). data-state reads back "<width> <height> <chance>".
import { dataNumber, ELECTRON, HOLE, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import { sciText } from "./physics-maths.ts";
import { say, seeded, toyFrame, toyHeight, toySound } from "./toy-kit.ts";

/** The electron's energy, eV. */
export const ENERGY = 1;
/** κ per √eV, nm⁻¹: √(2·mₑ·1 eV) / ħ. */
const KAPPA = 5.1231;
/** Electrons a second at the wall while you listen, and on the picture. */
export const SENT = 400;
const SHOWN = 5;
/** nm of open space drawn each side of the wall. */
const SIDE = 2;
const W_LO = 0.1, W_HI = 2, H_LO = 0.2, H_HI = 5;

/** The chance an electron of ENERGY eV gets through a square barrier `height` eV above it and `width` nm thick. */
export function through(width: number, height: number): number {
  const v0 = ENERGY + height, k = KAPPA * Math.sqrt(height) * width;
  const s = Math.sinh(k);
  return 1 / (1 + (v0 * v0 * s * s) / (4 * ENERGY * height));
}

/** A chance as a person says it: "about 1 in 7", "1 in 12,000", or "almost every one". */
export function oneIn(t: number): string {
  if (t > 0.9) return "almost every one";
  const n = 1 / t;
  if (n < 10) return `about 1 in ${n.toFixed(1).replace(/\.0$/, "")}`;
  if (n < 1e6) return `1 in ${Math.round(n).toLocaleString("en")}`;
  return `1 in ${sciText(n)}`;
}

type Dot = { x: number; dir: 1 | -1; pass: boolean; age: number };

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let width = dataNumber(el, "width", W_LO, W_HI) ?? 0.3;
  let height = dataNumber(el, "height", H_LO, H_HI) ?? 1.12;
  let chance = through(width, height);
  const pal = palette(), rnd = seeded(11);
  // dots: x in nm from the wall's front face; they start 3 nm out and fly at the wall
  const dots: Dot[] = [];
  let sent = 0, passed = 0, wait = 0, phase = 0;
  const SPEED = 1.6; // nm a second on the picture: slowed by far more than the note says

  const { f, redraw } = toyFrame(el, {
    name: "An electron wave meeting a barrier it can't climb, and the part of it that comes out the far side",
    still: opts.still,
    height: (w) => Math.min(toyHeight(w), 320),
    tick: (dt) => {
      phase += dt;
      wait -= dt;
      if (wait <= 0) {
        wait += 1 / SHOWN;
        sent++;
        dots.push({ x: -SIDE, dir: 1, pass: rnd() < chance, age: 0 });
      }
      for (const d of dots) {
        d.age += dt;
        d.x += d.dir * SPEED * dt * 2;
        if (d.dir === 1 && d.x >= 0 && !d.pass) { d.dir = -1; d.x = 0; }
        if (d.dir === 1 && d.pass && d.x >= 0 && d.x < width) { d.x = width; passed++; }
      }
      for (let i = dots.length - 1; i >= 0; i--) { const d = dots[i]!; if (d.x < -SIDE - 0.2 || d.x > width + SIDE + 0.2) dots.splice(i, 1); }
    },
    draw: ({ ctx: g, w, h }) => {
      const padX = 16, span = 2 * SIDE + width, x = (nm: number) => padX + ((nm + SIDE) / span) * (w - 2 * padX);
      const base = h * 0.8, top = h * 0.2;
      // the wall always reaches the top; the electron's energy sits at its true share of the wall's height, and the wave
      // (its size, not an energy) stays under the wall's top so it never reads as going over
      const wallTop = top, eLine = base - (ENERGY / (ENERGY + height)) * (base - top), amp = (eLine - wallTop) * 0.85;
      // the wall: its height in energy, its thickness in nm
      g.fillStyle = HOLE; g.globalAlpha = 0.22;
      g.fillRect(x(0), wallTop, x(width) - x(0), base - wallTop);
      g.globalAlpha = 1; g.strokeStyle = HOLE; g.lineWidth = 2;
      g.strokeRect(x(0), wallTop, x(width) - x(0), base - wallTop);
      // the electron's energy, a line it can't climb over
      g.setLineDash([5, 5]); g.strokeStyle = pal.soft; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(padX, eLine); g.lineTo(w - padX, eLine); g.stroke(); g.setLineDash([]);
      say(g, "electron's energy", padX + 4, eLine + 12, { px: 11, color: pal.soft, align: "left" });
      say(g, `${width.toFixed(2)} nm`, (x(0) + x(width)) / 2, base + 14, { px: 12, color: pal.text });
      say(g, `${height.toFixed(2)} eV higher`, (x(0) + x(width)) / 2, wallTop - 10, { px: 12, color: pal.text });
      // the wave's size: 1 coming in, shrinking exponentially inside the wall, √T coming out (with its wiggle under it)
      const outAmp = Math.sqrt(chance), kIn = 2 * Math.PI / 0.9;
      const size = (nm: number) => (nm < 0 ? 1 : nm > width ? outAmp : Math.exp(Math.log(outAmp) * (nm / width)));
      g.strokeStyle = ELECTRON; g.lineWidth = 2;
      g.beginPath();
      for (let px = padX; px <= w - padX; px += 2) {
        const nm = ((px - padX) / (w - 2 * padX)) * span - SIDE, s = size(nm);
        const wig = nm >= 0 && nm <= width ? 1 : Math.cos(kIn * nm - phase * 6);
        const y = eLine - amp * s * (0.5 + 0.5 * wig);
        if (px === padX) g.moveTo(px, y); else g.lineTo(px, y);
      }
      g.stroke();
      // the electrons: teal on their way, faded once they bounce back
      for (const d of dots) {
        g.globalAlpha = d.dir === -1 ? 0.4 : 1;
        g.fillStyle = ELECTRON;
        g.beginPath(); g.arc(x(d.x), base - 6, 5, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      say(g, `${passed} of ${sent} through`, w - padX, h - 12, { px: 12, color: pal.text, align: "right" });
    },
  });
  legendItem(f, ELECTRON, "line", "the electron's wave: how big it is here");
  legendItem(f, HOLE, "box", "the barrier: higher than the electron can climb");
  note(f, "Slowed right down, and five electrons a second instead of billions.");

  const clicksPer = () => SENT * chance;
  const read = () => {
    setReadout(f, [["Barrier ", `${width.toFixed(2)} nm, ${height.toFixed(2)} eV`], ["Gets through ", oneIn(chance)], ["Clicks ", `${clicksPer() < 1 ? clicksPer().toFixed(2) : Math.round(clicksPer())} a second of ${SENT}`]]);
    el.dataset.state = `${width.toFixed(2)} ${height.toFixed(2)} ${chance.toPrecision(3)}`;
    sound.quiet(clicksPer() < 0.2);
  };
  // ---- hear it: each electron through is one click ----
  const sound = toySound(f, "Listen", (ctx, out) => {
    const len = Math.round(ctx.sampleRate * 0.004), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0), r = seeded(3);
    for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.exp(-i / (len / 5));
    const soft = ctx.createBiquadFilter();
    soft.type = "lowpass"; soft.frequency.value = 3500;
    soft.connect(out);
    let ahead = ctx.currentTime + 0.05;
    const fill = () => {
      const until = ctx.currentTime + 0.15;
      // a Poisson stream: the gap to the next click is exponential, at clicksPer() a second
      while (ahead < until) {
        const rate = clicksPer();
        if (rate < 1e-3) { ahead = until; break; }
        ahead += -Math.log(1 - Math.random()) / rate;
        if (ahead >= until + 1) break;
        const s = ctx.createBufferSource();
        s.buffer = buf; s.connect(soft); s.start(Math.max(ahead, ctx.currentTime));
      }
    };
    fill();
    const id = setInterval(fill, 50);
    return () => { clearInterval(id); soft.disconnect(); };
  });
  const change = () => { chance = through(width, height); read(); redraw(); };
  slider(f, { label: "Barrier thickness", min: W_LO, max: W_HI, step: 0.05, value: width, show: (v) => `${v.toFixed(2)} nm`, onInput: (v) => { width = v; change(); } });
  slider(f, { label: "Barrier height", min: H_LO, max: H_HI, step: 0.02, value: height, show: (v) => `${v.toFixed(2)} eV`, onInput: (v) => { height = v; change(); } });
  read();
  return () => f.dispose();
}
