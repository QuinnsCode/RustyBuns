// Figure `mix-faders` (the "What a mix is" lesson): four faders on the desk's demo song. Each strip's bar is the part's
// level as it plays; the band under them is each part's share of the mix as the ear weighs it. Presets start you from a
// mix with one thing wrong with it.
import type { MountFigure } from "./index.ts";
import { choice, font, legendItem, note, slider } from "./figure-ui.ts";
import { COLOR, levelAt, mixBench, signed } from "./mix-bench.ts";
import { dbOf, gainOf, loudness, measure, mixdown, PARTS, type PartId } from "./mix-maths.ts";

const STARTS = [
  { id: "song", words: "The song's own mix", db: { drums: 0, bass: 0, keys: 0, pad: 0 } },
  { id: "buried", words: "Drums buried", db: { drums: -15, bass: 0, keys: 3, pad: 6 } },
  { id: "keys", words: "Keys out in front", db: { drums: -6, bass: -9, keys: 6, pad: -9 } },
] as const satisfies readonly { id: string; words: string; db: Record<PartId, number> }[];
const LO = -36, HI = 6;

export const mount: MountFigure = (el, opts) => {
  const db: Record<PartId, number> = { ...STARTS[0].db };
  const gain = (id: PartId) => (db[id] <= LO ? 0 : gainOf(db[id]));
  const share = (power: Record<PartId, Float64Array>) => {
    const p = PARTS.map(({ id }) => 10 ** (loudness(power[id]) / 10) * gain(id) ** 2), all = p.reduce((a, b) => a + b, 0);
    return p.map((x) => (all ? x / all : 0));
  };
  const b = mixBench(el, opts, {
    name: "Four faders on a song: each part's level, and its share of the mix", play: "Play the mix",
    height: (w) => Math.max(270, Math.min(360, w * 0.46)),
    mix: ({ stems }) => mixdown(stems, Object.fromEntries(PARTS.filter(({ id }) => db[id] > LO).map(({ id }) => [id, { db: db[id] }]))),
    read: (_, m) => { const { peak, rms } = measure(m); return [["Mix peak", peak < -90 ? "silent" : `${peak.toFixed(1)} dBFS`], ["Mix average", rms < -90 ? "silent" : `${rms.toFixed(1)} dBFS`]]; },
    draw: ({ ctx, w, h }, { stems, power }, _, at) => {
      const top = 34, foot = h - 74, col = w / 4, y = (d: number) => foot - ((Math.max(LO, d) - LO) / (HI - LO)) * (foot - top);
      ctx.textBaseline = "alphabetic";
      PARTS.forEach(({ id, words }, i) => {
        const x = col * (i + 0.5), g = gain(id);
        font(ctx, 14, 700); ctx.fillStyle = b.pal.text; ctx.textAlign = "center"; ctx.fillText(words, x, 20);
        ctx.fillStyle = b.pal.line; ctx.fillRect(x - 3, top, 6, foot - top);
        ctx.fillRect(x - 16, y(0), 32, 1);
        // the part's own level beside its fader, moving while it plays, its loudest moment when it doesn't
        let pk = 0;
        if (at === null) for (let t = 0; t < 1; t += 0.01) pk = Math.max(pk, levelAt(stems[id], t, g)); else pk = levelAt(stems[id], at, g);
        const lit = y(Math.min(HI, dbOf(pk)));
        ctx.globalAlpha = 0.75; ctx.fillStyle = COLOR[id]; ctx.fillRect(x + 20, lit, 10, foot - lit); ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.roundRect(x - 17, y(db[id]) - 9, 34, 18, 5); ctx.fillStyle = COLOR[id]; ctx.fill();
        ctx.fillStyle = "#111315"; ctx.fillRect(x - 12, y(db[id]) - 1, 24, 2);
      });
      const s = share(power), x0 = 10, wide = w - 20;
      font(ctx, 12, 600); ctx.fillStyle = b.pal.soft; ctx.textAlign = "left"; ctx.fillText("Share of the mix, as an ear weighs it", x0, h - 46);
      let x = x0;
      s.forEach((v, i) => {
        const { id } = PARTS[i]!, pw = v * wide;
        ctx.fillStyle = COLOR[id]; ctx.fillRect(x, h - 38, Math.max(0, pw - 1), 26);
        if (pw > 40) { font(ctx, 12, 700); ctx.fillStyle = "#111315"; ctx.textAlign = "center"; ctx.fillText(`${Math.round(v * 100)}%`, x + pw / 2, h - 20); }
        x += pw;
      });
    },
  });
  for (const { id, words } of PARTS) legendItem(b.f, COLOR[id], "band", words);
  const rows = new Map<PartId, HTMLInputElement>();
  choice(b.f, "Start from", STARTS, "song", (id) => {
    const to = STARTS.find((s) => s.id === id)!.db;
    for (const [part, input] of rows) { input.value = String(to[part]); input.dispatchEvent(new Event("input")); }
  });
  for (const { id, words } of PARTS) rows.set(id, slider(b.f, { label: words, min: LO, max: HI, step: 1, value: db[id], show: (v) => (v <= LO ? "off" : signed(v, 0)), onInput: (v) => { db[id] = v; b.again(); } }));
  note(b.f, "The song is QDAW's own demo beat, played part by part by the desk's engine. 0 dB is where the song has each part.");
  return b.dispose;
};
