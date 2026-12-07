// Figure `ground-loop` (#7358): a guitar amp and a mixing desk, each on its own wall socket and each with its chassis
// on that socket's safety earth, joined by a signal cable whose shield ties the two chassis together. That is two
// ground paths between the boxes, so a loop: it lights up, and a mains-frequency current (50 or 60 Hz, slowed down to
// be seen) runs round it. Its drop on the shield, V = I·R, adds to the signal: the scope under the boxes shows the
// guitar wave with the hum on it, and the readout says how far below the signal it is. Break the loop the safe ways
// (a DI box's ground lift, an isolating transformer, both boxes on one outlet strip) and the hum drops. The mains
// safety earth is drawn whole in every case, because it stays whole.
//
// The numbers are a teaching model, stated in the lesson: the shield is 0.1 Ω, the guitar 100 mV peak, the loop
// closed through about 1 Ω, so a lift's 1 kΩ (as in Q Amp's stage line, src/circuit/stage.ts) cuts the current about
// a thousand times. An isolating transformer leaves no copper path for the loop current through the shield (we take
// ten thousand times less, through its small winding capacitance), and one strip leaves a loop with almost nothing to
// drive it (we take a hundred times less).
//
// Presets, as data attributes: data-mains="50|60", data-ma (loop current, 0 to 50), data-fix="none|lift|transformer|strip".
import { humVolts } from "./circuit-maths.ts";
import { dbVolts } from "./ee-maths.ts";
import { si } from "./figure-maths.ts";
import { choice, dataNumber, dataPick, dot, figureCanvas, figureFrame, font, frameLoop, legendItem, note, palette, setReadout, slider, type Canvas } from "./figure-ui.ts";

