// Figure `mix-small` (the "A finished mix on small speakers" lesson): the song on a big pair or on a phone, with its own
// bass or a round one that is nearly only low notes. Drive gives the round one harmonics, which the phone can play.
import type { MountFigure } from "./index.ts";
import { axisNames, choice, gridY, HOLE, legendItem, note, plotArea, slider } from "./figure-ui.ts";
import { COLOR, evened, freqGrid, freqX, hills, mixBench, powerDb, signed } from "./mix-bench.ts";
import { band, BANDS, curve, driven, leftOf, mixdown, onPhone, PHONE, roundBass, shaped, spectrum } from "./mix-maths.ts";
import { STRIP_SHAPE } from "../../room/desk.ts";

const MID = STRIP_SHAPE[1]!;

export const mount: MountFigure = (el, opts) => {
  let small = false, own = false, drive = 0, mid = 0, solo = false, deep: Float32Array<ArrayBuffer> | null = null, power: Float64Array | null = null, kept = 0;
  const phone = curve(PHONE);
  const b = mixBench(el, opts, {
    name: "The mix on big speakers and on a phone: what is left of the bass", play: "Play the mix",
    height: (w) => Math.max(270, Math.min(360, w * 0.46)),
    mix: ({ stems }) => {
      const played = driven(own ? stems.bass : deep ??= roundBass(stems.bass), drive), bass = Float32Array.from(shaped(played, [band(MID.kind, MID.f, mid, MID.q)]));
      power = spectrum(bass);
      kept = leftOf(power, phone);
      const m = mixdown({ ...stems, bass }, solo ? { bass: { db: 0 } } : { drums: { db: 0 }, bass: { db: 0 }, keys: { db: 0 }, pad: { db: 0 } });
      return small ? onPhone(m) : m;
    },
    read: () => [["The bass on a phone", `${signed(kept)} against the big pair`], ["", kept < -30 ? "It is gone." : kept < -15 ? "You can just follow it." : "You can hear its line."]],
    draw: (c) => {
      if (!power) return;
      const p = plotArea(c, { l: 50, r: 12, t: 14, b: 40 }), shape = evened(power, 1), top = Math.max(...shape.map(powerDb)) + 4, y = (db: number) => p.y0 + ((top - db) / 60) * (p.y1 - p.y0), x = freqX(p);
      freqGrid(c, p, b.pal);
      for (const d of [0, -20, -40, -60]) gridY(c, p, b.pal, p.y0 + (-d / 60) * (p.y1 - p.y0), String(d).replace("-", "−"));
      hills(c, p, (i) => powerDb(shape[i]!), y, { line: b.pal.soft, dash: [4, 4] });
      hills(c, p, (i) => powerDb(shape[i]!) + phone[i]!, y, { fill: COLOR.bass, line: COLOR.bass, alpha: 0.4 });
      const { ctx } = c;
      ctx.save(); ctx.beginPath(); ctx.rect(p.x0, p.y0, p.x1 - p.x0, p.y1 - p.y0); ctx.clip();
      ctx.strokeStyle = HOLE; ctx.lineWidth = 3; ctx.beginPath();
      BANDS.forEach((hz, i) => { const Y = p.y0 + (-phone[i]! / 60) * (p.y1 - p.y0); if (i) ctx.lineTo(x(hz), Y); else ctx.moveTo(x(hz), Y); });
      ctx.stroke(); ctx.restore();
      axisNames(c, p, b.pal, "frequency (Hz)", "level (dB)");
    },
  });
  legendItem(b.f, b.pal.soft, "dash", "the bass on the big pair");
  legendItem(b.f, COLOR.bass, "band", "the bass on the phone");
  legendItem(b.f, HOLE, "line", "what a phone's speaker lets through");
  choice(b.f, "Speakers", [{ id: "big", words: "Big pair" }, { id: "phone", words: "Phone" }] as const, "big", (id) => { small = id === "phone"; b.again(); });
  choice(b.f, "Bass", [{ id: "round", words: "Round" }, { id: "own", words: "The song's own" }] as const, "round", (id) => { own = id === "own"; b.again(); });
  slider(b.f, { label: "Bass drive", min: 0, max: 24, step: 1, value: 0, show: (v) => (v ? signed(v, 0) : "none"), onInput: (v) => { drive = v; b.again(); } });
  slider(b.f, { label: "Bass Mid (1 kHz)", min: -9, max: 9, step: 1, value: 0, show: (v) => signed(v, 0), onInput: (v) => { mid = v; b.again(); } });
  choice(b.f, "Hear", [{ id: "mix", words: "The mix" }, { id: "bass", words: "The bass alone" }] as const, "mix", (id) => { solo = id === "bass"; b.again(); });
  note(b.f, "The round bass is the song's own with everything above about 120 Hz filtered out. The phone is a rough one: one speaker, and little under 400 Hz.");
  return b.dispose;
};
