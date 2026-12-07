// Figure `tone-bend` (the tone-stack lesson's wonder): the gain through one of Q Amp's heads' tone stacks, from 20 Hz
// to 20 kHz, bent by its real Bass, Mid and Treble knobs. The values are the head's own (packages/gear heads.ts, the
// tone board circuits/tone.tsx), and the curve is our solver's (pedal-maths.ts, `toneResponse`). The scoop, the
// lowest point between 100 Hz and 5 kHz, is marked; the dashed line is 0 dB, what went in. A dot sweeps the curve.
import { si } from "./figure-maths.ts";
import { ELECTRON, HOLE, axisNames, choice, dot, figureCanvas, figureFrame, frameLoop, gridX, gridY, legendItem, palette, plotArea, setReadout, slider, type Canvas } from "./figure-ui.ts";
import { logFreqs, scoop, toneOf, toneResponse, type ToneHead } from "./pedal-maths.ts";
import { F_TICKS, logX } from "./pedal-ui.ts";

const FREQS = logFreqs(72), SPOTS = [100, 1000, 5000], DB_LO = -36, DB_HI = 3;
const HEADS_SHOWN = [{ id: "brit", words: "Q Brit 3" }, { id: "triple", words: "Q Triple" }] as const;

export function mount(el: HTMLElement, { still }: { still: boolean }): () => void {
  const f = figureFrame(el, "A tone stack's gain from 20 Hz to 20 kHz, bent by its Bass, Mid and Treble knobs");
  const pal = palette();
  legendItem(f, HOLE, "line", "gain through the tone stack");
  legendItem(f, pal.soft, "dash", "0 dB: what went in");
  legendItem(f, ELECTRON, "dot", "the scoop: its lowest point, 100 Hz to 5 kHz");
  let head: ToneHead = "brit", knobs = { bass: 5, mid: 5, treble: 5 }, dbs = FREQS.map(() => 0), sweep = 0, pending = 0;
  const draw = (c: Canvas) => {
    const { ctx } = c, p = plotArea(c, { l: 50, r: 12, t: 14, b: 40 });
    const px = (fr: number) => logX(fr, 20, 20000, p.x0, p.x1), py = (d: number) => p.y0 + ((DB_HI - Math.min(DB_HI, Math.max(DB_LO, d))) / (DB_HI - DB_LO)) * (p.y1 - p.y0);
    for (const [fr, label] of F_TICKS) gridX(c, p, pal, px(fr), label);
    for (const d of [0, -6, -12, -18, -24, -30, -36]) gridY(c, p, pal, py(d), `${d}`);
    axisNames(c, p, pal, "frequency (Hz)", "gain (dB)");
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = pal.soft;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(p.x0, py(0)); ctx.lineTo(p.x1, py(0)); ctx.stroke();
    ctx.setLineDash([]);
    ctx.save();
    ctx.shadowColor = HOLE;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = HOLE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    FREQS.forEach((fr, i) => { i ? ctx.lineTo(px(fr), py(dbs[i]!)) : ctx.moveTo(px(fr), py(dbs[i]!)); });
    ctx.stroke();
    ctx.restore();
    const s = scoop(FREQS, dbs);
    dot(ctx, px(s.f), py(s.db), 6, ELECTRON);
    const k = Math.min(FREQS.length - 1, Math.floor(sweep));
    if (!still) dot(ctx, px(FREQS[k]!), py(dbs[k]!), 4, pal.text);
  };
  const { redraw } = figureCanvas(f, "The tone stack's gain against frequency, with its scoop marked", (w) => Math.max(260, Math.min(400, w * 0.55)), draw);
  const show = () => {
    // one solve for the curve and the three readouts
    const all = toneResponse(toneOf(head, knobs.bass, knobs.mid, knobs.treble), [...FREQS, ...SPOTS]);
    dbs = all.slice(0, FREQS.length);
    const s = scoop(FREQS, dbs), [lo, mid, hi] = all.slice(FREQS.length).map((d) => `${d.toFixed(1)} dB`);
    setReadout(f, [["Scoop", `${s.db.toFixed(1)} dB at ${si(s.f, "Hz", 2)}`], ["At 100 Hz", lo!], ["At 1 kHz", mid!], ["At 5 kHz", hi!]]);
    redraw();
  };
  // one solve (24 000 steps) and 75 Goertzel bins, about 9 ms on a laptop: at most one a frame while a knob is dragged
  const soon = () => { if (!pending) pending = requestAnimationFrame(() => { pending = 0; show(); }); };
  f.onDispose(() => cancelAnimationFrame(pending));
  choice(f, "Head", HEADS_SHOWN, head, (id) => { head = id; soon(); });
  for (const name of ["bass", "mid", "treble"] as const)
    slider(f, { label: name[0]!.toUpperCase() + name.slice(1), min: 0, max: 10, step: 0.5, value: knobs[name], show: (v) => v.toFixed(1), onInput: (v) => { knobs[name] = v; soon(); } });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "Q Brit 3: 470 pF treble cap, 22 nF bass and mid caps, a 33 kΩ slope resistor; 220 kΩ treble, 1 MΩ bass and 25 kΩ mid pots (bass and mid audio taper), into 1 MΩ. Q Triple has 500 pF, 100 nF and 47 nF caps. Simplification: driven from a source of 0 Ω; a real tube stage's few tens of kilohms change the curve a little.";
  f.controls.append(note);
  show();
  frameLoop(f, still, (step) => { const dt = Math.max(0, step); sweep = (sweep + dt * 14) % FREQS.length; redraw(); });
  return f.dispose;
}
