// "Where the bass builds up" in the room builder's sound panel (#7602): the room's modes as ticks on a log axis from
// 20 to 300 Hz (wall to wall in the accent, round a corner in grey), the stacks shaded, the gaps dashed under the
// axis, the Schroeder line where modes give way to reverb, then how loud the lowest 8 are at the picked seat.
// The maths is sound.ts `bass`; this only draws it.
import { esc } from "@rustybuns/util";
import { type Bass, MODE_HZ } from "./sound.ts";

const W = 310, L = 6, R = W - 6, AXIS = 52;
const x = (hz: number) => L + (R - L) * Math.log(Math.min(MODE_HZ[1], Math.max(MODE_HZ[0], hz)) / MODE_HZ[0]) / Math.log(MODE_HZ[1] / MODE_HZ[0]);
const px = (v: number) => v.toFixed(1);

/** The panel's section: chart, legend, seat bars and the one hint. `where` names the seat. */
export function bassView(b: Bass, where: string): string {
  const s = b.crossover, sx = x(s);
  const stacks = b.clusters.map((r) => `<rect class="stack" x="${px(x(r[0].hz) - 4)}" y="14" width="${px(x(r.at(-1)!.hz) - x(r[0].hz) + 8)}" height="${AXIS - 14}" rx="3"/>`);
  const gaps = b.gaps.map(([lo, hi]) => `<line class="gap" x1="${px(x(lo) + 3)}" x2="${px(x(hi) - 3)}" y1="${AXIS + 5}" y2="${AXIS + 5}"/>`);
  const ticks = b.modes.map((m) => `<line class="${m.kind === "axial" ? "ax" : "tan"}${m.hz > s ? " past" : ""}" x1="${px(x(m.hz))}" x2="${px(x(m.hz))}" y1="${m.kind === "axial" ? 16 : 32}" y2="${AXIS}"><title>${m.hz.toFixed(0)} Hz, ${m.n.join(" ")}</title></line>`);
  const labels = [20, 50, 100, 200].map((hz) => `<text x="${px(x(hz))}" y="${AXIS + 18}" text-anchor="${hz === 20 ? "start" : "middle"}">${hz}</text>`).join("") + `<text x="${R}" y="${AXIS + 18}" text-anchor="end">Hz</text>`;
  // The line, "modes" on its left and "reverb" on its right where each fits, and its pitch on the side with room.
  const hz = `${s > MODE_HZ[1] ? "over " : s < MODE_HZ[0] ? "under " : ""}${s.toFixed(0)} Hz`;
  const left = sx > 220 ? `modes · ${hz}` : sx > 60 ? "modes" : "", right = sx > 220 ? "" : `${hz} · reverb`;
  const schroeder = `<line class="schroeder" x1="${px(sx)}" x2="${px(sx)}" y1="2" y2="${AXIS}"/>
    ${left ? `<text class="schroeder" x="${px(sx - 4)}" y="10" text-anchor="end">${left}</text>` : ""}
    ${right ? `<text class="schroeder" x="${px(sx + 4)}" y="10" text-anchor="start">${right}</text>` : ""}`;
  return `<h2>Where the bass builds up</h2>
    <svg class="modes" data-modes="${b.modes.length}" viewBox="0 0 ${W} ${AXIS + 22}" role="img" aria-label="${b.modes.length} room modes from 20 to 300 Hz, modes give way to reverb at ${s.toFixed(0)} Hz">
      ${stacks.join("")}${gaps.join("")}${ticks.join("")}
      <line class="axis" x1="${L}" x2="${R}" y1="${AXIS}" y2="${AXIS}"/>${labels}${schroeder}
    </svg>
    <div class="key"><span><i class="ax"></i>wall to wall</span><span><i class="tan"></i>round a corner</span><span><i class="stack"></i>stacked</span><span><i class="gap"></i>gap</span></div>
    <div class="key seat-says">${esc(where)}: the lowest ${b.seat.length}, <span><i class="null"></i>a null</span></div>
    <div class="bars seat" data-seat="${b.seat.length}" title="${esc(where)}: how loud each of the lowest modes is">${b.seat.map((p) =>
      `<div class="${p.level < 0.15 ? "null" : ""}" style="height:${Math.max(6, p.level * 100).toFixed(0)}%" title="${p.mode.hz.toFixed(0)} Hz: ${p.level < 0.15 ? "a null" : `${(p.level * 100).toFixed(0)}%`}"></div>`).join("")}</div>
    <div class="bands seat">${b.seat.map((p) => `<span>${p.mode.hz.toFixed(0)}</span>`).join("")}</div>
    <p class="hint">${esc(b.hint)}</p>`;
}
