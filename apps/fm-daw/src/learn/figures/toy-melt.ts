// Explore toy `toy-melt` (#7361, "Join it with solder"): one through-hole joint cut in half: a part's leg through a
// copper-lined hole in the board, a pad round it, and a lump of solder beside it. Set the heat: the joint warms toward
// it over a second or two (first-order, like solder-joint.ts, a rough time and not a measured iron). Once it passes
// the solder's melting point the lump runs, wets the pad and the leg and climbs into a smooth cone round the leg; let
// it cool and the solder freezes in whatever shape it has reached: solid metal again, holding leg and pad together.
// Beside it, a thermometer with the points that matter. Presets as data attributes: data-heat (°C, 20 to 400, default
// 20), data-alloy="free|lead" (default free).
import { choice, dataNumber, dataPick, LOOK, legendItem, note, palette, setReadout, slider } from "./figure-ui.ts";
import { say, sayWrap, toyFrame, toyHeight } from "./toy-kit.ts";

const LO = 20, HI = 400;
const MELT = { free: 217, lead: 183 } as const;
const ALLOYS = ["free", "lead"] as const;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let heat = dataNumber(el, "heat", LO, HI) ?? LO;
  let alloy = dataPick(el, "alloy", ALLOYS) ?? "free";
  // the joint's temperature, and how far the solder has flowed (0 a lump, 1 a full cone)
  let temp = opts.still ? heat : LO, flow = opts.still && heat >= MELT[alloy] ? 1 : 0;
  const pal = palette();
  const molten = () => temp >= MELT[alloy];
  const state = () => (molten() ? "melted: it flows over the pad and round the leg" : flow < 0.03 ? "solid: a lump that joins nothing yet" : flow > 0.97 ? "solid again: metal joining leg and pad" : "cooled too soon: a lumpy joint");

  const { f, redraw } = toyFrame(el, {
    name: "A soldered joint cut in half, with a thermometer: heat it past the solder's melting point and the solder flows into a cone round the leg",
    still: opts.still,
    height: toyHeight,
    tick: (dt) => { temp += (heat - temp) * Math.min(1, dt * 1.2); if (molten()) flow = Math.min(1, flow + dt * 0.5); read(); },
    draw: ({ ctx: g, w, h }) => {
      // the joint, on the left
      const jw = w * 0.58, cx = jw / 2 + 6, surf = h * 0.52, core = h * 0.16, hole = Math.min(jw * 0.09, 22), padW = Math.min(jw * 0.2, 60), leg = hole * 0.55;
      g.fillStyle = LOOK.board; g.fillRect(14, surf, jw - 16, core);
      g.fillStyle = LOOK.sky; g.fillRect(cx - hole / 2, surf, hole, core);
      g.fillStyle = LOOK.top;
      g.fillRect(cx - hole / 2 - padW, surf - 4, padW, 4); g.fillRect(cx + hole / 2, surf - 4, padW, 4);
      g.fillRect(cx - hole / 2 - padW, surf + core, padW, 4); g.fillRect(cx + hole / 2, surf + core, padW, 4);
      g.fillRect(cx - hole / 2, surf, 3, core); g.fillRect(cx + hole / 2 - 3, surf, 3, core);
      // the solder: in the hole and in a cone as it flows, the lump shrinking as it goes
      const metal = molten() ? LOOK.silk : pal.soft, cone = h * 0.09 * flow;
      g.fillStyle = metal;
      if (flow > 0) {
        g.fillRect(cx - hole / 2 + 3, surf + core * (1 - flow), hole - 6, core * flow);
        const reach = (hole / 2 + padW) * (0.4 + 0.6 * flow);
        g.beginPath(); g.moveTo(cx - reach, surf - 4);
        g.quadraticCurveTo(cx - leg / 2 - 2, surf - 6, cx - leg / 2, surf - 4 - cone);
        g.lineTo(cx + leg / 2, surf - 4 - cone);
        g.quadraticCurveTo(cx + leg / 2 + 2, surf - 6, cx + reach, surf - 4);
        g.closePath(); g.fill();
      }
      const lump = Math.min(jw * 0.07, 20) * Math.sqrt(1 - flow);
      if (lump > 0.5) { g.beginPath(); g.arc(cx + hole / 2 + padW * 0.6, surf - 4 - lump * 0.85, lump, 0, 6.283); g.fill(); }
      // the leg, through the hole and out the top
      g.fillStyle = LOOK.dim; g.fillRect(cx - leg / 2, h * 0.12, leg, surf + core + 18 - h * 0.12);
      say(g, "leg", cx + leg / 2 + 8, h * 0.16, { px: 12, color: pal.text, align: "left" });
      say(g, "pad", cx - hole / 2 - padW / 2, surf + core + 16, { px: 12, color: pal.text });
      say(g, "board", 20, surf + core / 2, { px: 12, color: pal.text, align: "left" });
      say(g, `${Math.round(temp)} °C`, cx, h - 44, { px: 15, weight: 700, color: molten() ? LOOK.clayLit : pal.text });
      // the thermometer, on the right
      const tx = jw + 20, ty0 = h * 0.08, ty1 = h * 0.8, ty = (c: number) => ty1 - ((c - LO) / (HI - LO)) * (ty1 - ty0);
      g.fillStyle = pal.panel; g.strokeStyle = pal.line; g.lineWidth = 1;
      g.beginPath(); g.roundRect(tx - 6, ty0 - 4, 12, ty1 - ty0 + 8, 6); g.fill(); g.stroke();
      g.fillStyle = LOOK.clay; g.beginPath(); g.roundRect(tx - 3, ty(temp), 6, ty1 - ty(temp) + 2, 3); g.fill();
      const marks: [number, string][] = [[350, "iron tip: about"], [MELT[alloy], "solder melts"], [100, "water boils"]];
      for (const [c, words] of marks) {
        g.strokeStyle = pal.soft; g.beginPath(); g.moveTo(tx + 7, ty(c)); g.lineTo(tx + 14, ty(c)); g.stroke();
        sayWrap(g, `${words} ${c}\u00a0°C`, tx + 18, ty(c) + 4, w - tx - 22, { px: 11, color: c === MELT[alloy] ? LOOK.clayLit : pal.soft, align: "left" });
      }
      sayWrap(g, state(), w / 2, h - 8, w - 24, { px: 12, color: pal.soft });
    },
  });
  legendItem(f, LOOK.top, "band", "copper");
  legendItem(f, pal.soft, "band", "solid solder");
  legendItem(f, LOOK.silk, "band", "melted solder");
  const read = () => setReadout(f, [["Joint", `${Math.round(temp)} °C`], ["Solder", molten() ? "melted" : "solid"]]);
  slider(f, { label: "Heat", min: LO, max: HI, step: 10, value: heat, show: (v) => `${v} °C`, onInput: (v) => { heat = v; if (opts.still) { temp = v; if (molten()) flow = 1; } read(); redraw(); } });
  choice(f, "Solder", [{ id: "free", words: "Lead-free" }, { id: "lead", words: "Tin-lead" }], alloy, (id) => { alloy = id; if (opts.still && molten()) flow = 1; read(); redraw(); });
  note(f, "A real iron is hot enough to burn skin at once: only ever solder with an adult beside you. Not to scale: a real joint is a few millimetres across, and the times are rough. Lead-free solder melts at about 217 °C, tin-lead at 183 °C.");
  read();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
