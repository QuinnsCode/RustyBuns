// Learn's map of the paths (#7942): each path in LEARN_PATHS a dot, how hard across (first steps to the full course),
// hands-on and setup at the bottom to maths and engineering at the top. The place is each path's own `map` score in
// src/paths.ts, never worked out here. A dot is a link to that path; a finished path's dot is ticked. Inline SVG coloured
// from the house --qs-* tokens (learn-map.css), no chart library. Pure: a string, so a page or an artifact can draw it.
import { esc } from "@rustybuns/util";
import type { LearnPath } from "./paths.ts";

const W = 600, H = 400, L = 56, R = 20, T = 22, B = 56;
const x = (hard: number) => L + (hard / 10) * (W - L - R);
const y = (maths: number) => H - B - (maths / 10) * (H - T - B);

/** The map as SVG markup. `href` gives a path's link; `done` says whether a path is finished. */
export function learnMap(paths: readonly LearnPath[], href: (p: LearnPath) => string, done: (p: LearnPath) => boolean = () => false): string {
  const axes = `<g class="lm-axes">
    <line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}"/>
    <text x="${L}" y="${H - B + 22}">First steps</text>
    <text x="${W - R}" y="${H - B + 22}" text-anchor="end">Full course</text>
    <text class="lm-axis" x="${(L + W - R) / 2}" y="${H - 10}" text-anchor="middle">How hard →</text>
    <text x="${L - 12}" y="${H - B}" text-anchor="end" transform="rotate(-90 ${L - 12} ${H - B})">Hands-on and setup</text>
    <text x="${L - 12}" y="${T}" transform="rotate(-90 ${L - 12} ${T})">Maths and engineering</text>
  </g>`;
  const dots = paths.map((p) => {
    const cx = x(p.map.hard), cy = y(p.map.maths), left = p.map.hard > 6.5, ok = done(p);
    const mark = ok ? `<path class="lm-tick" d="M${cx - 4} ${cy}l3 3 6-6"/>` : "";
    return `<a class="lm-dot${ok ? " done" : ""}" data-path="${esc(p.id)}" data-level="${p.level}" href="${esc(href(p))}" aria-label="${esc(p.name)}${ok ? ", finished" : ""}">
      <circle cx="${cx}" cy="${cy}" r="10"/>${mark}
      <text x="${left ? cx - 16 : cx + 16}" y="${cy + 5}"${left ? ' text-anchor="end"' : ""}>${esc(p.name)}</text>
    </a>`;
  }).join("");
  return `<svg class="lm" viewBox="0 0 ${W} ${H}" role="group" aria-label="Map of the paths: how hard, and how much maths">${axes}${dots}</svg>`;
}

