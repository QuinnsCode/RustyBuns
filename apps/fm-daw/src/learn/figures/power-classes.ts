// The power-amp-classes lesson's wonder (#7358): one sine wave, and the output devices that carry it to an 8 Ω speaker
// in class A, B, AB and D, with a meter of the power the speaker gets against the power turned to heat. The amp is an
// ideal 100 W into 8 Ω stage (40 V peak), so the meter is the textbook limit. Canvas 2D.
// Start it on a class with data-class="A" | "B" | "AB" | "D" on the figure's host.
import { efficiency, halves, stageOut, stagePower, type AmpClass } from "./amp-maths.ts";
import { choice, dataPick, figureCanvas, figureFrame, font, frameLoop, legendItem, palette, setReadout, slider, type Canvas } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";

const V_FULL = 40, OHMS = 8;
const CLASSES = ["A", "B", "AB", "D"] as const satisfies readonly AmpClass[];
const SAYS: Record<AmpClass, string> = {
  A: "Class A: one device, always on. Its current (the band) idles at half its most and swings with the volume. At best 25 % with a resistor feeding it.",
  B: "Class B: two devices, a half each. A notch where they hand over. At best 78.5 %.",
  AB: "Class AB: a small idle current keeps both just on. No notch.",
  D: "Class D: switches, fully on or off. The share of time on follows the wave: near half when quiet, wide and narrow when loud. A filter smooths them.",
};
/** Pulses per cycle drawn (a real class D stage switches near 400 kHz, thousands of times a 100 Hz cycle). */
const PULSES = 14;

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "An output stage carrying a sine wave to a speaker, class by class, with a meter of power out against heat");
  const pal = palette();
  let kind: AmpClass = dataPick(el, "class", CLASSES) ?? "B", level = 0.05, t = 0.2;
  legendItem(f, pal.hole, "band", "top device: the positive half (clay)");
  legendItem(f, pal.electron, "band", "bottom device: the negative half (teal)");
  legendItem(f, pal.text, "line", "voltage at the speaker");
  legendItem(f, pal.soft, "dash", "the wave asked for");

  const draw = ({ ctx, w, h }: Canvas) => {
    const narrow = w < 560, plotH = narrow ? h * 0.66 : h, plotW = narrow ? w : w * 0.7;
    const x0 = 12, x1 = plotW - 12, mid = plotH * 0.5, amp = plotH * 0.36;
    ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = pal.line; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0, mid + 0.5); ctx.lineTo(x1, mid + 0.5); ctx.stroke();
    const peak = level * V_FULL, at = (i: number) => t + (i / 300) * 2; // two cycles across
    const wave = (p: number) => Math.sin(2 * Math.PI * p);
    const xOf = (i: number) => x0 + (i / 300) * (x1 - x0);
    // the devices' currents, as filled bands from the axis
    if (kind === "D") {
      for (let i = 0; i < 300; i++) {
        const p = at(i), tri = Math.abs(((p * PULSES) % 1) * 4 - 2) - 1, on = level * wave(p) > tri; // the duty swings with the volume: near 50 % when quiet
        ctx.fillStyle = on ? pal.hole : pal.electron;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(xOf(i), on ? mid - amp : mid, (x1 - x0) / 300 + 0.6, amp);
      }
      ctx.globalAlpha = 1;
    } else {
      for (const side of [0, 1] as const) {
        ctx.fillStyle = side === 0 ? pal.hole : pal.electron;
        ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.moveTo(x0, mid);
        for (let i = 0; i <= 300; i++) {
          const [top, bot] = kind === "A" ? [0, 0] : halves(kind, wave(at(i)) * peak, kind === "AB" ? 0.08 * peak + 0.02 : 0);
          const val = kind === "A" ? (side === 0 ? 0.5 + 0.5 * level * wave(at(i)) : 0) : side === 0 ? top / peak : -bot / peak;
          ctx.lineTo(xOf(i), mid - val * amp);
        }
        ctx.lineTo(x1, mid); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // the wave asked for, and what reaches the speaker (scaled to the peak asked for, so a notch shows at any level)
    ctx.setLineDash([5, 4]); ctx.strokeStyle = pal.soft; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let i = 0; i <= 300; i++) { const y = mid - wave(at(i)) * amp; i ? ctx.lineTo(xOf(i), y) : ctx.moveTo(xOf(i), y); }
    ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = pal.text; ctx.lineWidth = 2.5; ctx.beginPath();
    for (let i = 0; i <= 300; i++) {
      const y = mid - (stageOut(kind, wave(at(i)) * peak) / peak) * amp;
      i ? ctx.lineTo(xOf(i), y) : ctx.moveTo(xOf(i), y);
    }
    ctx.stroke();
    font(ctx, 12, 600); ctx.fillStyle = pal.soft; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(`${peak.toFixed(peak < 10 ? 2 : 1)} V peak asked for`, x0, 6);
    if (kind === "B" && peak < 6) { ctx.fillStyle = pal.text; ctx.fillText("the notch: under 0.65 V neither device is on", x0, plotH - 20); }

    // the meter: power to the speaker against heat, on one scale to 400 W (class A's draw)
    const p = stagePower(kind, level, V_FULL, OHMS), mx0 = narrow ? 16 : plotW + 10, mx1 = w - 16;
    const my0 = narrow ? plotH + 16 : 30, my1 = h - 22, rows: [string, number, string][] = [["speaker", p.out, pal.text], ["heat", p.heat, pal.hole]];
    const scale = (wt: number) => Math.min(1, Math.sqrt(wt / 400)); // square-root scale so a few watts still show
    font(ctx, 12, 600);
    rows.forEach(([name, wt, color], r) => {
      const y = my0 + r * ((my1 - my0) / 2), bh = Math.min(22, (my1 - my0) / 2 - 22);
      ctx.fillStyle = pal.soft; ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillText(`${name} ${wt < 10 ? wt.toFixed(2) : Math.round(wt)} W`, mx0, y);
      ctx.fillStyle = pal.panel; ctx.fillRect(mx0, y + 18, mx1 - mx0, bh);
      ctx.fillStyle = color; ctx.fillRect(mx0, y + 18, (mx1 - mx0) * scale(wt), bh);
    });
    ctx.fillStyle = pal.soft; font(ctx, 11); ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText("bar length: √(W / 400 W)", mx0, h - 4);
  };
  const { redraw } = figureCanvas(f, "A sine wave carried by an amplifier's output devices, and a meter of watts to the speaker and watts of heat", (w) => (w < 560 ? w * 1.05 : w * 0.42), draw);
  const say = document.createElement("p");
  say.className = "lf-note";
  f.pic.after(say);
  const w = (x: number) => `${x.toFixed(x < 10 ? 2 : 1)} W`;
  const show = () => {
    const p = stagePower(kind, level, V_FULL, OHMS);
    say.textContent = SAYS[kind];
    setReadout(f, [["class", kind], ["to the speaker", w(p.out)], ["from the supply", w(p.supply)], ["heat", w(p.heat)], ["efficiency", `${(efficiency(p) * 100).toFixed(1)} %`]]);
    redraw();
  };
  choice(f, "Class", CLASSES.map((id) => ({ id, words: id })), kind, (id) => { kind = id; show(); });
  slider(f, { label: "Volume", min: 1, max: 100, step: 1, value: level * 100, show: (v) => `${(100 * (v / 100) ** 2).toFixed(v < 32 ? 2 : 1)} W`, onInput: (v) => { level = v / 100; show(); } });
  const note = document.createElement("p");
  note.className = "lf-note";
  note.textContent = "An ideal 100 W stage into 8 Ω (40 V peak, rails ±40 V). Turn the volume down in class B to see the notch grow. The meter leaves the notch out; class D's losses here are illustrative.";
  f.controls.append(note);
  show();
  frameLoop(f, still, (dt) => { t = (t + dt * 0.25) % 1; redraw(); });
  return f.dispose;
};