const SHIELD = 0.1, SIGNAL = 0.1, NOTE = 196;
/** The hum alone is drawn this many times bigger, so a 1 mV hum can be seen next to a 100 mV guitar. */
const ZOOM = 20;
const MAINS = ["50", "60"] as const;
type Mains = (typeof MAINS)[number];
const FIXES = ["none", "lift", "transformer", "strip"] as const;
type Fix = (typeof FIXES)[number];
/** How much each safe fix cuts the loop current through the shield (the teaching model above). */
const CUT: Record<Fix, number> = { none: 1, lift: 1e-3, transformer: 1e-4, strip: 1e-2 };
const SOUNDS = ["hum", "buzz"] as const;
type Sound = (typeof SOUNDS)[number];

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let mains: Mains = dataPick(el, "mains", MAINS) ?? "50";
  let ma = dataNumber(el, "ma", 0, 50) ?? 10;
  let fix: Fix = dataPick(el, "fix", FIXES) ?? "none";
  let sound: Sound = "hum";
  // plain (an Explore page): no part values or millivolts, and no loop-current slider; the picture and the fixes stay
  const plain = el.dataset.plain === "1";
  const pal = palette();
  const f = figureFrame(el, "A ground loop between an amp and a desk, and the hum it puts on the signal");
  let t = opts.still ? 0.3 : 0;
  const amps = () => (ma / 1000) * CUT[fix];
  const hum = () => humVolts(amps(), SHIELD);
  const hz = () => Number(mains);
  /** Mains hum, or buzz: the rectifiers' and dimmers' harmonics on top, at `s` seconds. A sine of peak 1 for hum. */
  const humWave = (s: number) => {
    const w = 2 * Math.PI * hz() * s;
    if (sound === "hum") return Math.sin(w);
    return 0.45 * Math.sin(w) + 0.35 * Math.sin(2 * w) + 0.25 * Math.sin(3 * w + 0.4) + 0.2 * Math.sin(4 * w) + 0.15 * Math.sin(6 * w + 1) + 0.12 * Math.sin(8 * w);
  };
  const guitar = (s: number) => {
    const w = 2 * Math.PI * NOTE * s;
    return (Math.sin(w) + 0.4 * Math.sin(2 * w + 0.6) + 0.2 * Math.sin(3 * w + 1.1)) / 1.45;
  };

  // narrow (a phone): the loop's caption is too wide to sit between the mains leads, so it gets two lines of its own
  // under the safety earth, and the canvas grows by them
  const narrow = (w: number) => w < 446, CAPTION_ROOM = 40;
  const { redraw } = figureCanvas(f, "Two boxes, the loop between them, and a scope", (w) => Math.round(Math.min(540, Math.max(400, w * 0.8))) + (narrow(w) ? CAPTION_ROOM : 0), (c) => draw(c));

  function draw(c: Canvas) {
    const { ctx } = c;
    const room = narrow(c.w) ? CAPTION_ROOM : 0, base = Math.round((c.h - room) * 0.56), top = base + room, bw = Math.min(130, c.w * 0.3), bh = 54;
    const ax = 16, bx = c.w - 16 - bw, by = 30;
    const live = fix !== "transformer" && fix !== "lift";
    // a lift or a transformer leaves no copper path round the loop, so nothing is drawn running round it
    const lit = live && amps() > 1e-5;
    // the wall sockets' earths: two sockets, joined through the building's wiring (one strip: one socket)
    const ey = base - 30, wallA = ax + bw / 2, wallB = fix === "strip" ? ax + bw / 2 + 44 : bx + bw / 2;
    // the loop: amp chassis → shield → desk chassis → desk's earth → the building → amp's earth
    const loop: [number, number][] = [[ax + bw, by + bh / 2], [bx, by + bh / 2], [bx + bw / 2, by + bh], [wallB, ey], [wallA, ey], [ax + bw / 2, by + bh]];
    if (lit) {
      ctx.strokeStyle = pal.hole;
      ctx.globalAlpha = 0.18 + 0.6 * Math.min(1, amps() / 0.02);
      ctx.lineWidth = 10;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(...loop[0]!);
      for (const pt of loop.slice(1)) ctx.lineTo(...pt);
      ctx.closePath();
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // the boxes
    const box = (x: number, name: string) => {
      ctx.fillStyle = pal.panel;
      ctx.strokeStyle = pal.text;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x, by, bw, bh, 8);
      ctx.fill();
      ctx.stroke();
      font(ctx, 13, 600);
      // a box name keeps clear of the box's sides, where the loop's dots run
      if (ctx.measureText(name).width > bw - 20) font(ctx, 12, 600);
      ctx.fillStyle = pal.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(name, x + bw / 2, by + bh / 2);
    };
    box(ax, "Guitar amp");
    box(bx, "Mixing desk");
    // the signal cable: the core, and the shield round it
    const cy = by + bh / 2;
    ctx.strokeStyle = pal.soft;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(ax + bw, cy); ctx.lineTo(bx, cy); ctx.stroke();
    ctx.strokeStyle = pal.bg;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ax + bw, cy); ctx.lineTo(bx, cy); ctx.stroke();
    font(ctx, 11);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(plain ? (bx - ax - bw > 170 ? "signal cable and its shield" : "shield") : bx - ax - bw > 170 ? `signal cable, shield ${SHIELD} Ω` : `shield ${SHIELD} Ω`, (ax + bw + bx) / 2, cy - 6);
    // where the loop is broken (on the signal side only)
    if (!live) {
      const mx = fix === "lift" ? bx - 14 : (ax + bw + bx) / 2, tx = fix === "lift" ? bx - 4 : mx;
      ctx.fillStyle = pal.bg;
      ctx.fillRect(mx - 6, cy - 6, 12, 12);
      ctx.fillStyle = pal.text;
      ctx.textBaseline = "top";
      font(ctx, 11, 600);
      ctx.textAlign = fix === "lift" ? "right" : "center";
      ctx.fillText(fix === "lift" ? "ground lift: shield open here" : "isolating transformer", tx, cy + 8);
      if (fix === "transformer") {
        ctx.strokeStyle = pal.text;
        ctx.lineWidth = 1.5;
        for (const dx of [-4, 4]) { ctx.beginPath(); ctx.arc(mx + dx, cy, 5, 0, Math.PI * 2); ctx.stroke(); }
      }
    }
    // the mains leads and the safety earth, always whole
    ctx.strokeStyle = pal.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax + bw / 2, by + bh); ctx.lineTo(wallA, ey);
    ctx.moveTo(bx + bw / 2, by + bh); ctx.lineTo(wallB, ey);
    ctx.stroke();
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.moveTo(wallA, ey); ctx.lineTo(wallB, ey); ctx.stroke();
    ctx.setLineDash([]);
    for (const x of [wallA, wallB]) {
      ctx.fillStyle = pal.text;
      ctx.fillRect(x - 7, ey - 2, 14, 4);
    }
    font(ctx, 11);
    ctx.fillStyle = pal.soft;
    ctx.textBaseline = "bottom";
    ctx.textAlign = "left";
    ctx.fillText("mains lead", ax + bw / 2 + 8, by + bh + 18);
    // one strip: the desk's lead runs down and to the left, so its name sits to the right of it
    ctx.textAlign = fix === "strip" ? "left" : "right";
    ctx.fillText("mains lead", fix === "strip" ? Math.min(bx + bw / 2 + 8, c.w - 6 - ctx.measureText("mains lead").width) : bx + bw / 2 - 8, by + bh + 18);
    // what the loop is, in the middle of it
    font(ctx, 13, 600);
    ctx.fillStyle = lit ? pal.text : pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const say = !live ? ["Loop broken on the signal side:", "almost no current round it"]
      : fix === "strip" ? ["Still a loop, but both earths meet", "at one point: almost nothing drives it"]
      : ["Two ground paths, one loop:", "the shield and the mains earth"];
    if (room) {
      // under the safety earth's own words, clear of every wire
      ctx.fillText(say[0]!, c.w / 2, ey + 32);
      ctx.fillText(say[1]!, c.w / 2, ey + 50);
    } else if (fix === "strip") {
      // the desk's lead crosses the middle on its way to the one strip: the words go in the corner it leaves empty
      ctx.textAlign = "right";
      ctx.fillText(say[0]!, c.w - 16, ey - 34);
      ctx.fillText(say[1]!, c.w - 16, ey - 16);
    } else {
      ctx.fillText(say[0]!, c.w / 2, (cy + ey) / 2 - 9);
      ctx.fillText(say[1]!, c.w / 2, (cy + ey) / 2 + 9);
    }
    font(ctx, 11);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(fix === "strip" ? "one outlet strip: both earths meet at one point" : "mains safety earth, through the building (never cut it)", c.w / 2, ey + 6);
    // the loop current, going round one way then the other at the mains frequency (slowed: one swing in 2 s)
    if (lit) {
      const lens = loop.map((pt, i) => { const nx = loop[(i + 1) % loop.length]!; return Math.hypot(nx[0] - pt[0], nx[1] - pt[1]); });
      const total = lens.reduce((a, b) => a + b, 0);
      const swing = Math.sin(Math.PI * t) * 0.08;
      for (let k = 0; k < 14; k++) {
        let d = (((k / 14 + swing) % 1) + 1) % 1 * total;
        for (const [i, len] of lens.entries()) {
          if (d <= len) { const a = loop[i]!, b = loop[(i + 1) % loop.length]!; dot(ctx, a[0] + ((b[0] - a[0]) * d) / len, a[1] + ((b[1] - a[1]) * d) / len, 3, pal.electron); break; }
          d -= len;
        }
      }
    }
    // the scope: the guitar with the hum on it, the hum's size drawn true to the guitar's
    const p = { x0: 50, x1: c.w - 14, y0: top + 10, y1: c.h - 30 };
    const mid = (p.y0 + p.y1) / 2, scale = ((p.y1 - p.y0) * 0.42) / (SIGNAL * 1.25);
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(p.x0, mid + 0.5); ctx.lineTo(p.x1, mid + 0.5); ctx.stroke();
    font(ctx, 11);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    if (!plain) {
      ctx.fillText("+100 mV", p.x0 - 4, mid - SIGNAL * scale);
      ctx.fillText("0", p.x0 - 4, mid);
      ctx.fillText("−100 mV", p.x0 - 4, mid + SIGNAL * scale);
    }
    const span = 0.05; // 50 ms on screen: two or three mains swings, ten guitar swings
    const trace = (fn: (s: number) => number, color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let n = 0; n <= 500; n++) {
        const s = (n / 500) * span + t * 0.002, x = p.x0 + (n / 500) * (p.x1 - p.x0), y = mid - fn(s) * scale;
        if (n === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    trace((s) => SIGNAL * guitar(s) + hum() * humWave(s), pal.text, 1.5);
    trace((s) => ZOOM * hum() * humWave(s), pal.hole, 2.5);
    font(ctx, 12, 600);
    ctx.fillStyle = pal.soft;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillText("the desk's input: 50 ms on the scope", (p.x0 + p.x1) / 2, c.h - 8);
  }

  const show = () => {
    const v = hum(), db = dbVolts(v / SIGNAL);
    setReadout(f, [["loop current", si(amps(), "A")], ["hum V = I·R", si(v, "V")], ["below the guitar", Number.isFinite(db) ? `${Math.abs(db).toFixed(0)} dB` : "none"], ["mains", `${mains} Hz`]]);
  };

  legendItem(f, pal.electron, "dot", "loop current (electrons)");
  legendItem(f, pal.hole, "band", "the ground loop");
  legendItem(f, pal.text, "line", "guitar with hum, on the scope");
  legendItem(f, pal.hole, "line", `the hum alone, ${ZOOM} times bigger`);
  choice(f, "Mains", [{ id: "50", words: "50 Hz" }, { id: "60", words: "60 Hz" }], mains, (m) => { mains = m; show(); redraw(); });
  if (!plain) slider(f, { label: "Loop current", min: 0, max: 50, step: 1, value: ma, show: (v) => `${v} mA`, onInput: (v) => { ma = v; show(); redraw(); } });
  choice(f, "Break it", [{ id: "none", words: "Not broken" }, { id: "lift", words: "Ground lift" }, { id: "transformer", words: "Transformer" }, { id: "strip", words: "One strip" }], fix, (x) => { fix = x; show(); redraw(); });
  choice(f, "Sound", [{ id: "hum", words: "Hum" }, { id: "buzz", words: "Buzz" }], sound, (s) => { sound = s; redraw(); });
  // plain: the same safety words, without the example cut sizes
  if (plain) note(f, "Not to scale. Every fix here is on the signal side. The safety earth stays connected: it is what keeps a fault from making the metal live.");
  else note(f, "Every fix here is on the signal side. How much each cuts the loop current is an example value, not a law: ground lift ×1/1000 (10 mA gives −100 dB), transformer ×1/10 000 (−120 dB), one strip ×1/100 (−80 dB). The safety earth stays connected: it is what keeps a fault from making the metal live.");

  show();
  redraw();
  frameLoop(f, opts.still, (dt) => { t += dt; redraw(); });
  return f.dispose;
}
