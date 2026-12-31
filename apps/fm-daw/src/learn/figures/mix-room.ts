// Figure `mix-room` (the "Reverb and depth" lesson): the song in a room you set. Each part's reverb send moves it back
// from you on a plan of the room; under it, how each part's reverb dies away, with the gap before it starts.
import type { MountFigure } from "./index.ts";
import { dot, font, gridX, gridY, legendItem, note, slider, SPARK, type Plot } from "./figure-ui.ts";
import { COLOR, mixBench, partWords, signed } from "./mix-bench.ts";
import { farOff, mixdown, RATE, roomed, tailDb, under, type Mix } from "./mix-maths.ts";

const SENT = ["drums", "keys", "pad"] as const;
type Sent = (typeof SENT)[number];
const NONE = -30, TOP = 6, SPAN = 4;

export const mount: MountFigure = (el, opts) => {
  const send: Record<Sent, number> = { drums: NONE, keys: NONE, pad: NONE }, wet = new Map<string, Mix>();
  let decay = 1.5, late = 0, beat = 0.5;
  const b = mixBench(el, opts, {
    name: "The band in a room: the more reverb a part has, the further back it stands", play: "Play the mix",
    height: (w) => (w < 600 ? 500 : Math.min(340, w * 0.42)),
    mix: ({ stems }) => {
      beat = stems.drums.length / 2 / RATE / 8;
      let m = mixdown(stems, { drums: { db: 0 }, bass: { db: 0 }, keys: { db: 0 }, pad: { db: 0 } });
      for (const id of SENT) {
        if (send[id] <= NONE) continue;
        const key = `${id} ${decay}`;
        let w = wet.get(key);
        // one room a part is kept: the last decay it was asked for
        if (!w) { for (const old of wet.keys()) if (old.startsWith(id)) wet.delete(old); w = roomed(stems[id], decay); wet.set(key, w); }
        m = under(m, w, send[id], late);
      }
      return m;
    },
    read: () => {
      const back = SENT.reduce((a, id) => (send[id] > send[a] ? id : a));
      return [["Furthest back", send[back] <= NONE ? "nobody: all dry, right in front of you" : `${partWords(back)}, at ${farOff(send[back]).toFixed(2)} × the even distance`],
        ["Reverb after one beat", `${signed(tailDb(beat, decay))}`], ["Gap before it", `${late} ms, ${(late * 0.343).toFixed(1)} m of extra path`]];
    },
    draw: (c) => {
      const { ctx } = c, tall = c.w < 600, side = tall ? 220 : c.h - 34, room: Plot = { x0: 10, y0: 24, x1: tall ? c.w - 10 : 10 + side * 1.15, y1: 24 + side };
      const tail: Plot = tall ? { x0: 40, y0: room.y1 + 30, x1: c.w - 10, y1: c.h - 24 } : { x0: room.x1 + 56, y0: 24, x1: c.w - 10, y1: c.h - 24 };
      const say = (words: string, x: number, y: number, align: CanvasTextAlign = "center", weight = 400) => { font(ctx, 12, weight); ctx.fillStyle = weight > 400 ? b.pal.soft : b.pal.text; ctx.textAlign = align; ctx.textBaseline = "alphabetic"; ctx.fillText(words, x, y); };
      say("The room from above", room.x0, room.y0 - 7, "left", 600);
      ctx.fillStyle = b.pal.line; ctx.globalAlpha = 0.35; ctx.fillRect(room.x0, room.y0, room.x1 - room.x0, room.y1 - room.y0); ctx.globalAlpha = 1;
      const you = [(room.x0 + room.x1) / 2, room.y1 - 26] as const, reach = room.y1 - room.y0 - 48, near = 70;
      const away = (db: number) => near + ((Math.max(NONE, db) - NONE) / (TOP - NONE)) * (reach - near);
      ctx.save(); ctx.beginPath(); ctx.rect(room.x0, room.y0, room.x1 - room.x0, room.y1 - room.y0); ctx.clip();
      ctx.strokeStyle = SPARK; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.arc(you[0], you[1], away(0), Math.PI, 2 * Math.PI); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
      dot(ctx, you[0], you[1], 6, b.pal.text); say("you", you[0], you[1] + 20);
      // a part keeps its bearing until that would take it through a side wall
      const widest = (room.x1 - room.x0) / 2 - 24;
      const stand = (words: string, color: string, db: number, bearing: number) => { const far = away(db), angle = Math.sign(bearing) * Math.min(Math.abs(bearing), Math.asin(Math.min(1, widest / far))), x = you[0] + far * Math.sin(angle), y = you[1] - far * Math.cos(angle); dot(ctx, x, y, 9, color); say(words, x, y - 14); };
      stand("Bass", COLOR.bass, NONE, 0.95);
      SENT.forEach((id, i) => stand(partWords(id), COLOR[id], send[id], [0.25, -0.4, -1.05][i]!));

      const x = (s: number) => tail.x0 + (s / SPAN) * (tail.x1 - tail.x0), y = (db: number) => tail.y0 + ((TOP - db) / (TOP + 60)) * (tail.y1 - tail.y0);
      say("Reverb after a hit (dB against the dry sound)", tail.x0, tail.y0 - 7, "left", 600);
      for (const s of [0, 1, 2, 3, 4]) gridX(c, tail, b.pal, x(s), `${s} s`);
      for (const d of [0, -20, -40, -60]) gridY(c, tail, b.pal, y(d), String(d).replace("-", "−"), d === 0);
      ctx.save(); ctx.beginPath(); ctx.rect(tail.x0, tail.y0, tail.x1 - tail.x0, tail.y1 - tail.y0); ctx.clip();
      ctx.fillStyle = b.pal.soft; for (let s = beat; s < SPAN; s += beat) ctx.fillRect(x(s), tail.y1 - 6, 1.5, 6);
      for (const id of SENT) {
        if (send[id] <= NONE) continue;
        const from = late / 1000;
        ctx.strokeStyle = COLOR[id]; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x(from), y(-60)); ctx.lineTo(x(from), y(send[id])); ctx.lineTo(x(from + SPAN), y(send[id] + tailDb(SPAN, decay))); ctx.stroke();
      }
      ctx.restore();
      if (SENT.every((id) => send[id] <= NONE)) say("No reverb yet: turn a part's reverb up.", (tail.x0 + tail.x1) / 2, (tail.y0 + tail.y1) / 2);
    },
  });
  for (const id of ["drums", "bass", "keys", "pad"] as const) legendItem(b.f, COLOR[id], "dot", partWords(id).toLowerCase());
  legendItem(b.f, SPARK, "dash", "the even distance: reverb as loud as the part");
  for (const id of SENT) slider(b.f, { label: `${partWords(id)} reverb`, min: NONE, max: TOP, step: 1, value: send[id], show: (v) => (v <= NONE ? "none" : signed(v, 0)), onInput: (v) => { send[id] = v; b.again(); } });
  slider(b.f, { label: "Decay (RT60)", min: 0.3, max: 4, step: 0.1, value: decay, show: (v) => `${v.toFixed(1)} s`, onInput: (v) => { decay = v; b.again(); } });
  slider(b.f, { label: "Pre-delay", min: 0, max: 100, step: 5, value: late, show: (v) => `${v} ms`, onInput: (v) => { late = v; b.again(); } });
  note(b.f, "The small marks under the tail are beats. This room is the lesson's own, so that you can set its decay and its gap. The desk's reverb, Space, sets both for you.");
  return b.dispose;
};
