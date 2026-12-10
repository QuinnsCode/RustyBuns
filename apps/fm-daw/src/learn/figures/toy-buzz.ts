// Explore toy `toy-buzz` (#7421, "Make a speaker buzz"): a speaker cut in half: a magnet, a coil of wire on a tube
// that sits in the magnet's gap, and the cone glued to the tube. A steady push through the coil makes it a magnet too,
// so it shoves the cone out and holds it there: one click, then silence. A swinging push shoves it out and pulls it in
// over and over, and the cone pushes the air into waves of sound. Pitch sets how many swings a second. Play makes the
// sound (a buzz at the pitch picked, or for a steady push one click in and one out), starting only on the click, at a
// peak of 0.2 (LEVEL of the toy sound's 0.3). The cone's swing on screen is slowed right down and the note says so. Presets: data-kind="steady|swing"
// (default swing), data-hz (60 to 600, default 110).
import { choice, dataNumber, dataPick, ELECTRON, HOLE, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import { glide, say, toneWave, toyFrame, toyHeight, toySound } from "./toy-kit.ts";

export const LO = 60, HI = 600, LEVEL = 0.2 / 0.3;
/** A speaker's buzz at `hz`: a sawtooth's overtones (each 1/k) with the harsh top taken off by a gentle low-pass at
 *  1200 Hz, up to 6 kHz. These are its sizes for `toneWave`, which scales the wave so it peaks at 1. */
export const buzzSizes = (hz: number) => [0, ...Array.from({ length: Math.max(1, Math.floor(6000 / hz)) }, (_, i) => 1 / (i + 1) / Math.sqrt(1 + (((i + 1) * hz) / 1200) ** 4))];

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let swing = (dataPick(el, "kind", ["steady", "swing"] as const) ?? "swing") === "swing";
  let hz = dataNumber(el, "hz", LO, HI) ?? 110;
  const pal = palette();
  // the picture's swing: slowed to a few a second, still faster for a higher pitch; out = where the cone is (0 to 1)
  let phase = opts.still ? Math.PI / 2 : 0, out = swing && !opts.still ? 0 : 1, rings = 0;
  const shown = () => 0.6 + (hz / HI) * 3;

  const { f, redraw } = toyFrame(el, {
    name: "A speaker cut in half: a magnet, a coil and a cone, pushed steadily or swinging",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => {
      phase += 2 * Math.PI * shown() * dt;
      const want = swing ? Math.sin(phase) : 1;
      out += (want - out) * Math.min(1, dt * 20);
      if (swing) rings += shown() * dt;
    },
    draw: ({ ctx: g, w, h }) => {
      const cy = h * 0.5, mx = w * 0.1, mw = Math.min(w * 0.16, 90), mh = h * 0.5, travel = Math.min(w, h) * 0.035;
      const cx = mx + mw + 14 + out * travel, coneW = Math.min(w * 0.22, 140), coneH = h * 0.36;
      // the magnet: two halves with the gap the coil sits in
      g.fillStyle = pal.line;
      g.beginPath(); g.roundRect(mx, cy - mh / 2, mw, mh / 2 - 10, 6); g.fill();
      g.beginPath(); g.roundRect(mx, cy + 10, mw, mh / 2 - 10, 6); g.fill();
      say(g, "magnet", mx + mw / 2, cy - mh / 2 - 12, { color: pal.text });
      // the coil: wire wound on a tube, glued to the cone; gold while the push is one way, teal while it's the other
      const push = swing ? Math.sin(phase) : 1, wire = push >= 0 ? HOLE : ELECTRON;
      g.fillStyle = pal.panel; g.fillRect(cx - mw * 0.7, cy - 8, mw * 0.7 + 6, 16);
      g.strokeStyle = wire; g.lineWidth = 2;
      for (let i = 0; i < 7; i++) { const x = cx - mw * 0.65 + i * (mw * 0.6 / 6); g.beginPath(); g.moveTo(x, cy - 9); g.lineTo(x + 4, cy + 9); g.stroke(); }
      say(g, "coil", cx - mw * 0.35, cy + 24, { px: 12, color: pal.text });
      // the cone, opening to the right
      g.fillStyle = pal.panel; g.strokeStyle = pal.soft; g.lineWidth = 2;
      g.beginPath(); g.moveTo(cx, cy - 10); g.lineTo(cx + coneW, cy - coneH); g.lineTo(cx + coneW, cy + coneH); g.lineTo(cx, cy + 10); g.closePath(); g.fill(); g.stroke();
      say(g, "cone", cx + coneW * 0.55, cy, { color: pal.text });
      // sound: rings of pushed air moving away while the cone swings
      if (swing) {
        g.strokeStyle = pal.soft; g.lineWidth = 2;
        const x0 = mx + mw + 14 + coneW + travel + 10, room = w - x0 - 10, gap = Math.max(18, room / 4);
        for (let d = (rings % 1) * gap; d < room; d += gap) {
          g.globalAlpha = 1 - d / room;
          g.beginPath(); g.arc(x0 + d - coneH, cy, coneH, -0.5, 0.5); g.stroke();
        }
        g.globalAlpha = 1;
      }
      say(g, swing ? "swinging push: the cone goes out and in" : "steady push: the cone goes out and stays", w / 2, h - 16, { px: 12, color: pal.soft });
    },
  });
  legendItem(f, HOLE, "line", "push one way through the coil");
  legendItem(f, ELECTRON, "line", "push the other way");
  const read = () => setReadout(f, [["Push", swing ? "swinging" : "steady"], ["Pitch", swing ? `${Math.round(hz)} swings a second` : "none: no swing"]]);
  // ---- hear it ----
  let osc: OscillatorNode | null = null;
  // reduced motion: no frames run, so a change shows the cone where it settles (pushed out)
  const settle = () => { if (opts.still) out = 1; };
  // a new push fades the sound playing out
  choice(f, "Push", [{ id: "steady", words: "Steady" }, { id: "swing", words: "Swinging" }], swing ? "swing" : "steady", (id) => { swing = id === "swing"; sound.stop(); settle(); read(); redraw(); });
  slider(f, { label: "Pitch", min: LO, max: HI, step: 10, value: hz, show: (v) => `${Math.round(v)} a second`, onInput: (v) => {
    hz = v; settle(); read(); redraw();
    const ctx = sound.live(); if (ctx && osc) glide(ctx, osc.frequency, hz);
  } });
  const sound = toySound(f, "Play it", (ctx, outNode, done) => {
    const t = ctx.currentTime, g = ctx.createGain();
    g.gain.value = LEVEL;
    g.connect(outNode);
    let src: AudioScheduledSourceNode;
    if (swing) {
      // a buzz of about a second and a half that fades out by itself
      const o = ctx.createOscillator();
      o.setPeriodicWave(toneWave(ctx, buzzSizes(hz)));
      o.frequency.value = hz;
      g.gain.setValueAtTime(LEVEL, t + 1.5);
      g.gain.setTargetAtTime(0, t + 1.5, 0.04);
      o.connect(g);
      osc = o;
      src = o;
    } else {
      // a steady push held for a second: the speaker clicks as the cone goes out, and again as it comes back
      const sr = ctx.sampleRate, buf = ctx.createBuffer(1, Math.round(sr * 1.2), sr), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = i > sr * 0.05 && i < sr * 1.05 ? 1 : 0;
      const b = ctx.createBufferSource();
      b.buffer = buf;
      b.connect(g);
      src = b;
    }
    src.onended = done;
    src.start(t);
    // a node may only be told when to stop after it is told when to start: the other way round throws
    if (swing) src.stop(t + 1.8);
    return () => { src.onended = null; src.stop(); src.disconnect(); g.disconnect(); if (osc === src) osc = null; };
  });
  note(f, "Not to scale, and slowed right down: at a pitch of 110 the real cone moves out and in 110 times a second, only a few millimetres each way.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
