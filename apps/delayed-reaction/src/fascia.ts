// The menu's artwork: the front of a dub radio, drawn in code as small SVGs (no image files). Cold near-white on black
// like the tunnel; the only colour is the lanes' own (the preset LEDs and tape codes, the VU meter's hot end). Weights,
// as strings: a screw ~0.4 KB, the dial face ~4 KB, a worn knob ~3 KB, a VU meter ~2.5 KB, the grille and tape-fibre
// tiles ~0.5 KB each; the Controls rows' hardware (a fader's dished cap ~1.4 KB, its slot ~0.7 KB and worn plate ~0.7 KB, its printed scale ~1.6 KB, the bat-handle toggle ~1.3 KB a side,
// the brushed plate ~0.5 KB, a read-out's glass ~1 KB, the presets' band window ~0.8 KB, a section latch ~1.6 KB a side). Wear, tears and scuffs come from seeded streams, so each piece wears the same way every time.
import { mulberry32 } from "@rustybuns/util";

const INK = "#e9ecf2";
export const LANE_COLOURS = ["#ff5fa2", "#ffc542", "#4de3ff", "#9dff5f"] as const;
const MONO = "ui-monospace,Menlo,monospace";
const svg = (w: number, h: number, body: string, cls = "") =>
  `<svg class="${cls}" viewBox="0 0 ${w} ${h}" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
const f = (n: number) => Math.round(n * 10) / 10;
const dataUri = (body: string, w: number, h: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}")`;

const screwBody = (turn: number, id: string) => `<defs><radialGradient id="${id}" cx="35%" cy="30%"><stop offset="0" stop-color="#5c6170"/><stop offset="1" stop-color="#15171d"/></radialGradient></defs>
  <circle cx="8" cy="8" r="6.5" fill="url(#${id})" stroke="#000" stroke-width="1"/><rect x="2.8" y="7.2" width="10.4" height="1.6" rx=".6" fill="#07080b" transform="rotate(${turn} 8 8)"/>`;
/** A panel screw, its slot turned a little differently on each corner. */
export const screw = (turn: number) => svg(16, 16, screwBody(turn, `s${turn}`), "screw");

/** The station display's dial: a backlit face, a faint echo of the tunnel's grid running to a vanishing point, a tick every
 * 2 bpm from LO to HI numbered every 10, and a needle the menu moves (--needle on an ancestor). The needle stays under the numbers.
 * `h` makes a taller face for a box with room (the Controls sheet on a desktop or tablet): the ticks run longer and the
 * numbers grow with it, so the tempo reads at arm's length. The width stays 300, so the needle's translate is the same.
 * `num` sets the numerals' size (and BPM's) outright, for a dial drawn small (the Controls sheet on a phone), so they still
 * print at 10 px or more; the ticks drop to make room. */
export const LO = 80, HI = 150;
export function tuningScale(h = 44, num?: number) {
  const w = 300, k = h / 44, t = (n: number) => f(n * Math.min(k, 1.5)), x = (bpm: number) => f(10 + ((bpm - LO) / (HI - LO)) * (w - 20));
  const size = num ?? t(10.5), dy = num ? num - t(10.5) : 0, y = (n: number) => f(n * k + dy);
  const glow = `glow${h}`;
  let ticks = "", grid = "";
  for (let b = LO; b <= HI; b += 2) {
    const big = b % 10 === 0;
    ticks += `<line x1="${x(b)}" x2="${x(b)}" y1="${y(big ? 15 : 19)}" y2="${y(27)}" stroke="${INK}" stroke-opacity="${big ? 0.9 : 0.38}" stroke-width="${big ? 1.2 : 0.8}"/>`;
    if (big) ticks += `<text x="${x(b)}" y="${f(t(10) + dy)}" text-anchor="middle" fill="${INK}" fill-opacity=".8" font-size="${size}" font-family="${MONO}">${b}</text>`;
  }
  for (let i = -6; i <= 6; i++) grid += `<line x1="150" y1="${y(20)}" x2="${150 + i * 38}" y2="${h}" stroke="${INK}" stroke-opacity=".06"/>`;
  for (const g of [24, 29, 36]) grid += `<line x1="0" x2="${w}" y1="${y(g)}" y2="${y(g)}" stroke="${INK}" stroke-opacity=".05"/>`;
  return svg(w, h, `<defs><radialGradient id="${glow}" cx="50%" cy="65%" r="60%"><stop offset="0" stop-color="#cfe6ff" stop-opacity=".16"/><stop offset="1" stop-color="#cfe6ff" stop-opacity="0"/></radialGradient></defs>
    <rect x="0" y="0" width="${w}" height="${h}" fill="url(#${glow})"/>${grid}${ticks}
    <line x1="10" x2="${w - 10}" y1="${y(27)}" y2="${y(27)}" stroke="${INK}" stroke-opacity=".55" stroke-width=".8"/>
    <text x="${w - 10}" y="${h - 5}" text-anchor="end" fill="${INK}" fill-opacity=".55" font-size="${num ?? t(8.5)}" letter-spacing="1" font-family="${MONO}">BPM</text>
    <g class="needle"><line x1="0" x2="0" y1="${y(13)}" y2="${y(34)}" stroke="#f4f8ff" stroke-width="1.6"/><line x1="0" x2="0" y1="${y(13)}" y2="${y(34)}" stroke="#cfe6ff" stroke-opacity=".35" stroke-width="6"/></g>`, h <= 60 ? "scale" : "scale tall");
}
/** Where the needle stands for a tempo, as a share of the scale's width (the CSS turns it into a translate). */
export const needleAt = (bpm: number) => (10 + ((Math.min(HI, Math.max(LO, bpm)) - LO) / (HI - LO)) * 280) / 300;

/** A knurled knob that has been turned a lot: worn and missing knurls, scuffs on the cap, and a chipped index dot.
 * Its pointer turns with a CSS rotate; the name is engraved under it. */
export function knob(name: string, seed: number) {
  const rnd = mulberry32(seed * 104729 + 7), at = (deg: number, r: number) => {
    const a = (deg - 90) * Math.PI / 180;
    return [f(24 + Math.cos(a) * r), f(24 + Math.sin(a) * r)] as const;
  };
  let knurl = "", scale = "", scuffs = "";
  for (let i = 0; i < 44; i++) {
    const wear = rnd();
    if (wear < 0.1) continue; // worn smooth
    const [x1, y1] = at((i / 44) * 360, 15), [x2, y2] = at((i / 44) * 360, 17.6);
    knurl += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-opacity="${f(0.12 + wear * 0.25)}" stroke-width="1"/>`;
  }
  for (let i = 0; i <= 10; i++) {
    const [x1, y1] = at(-135 + i * 27, 20), [x2, y2] = at(-135 + i * 27, i % 5 === 0 ? 23.5 : 22.4);
    scale += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-opacity=".6" stroke-width="${i % 5 === 0 ? 1.3 : 0.9}"/>`;
  }
  for (let i = 0; i < 3; i++) {
    const d = rnd() * 360, r = 4 + rnd() * 6, [x1, y1] = at(d, r), [x2, y2] = at(d + 25 + rnd() * 30, r);
    scuffs += `<path d="M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}" fill="none" stroke="#fff" stroke-opacity=".09" stroke-width=".6"/>`;
  }
  const id = `k${seed}`;
  return `<figure class="knob">${svg(48, 48, `<defs><radialGradient id="${id}" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="#3a3f4a"/><stop offset=".55" stop-color="#171a20"/><stop offset="1" stop-color="#0a0b0e"/></radialGradient></defs>
    ${scale}<circle cx="24" cy="24" r="17.6" fill="#0d0f14" stroke="#000" stroke-width="1.5"/>${knurl}
    <circle cx="24" cy="24" r="12.5" fill="url(#${id})" stroke="${INK}" stroke-opacity=".16"/>${scuffs}
    <path d="M 15.5 18 A 10 10 0 0 1 27 13.7" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="1.4" stroke-linecap="round"/>
    <g class="pointer"><line x1="24" y1="21" x2="24" y2="13.2" stroke="${INK}" stroke-width="2" stroke-linecap="round"/><circle cx="24" cy="15" r="1.3" fill="#fff" fill-opacity=".85"/><circle cx="24.7" cy="14.3" r=".5" fill="#0d0f14"/></g>`)}<figcaption>${name}</figcaption></figure>`;
}

/** The speaker grille behind the tapes: one tile of holes, as a CSS background. */
export const grille = dataUri(`<circle cx="3.5" cy="3.5" r="1.3" fill="#000" fill-opacity=".9"/><circle cx="3.2" cy="3.1" r="1.25" fill="#fff" fill-opacity=".06"/>`, 7, 7);
/** The fibre in a strip of tape: a soft noise tile laid over the paper colour. */
export const fibre = dataUri(`<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="1.1 .18" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .23  0 0 0 0 .28  0 0 0 -1.1 .55"/></filter><rect width="96" height="48" filter="url(#n)"/>`, 96, 48);

/** A strip of tape's torn ends as a clip-path, seeded so each label keeps its own tear, and a slight tilt. */
export function tear(seed: number) {
  const rnd = mulberry32(seed * 7919 + 13), steps = 6, pts: string[] = [];
  for (let i = 0; i <= steps; i++) pts.push(`${f(rnd() * 3.5)}% ${f((i / steps) * 100)}%`);
  for (let i = steps; i >= 0; i--) pts.push(`${f(100 - rnd() * 3.5)}% ${f((i / steps) * 100)}%`);
  return { clip: `polygon(${pts.join(",")})`, tilt: f((rnd() - 0.5) * 2.4) };
}

/** A VU meter: an arc from -20 to +3, the hot end in the miss colour, a needle the CSS turns (--vu, 0 quiet to 1 pinned, on an
 * ancestor) and a backlit face. `label` is what it reads; the needle's swing has its own pivot so a transition can move it. */
export function vuMeter(label = "VU") {
  const cx = 60, cy = 64, r = 46, at = (v: number) => (-50 + v * 100) * Math.PI / 180;
  const pt = (v: number, rr: number) => [f(cx + Math.sin(at(v)) * rr), f(cy - Math.cos(at(v)) * rr)] as const;
  let marks = "";
  // -5 and -3 keep their ticks but not their numbers, so the others print big enough to read on a phone.
  for (const [text, v] of [["-20", 0], ["-10", 0.3], ["", 0.5], ["", 0.62], ["0", 0.8], ["+3", 1]] as const) {
    const hot = v >= 0.8, c = hot ? LANE_COLOURS[0] : INK, [x1, y1] = pt(v, r - 6), [x2, y2] = pt(v, r), [tx, ty] = pt(v, r + 8);
    marks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${c}" stroke-width="1.2"/><text x="${tx}" y="${ty}" text-anchor="middle" font-size="14" fill="${c}" fill-opacity=".9" font-family="${MONO}">${text}</text>`;
  }
  const [ax, ay] = pt(0, r), [bx, by] = pt(0.8, r), [hx, hy] = pt(1, r);
  return svg(120, 80, `<defs><radialGradient id="vuf" cx="50%" cy="85%" r="80%"><stop offset="0" stop-color="#cfe6ff" stop-opacity=".18"/><stop offset="1" stop-color="#cfe6ff" stop-opacity="0"/></radialGradient></defs>
    <rect x="1" y="1" width="118" height="78" rx="6" fill="#0b0d12" stroke="${INK}" stroke-opacity=".28"/><rect x="1" y="1" width="118" height="78" rx="6" fill="url(#vuf)"/>
    <path d="M ${ax} ${ay} A ${r} ${r} 0 0 1 ${bx} ${by}" fill="none" stroke="${INK}" stroke-opacity=".6" stroke-width="1"/>
    <path d="M ${bx} ${by} A ${r} ${r} 0 0 1 ${hx} ${hy}" fill="none" stroke="${LANE_COLOURS[0]}" stroke-width="2.5"/>${marks}
    <g class="vu-needle"><line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - r + 2}" stroke="#f4f8ff" stroke-width="1.4" stroke-linecap="round"/></g>
    <rect x="${cx - 26}" y="${cy - 2}" width="52" height="17" fill="#0b0d12"/><circle cx="${cx}" cy="${cy}" r="4" fill="#16191f" stroke="${INK}" stroke-opacity=".4"/>
    <text x="${cx}" y="${cy + 13}" text-anchor="middle" font-size="13.5" letter-spacing=".4" fill="${INK}" fill-opacity=".65" font-family="${MONO}">${label}</text>`, "vu");
}
/** The needle's angle for a level, for the CSS rotate about the meter's pivot. */
export const vuTurn = (level: number) => `${f(-50 + Math.min(1, Math.max(0, level)) * 100)}deg`;

/** The Controls dialog's backplate (its `--ui-panel` token): the fascia's brushed black with a screw in each corner. */
export const backplate = [
  ...([["left 10px top 10px", 20], ["right 10px top 10px", 75], ["left 10px bottom 10px", 130], ["right 10px bottom 10px", 160]] as const)
    .map(([pos, turn]) => `${dataUri(screwBody(turn, "s"), 16, 16)} ${pos} / 13px 13px no-repeat`),
  "linear-gradient(#14161b, #08090c 35%, #0b0c10)",
].join(", ");

/** The Controls sliders as a channel strip's faders (the panel's `faders` tokens). The cap is a chunky dished cap: chrome
 * cheeks, the top hollowed so each half catches the light the other way, grip ribs, a white index line across the middle,
 * and the wear of a lot of thumbs (a scuffed cheek, a chipped corner). ~1.4 KB. */
export const faderCap = dataUri(`<defs><linearGradient id="ch" x1="0" x2="1"><stop offset="0" stop-color="#9aa0ac"/><stop offset=".18" stop-color="#3a3e48"/><stop offset=".82" stop-color="#2a2d35"/><stop offset="1" stop-color="#6a707c"/></linearGradient>
  <linearGradient id="up" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#5a5f6b"/><stop offset="1" stop-color="#121419"/></linearGradient>
  <linearGradient id="dn" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#121419"/><stop offset="1" stop-color="#4a4f5a"/></linearGradient></defs>
  <rect x="1" y="2" width="20" height="32" rx="3" fill="#000" fill-opacity=".55"/>
  <rect x=".5" y=".5" width="20" height="32" rx="3" fill="url(#ch)" stroke="#000"/>
  <rect x="3" y="2.5" width="15" height="13" rx="1.5" fill="url(#up)"/><rect x="3" y="17.5" width="15" height="13" rx="1.5" fill="url(#dn)"/>
  ${[5.5, 8.5, 11.5, 21.5, 24.5, 27.5].map((y) => `<line x1="4.5" x2="16.5" y1="${y}" y2="${y}" stroke="#000" stroke-opacity=".6"/><line x1="4.5" x2="16.5" y1="${y + 1}" y2="${y + 1}" stroke="#fff" stroke-opacity=".1"/>`).join("")}
  <rect x="2" y="15.5" width="17" height="2" fill="#f4f6fa"/><rect x="2" y="17.5" width="17" height=".8" fill="#000" fill-opacity=".5"/>
  <path d="M1.2 6 Q1.8 9 1.4 13" stroke="#fff" stroke-opacity=".35" stroke-width=".8" fill="none"/><path d="M17.5 .8 L20.2 .8 L20.2 3.2 Z" fill="#15171d"/>
  <circle cx="12" cy="4" r=".6" fill="#fff" fill-opacity=".25"/><circle cx="7" cy="28.5" r=".5" fill="#fff" fill-opacity=".2"/>`, 21, 34);
/** The slot the cap rides in: a dark groove cut through the plate, its top lip in shadow and the bottom lip catching the
 * light, the lip rubbed brighter in a long soft patch where the cap has run over it. One 180 px tile, repeated along the slot. ~0.7 KB. */
export const faderSlot = `${dataUri(`<defs><linearGradient id="rb" x1="0" x2="1"><stop offset="0" stop-color="#dfe3ea" stop-opacity="0"/><stop offset=".5" stop-color="#dfe3ea" stop-opacity=".22"/><stop offset="1" stop-color="#dfe3ea" stop-opacity="0"/></linearGradient></defs>
  <rect width="180" height="12" fill="#0a0b0f"/><rect width="180" height="2" fill="#000"/><rect y="10.5" width="180" height="1.5" fill="#9aa0ac" fill-opacity=".3"/>
  <rect y="4.5" width="180" height="3" fill="#000"/><rect y="7.5" width="180" height=".6" fill="#fff" fill-opacity=".06"/>
  <rect x="20" y="10.5" width="90" height="1.5" fill="url(#rb)"/><rect x="130" y="2" width="30" height=".6" fill="#fff" fill-opacity=".06"/>`, 180, 12)} 0 0 / 180px 100% repeat-x`;
/** The painted plate a fader and its scale sit on: dark enamel worn through to the metal in specks and a few scratches.
 * One tile, repeated, so the wear never stretches. ~0.7 KB. */
export const faderPlate = dataUri(`<filter id="w"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .85  0 0 0 0 .88  0 0 0 0 .92  0 0 0 9 -7.6"/></filter>
  <rect width="160" height="60" filter="url(#w)" opacity=".55"/>
  <path d="M12 9 l26 3 M96 44 l31 -2 M70 18 l9 1" stroke="#c9ced8" stroke-opacity=".1" stroke-width=".7"/>`, 160, 60);
/** The switches' knob: a square chrome cap, and lit, the same cap with the go lane's green LED in it. */
const cap = (led: string) => dataUri(`<rect x=".5" y=".5" width="15" height="15" rx="2" fill="#2a2d35" stroke="#000" stroke-opacity=".7"/>
  <rect x="2" y="2" width="12" height="5" rx="1" fill="#fff" fill-opacity=".08"/><circle cx="8" cy="9.5" r="2.6" fill="${led}"/>`, 16, 16);
export const switchKnob = `${cap("#3a3e48")} center / 100% 100%`;
export const switchLit = `${cap(LANE_COLOURS[3])} center / 100% 100%`;

/** A fader's printed scale, laid under its slot, in the fader's own range as a mixing desk prints it: a tick at every
 * `step` (long where a number is printed) and the numbers under them. The SVG has no viewBox, so its x are shares of the
 * slot's width and the numbers keep their `size` at any width. ~1.5 KB. */
export const faderScale = (min: number, max: number, step: number, marks: [number, string][], size = 10) => {
  const at = (v: number) => (v - min) / (max - min), x = (f: number) => (f <= 0 ? "0.5" : f >= 1 ? "99.6%" : `${(f * 100).toFixed(2)}%`);
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step).map((v) => {
    const big = marks.some(([m]) => Math.abs(m - v) < 1e-6);
    return `<line x1="${x(at(v))}" x2="${x(at(v))}" y1="0" y2="${big ? 6 : 3.5}" stroke="${INK}" stroke-opacity="${big ? 0.75 : 0.4}" stroke-width="1"/>`;
  });
  // The end numbers hang inward, so neither is cut at the slot's edge.
  const nums = marks.map(([v, t]) => `<text x="${x(at(v))}" y="${7 + size}" text-anchor="${at(v) <= 0 ? "start" : at(v) >= 1 ? "end" : "middle"}" font-size="${size}" fill="${INK}" fill-opacity="${size >= 12 ? 0.9 : 0.68}" font-family="${MONO}">${t}</text>`);
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" overflow="visible">${ticks.join("")}${nums.join("")}</svg>`)}")`;
};
/** Side and Up run 0.25x to 3x; Volume 0 to 100%. */
const SWAY: [number, string][] = [[0.25, ".25"], [1, "1x"], [2, "2x"], [3, "3x"]], LOUD: [number, string][] = [[0, "0"], [0.5, "50"], [1, "100%"]];
export const swayScale = (size?: number) => faderScale(0.25, 3, 0.25, SWAY, size), volumeScale = (size?: number) => faderScale(0, 1, 0.1, LOUD, size);

/** A bat-handle toggle on its own small plate, OFF and ON printed either side: the lever thrown left and dark, or thrown
 * right with the go lane's LED lit over it. ~1.3 KB each. */
const toggle = (on: boolean) => {
  const tip = on ? 46 : 18, led = on ? LANE_COLOURS[3] : "#2a2e36";
  return dataUri(`<defs><linearGradient id="bat" x1="0" x2="1"><stop offset="0" stop-color="#f4f6fa"/><stop offset=".45" stop-color="#9aa0ac"/><stop offset="1" stop-color="#3a3e48"/></linearGradient>
    <radialGradient id="nut" cx="40%" cy="35%"><stop offset="0" stop-color="#6a707c"/><stop offset="1" stop-color="#15171d"/></radialGradient></defs>
    <rect x=".5" y=".5" width="63" height="41" rx="4" fill="#0d0f14" stroke="#000"/><rect x="1.5" y="1.5" width="61" height="39" rx="3.5" fill="none" stroke="#fff" stroke-opacity=".07"/>
    <text x="5" y="37" font-size="10" font-weight="700" letter-spacing=".4" fill="${INK}" fill-opacity="${on ? 0.4 : 0.85}" font-family="${MONO}">OFF</text>
    <text x="59" y="37" text-anchor="end" font-size="10" font-weight="700" letter-spacing=".4" fill="${INK}" fill-opacity="${on ? 0.85 : 0.4}" font-family="${MONO}">ON</text>
    <circle cx="32" cy="7" r="2.6" fill="${led}"${on ? ` stroke="${led}" stroke-opacity=".35" stroke-width="3"` : ""}/>
    <circle cx="32" cy="20" r="7" fill="url(#nut)" stroke="#000"/><circle cx="32" cy="20" r="4" fill="#0a0b0e"/>
    <line x1="32" y1="20" x2="${tip}" y2="15" stroke="#000" stroke-width="5.5" stroke-linecap="round" stroke-opacity=".6"/>
    <line x1="32" y1="20" x2="${tip}" y2="14" stroke="url(#bat)" stroke-width="4" stroke-linecap="round"/><circle cx="${tip}" cy="14" r="3" fill="#dfe3ea" stroke="#000" stroke-opacity=".6"/>`, 64, 42);
};
export const toggleOff = toggle(false), toggleOn = toggle(true);

/** A section header's latch, where the web chevron was: a flight-case catch on a chrome plate, big enough to read at a
 * glance. Open (the section shown), the lever has dropped off its keeper and hangs straight down, the keeper's hook stands
 * bare and the pilot lamp at the plate's left is lit cyan with a halo; shut, the lever is folded flat across the keeper
 * into its hook and the lamp is dark glass. ~1.6 KB a side. */
const latch = (open: boolean) => {
  const lamp = open
    ? `<circle cx="10" cy="15" r="6" fill="#4de3ff" fill-opacity=".22"/><circle cx="10" cy="15" r="3.8" fill="#c8f6ff" stroke="#4de3ff" stroke-width="1.4"/><circle cx="9" cy="13.8" r="1.1" fill="#fff"/>`
    : `<circle cx="10" cy="15" r="3.8" fill="#1a1d24" stroke="#000"/><circle cx="9" cy="13.8" r="1" fill="#ffffff" fill-opacity=".18"/>`;
  const lever = open
    ? `<rect x="22.5" y="9" width="8" height="19" rx="2.5" fill="#000" fill-opacity=".55"/><rect x="21.5" y="7.5" width="8" height="19" rx="2.5" fill="url(#lv)" stroke="#000" stroke-opacity=".75"/><rect x="23.5" y="22" width="4" height="1.2" fill="#000" fill-opacity=".5"/>`
    : `<rect x="23" y="12.5" width="25" height="8" rx="2.5" fill="#000" fill-opacity=".55"/><rect x="22" y="11" width="25" height="8" rx="2.5" fill="url(#lh)" stroke="#000" stroke-opacity=".75"/><rect x="42" y="13" width="1.2" height="4" fill="#000" fill-opacity=".5"/>`;
  return dataUri(`<defs><linearGradient id="pl" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6a707c"/><stop offset=".5" stop-color="#2a2e36"/><stop offset="1" stop-color="#727884"/></linearGradient>
    <linearGradient id="lv" x1="0" x2="1"><stop offset="0" stop-color="#f4f6fa"/><stop offset=".5" stop-color="#9aa0ac"/><stop offset="1" stop-color="#3a3e48"/></linearGradient>
    <linearGradient id="lh" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f4f6fa"/><stop offset=".5" stop-color="#9aa0ac"/><stop offset="1" stop-color="#3a3e48"/></linearGradient></defs>
    <rect x=".5" y=".5" width="55" height="29" rx="4" fill="url(#pl)" stroke="#000"/><rect x="2.5" y="2.5" width="51" height="25" rx="3" fill="#0d0f14" stroke="#000" stroke-opacity=".6"/>
    <line x1="18.5" y1="5" x2="18.5" y2="25" stroke="#000" stroke-opacity=".8"/><line x1="19.5" y1="5" x2="19.5" y2="25" stroke="#fff" stroke-opacity=".08"/>${lamp}
    <path d="M44 9h5v12h-5" fill="none" stroke="#9aa0ac" stroke-width="2" stroke-linejoin="round"/><path d="M44 9h5v12h-5" fill="none" stroke="#000" stroke-opacity=".5" stroke-width=".6" stroke-linejoin="round"/>
    <rect x="21" y="5" width="10" height="5" rx="1.2" fill="#2a2e36" stroke="#000"/><circle cx="26" cy="7.5" r="1.4" fill="#9aa0ac"/>${lever}`, 56, 30);
};
export const latchOpen = latch(true), latchShut = latch(false);

/** Brushed black metal for the plate under each section's rows: fine horizontal streaks of noise. ~0.5 KB, tiled. */
export const brushed = dataUri(`<filter id="b"><feTurbulence type="fractalNoise" baseFrequency=".004 1.4" numOctaves="2" seed="9" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .45 -.2"/></filter><rect width="240" height="60" filter="url(#b)"/>`, 240, 60);
/** A fader's read-out as a lit window set in the plate: a chrome bezel, smoked glass with fine scan lines, and a glare across
 * its top. Drawn to stretch (no aspect kept), so one tile fits every read-out's width. ~1 KB. */
export const readoutGlass = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 30" preserveAspectRatio="none">
  <defs><linearGradient id="bz" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#6a707c"/><stop offset=".5" stop-color="#2a2d35"/><stop offset="1" stop-color="#8a909c"/></linearGradient>
  <linearGradient id="gl" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <pattern id="sl" width="2" height="2" patternUnits="userSpaceOnUse"><rect width="2" height="1" fill="#000" fill-opacity=".35"/></pattern></defs>
  <rect x=".5" y=".5" width="79" height="29" rx="4" fill="url(#bz)" stroke="#000"/>
  <rect x="3" y="3" width="74" height="24" rx="2" fill="#03060a" stroke="#000"/><rect x="3" y="3" width="74" height="24" rx="2" fill="#4de3ff" fill-opacity=".06"/>
  <rect x="3" y="3" width="74" height="24" rx="2" fill="url(#sl)"/><path d="M 4 4 H 76 V 10 Q 40 14 4 10 Z" fill="url(#gl)"/></svg>`)}")`;

/** The preset keys' band window: a strip of glass over the row of keys, a long printed tick over each key and short ones
 * between, like a radio's band selector. The lit pointer is CSS, so it slides to the key in use. No viewBox, so the ticks are
 * shares of the row and keep their size at any width. ~0.8 KB. */
export const bandScale = (() => {
  let ticks = "";
  for (let i = 0; i <= 16; i++) {
    const at = `${((i / 16) * 100).toFixed(2)}%`, key = i % 4 === 2;
    ticks += `<line x1="${at}" x2="${at}" y1="${key ? 1 : 6}" y2="11" stroke="${INK}" stroke-opacity="${key ? 0.85 : 0.3}" stroke-width="1"/>`;
  }
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" overflow="visible">${ticks}<line x1="0" x2="100%" y1="11.5" y2="11.5" stroke="${INK}" stroke-opacity=".45"/></svg>`)}")`;
})();

/** A small screw as a background layer, for the section plates' corners. */
export const screwAt = (pos: string, turn: number) => `${dataUri(screwBody(turn, "s"), 16, 16)} ${pos} / 9px 9px no-repeat`;
/** What the cabinet's foot rail carries: the four lanes' colours inlaid as a small badge, then the set's series and serial engraved
 * into the metal and paint-filled (a dark cut edge over light grey fill). 264 x 16, laid centred on the rail as a background. */
export const footPlate = dataUri(
  `<rect x=".5" y="3.5" width="27" height="9" rx="2" fill="#0b0c10" stroke="#000"/>`
  + LANE_COLOURS.map((c, i) => `<rect x="${3 + i * 6}" y="5" width="4" height="6" rx=".6" fill="${c}" fill-opacity=".85"/>`).join("")
  + [["#000", 10.5], ["#9aa0ab", 11.5]].map(([fill, y]) => `<text x="36" y="${y}" fill="${fill}" font-size="10" font-weight="700" letter-spacing="1.6" font-family="${MONO}">SOUND SYSTEM SERIES · SER 0724</text>`).join(""),
  264, 16);

/** Reset to defaults as desk hardware, one piece per menu take (`?menu=`): a key switch, a guarded toggle, a mushroom
 * button and a chicken-head rotary. Each is a pair (`up`, `down`) the button swaps on press; the guard's middle state is the
 * cover lifted (hover or focus). Same chrome, black and lane colours as the latch and the toggle. ~1 KB a piece. */
const CHROME = `<linearGradient id="cr" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#f4f6fa"/><stop offset=".45" stop-color="#7a808c"/><stop offset=".55" stop-color="#3a3e48"/><stop offset="1" stop-color="#9aa0ac"/></linearGradient>`;
const keySwitch = (turned: boolean) => dataUri(`<defs>${CHROME}<radialGradient id="fc" cx="40%" cy="35%"><stop offset="0" stop-color="#2a2e36"/><stop offset="1" stop-color="#08090c"/></radialGradient></defs>
  <g transform="translate(0 9)"><circle cx="24" cy="25" r="21" fill="#000" fill-opacity=".55"/><circle cx="24" cy="24" r="21" fill="url(#cr)" stroke="#000"/><circle cx="24" cy="24" r="16" fill="url(#fc)" stroke="#000"/>
  <g transform="rotate(${turned ? 45 : -45} 24 24)"><rect x="21.5" y="9" width="5" height="30" rx="1" fill="#000"/><rect x="18" y="13" width="12" height="22" rx="3" fill="url(#cr)" stroke="#000"/><circle cx="24" cy="17" r="2" fill="#000"/><line x1="24" y1="22" x2="24" y2="33" stroke="#000" stroke-opacity=".5"/></g></g>
  <text x="0" y="8" font-size="10" font-family="${MONO}" fill="${INK}" fill-opacity=".8">USR</text><text x="48" y="8" text-anchor="end" font-size="10" font-weight="700" font-family="${MONO}" fill="${LANE_COLOURS[0]}">DEF</text>`, 48, 57);
/** The guarded toggle: a bat toggle in a hazard-striped well, under a smoked clear lid on a chrome barrel hinge (the toggle
 * shows through it). DEFAULTS is engraved under the well in CSS (the sheet's own 11 px caption), so it keeps one size at every scale. Lifted, the lid stands up on its hinge, seen edge-on above the well. */
const guarded = (state: "shut" | "lifted" | "thrown") => {
  const pink = LANE_COLOURS[0];
  const bat = state === "thrown"
    ? `<rect x="45" y="18" width="6" height="17" rx="3" fill="url(#cr)" stroke="#000"/>`
    : `<rect x="45" y="34" width="6" height="17" rx="3" fill="url(#cr)" stroke="#000"/>`;
  const lid = state === "shut"
    ? `<rect x="17" y="13" width="62" height="41" rx="4" fill="#0b0d12" fill-opacity=".38"/><rect x="17" y="13" width="62" height="41" rx="4" fill="${pink}" fill-opacity=".16" stroke="${pink}" stroke-width="1.6"/>
      <path d="M22 17 L40 17 L26 50 L22 50 Z" fill="#fff" fill-opacity=".16"/><path d="M45 17 L50 17 L36 50 L31 50 Z" fill="#fff" fill-opacity=".09"/>
      <rect x="38" y="51" width="20" height="6" rx="2" fill="${pink}" stroke="#000"/><path d="M41 53.5h14" stroke="#000" stroke-opacity=".45"/>`
    : `<path d="M17 12 L79 12 L75 2 L21 2 Z" fill="${pink}" fill-opacity=".3" stroke="${pink}" stroke-width="1.4" stroke-linejoin="round"/><path d="M24 4 L44 4 L42 10 L22 10 Z" fill="#fff" fill-opacity=".14"/>
      <rect x="40" y="0" width="16" height="3" rx="1" fill="${pink}"/>`;
  return dataUri(`<defs>${CHROME}<pattern id="hz" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="8" fill="${LANE_COLOURS[1]}"/><rect x="4" width="4" height="8" fill="#0b0c10"/></pattern></defs>
    <rect x="14" y="12" width="68" height="44" rx="5" fill="url(#hz)" stroke="#000"/><rect x="19" y="17" width="58" height="34" rx="3" fill="#0d0f14" stroke="#000"/>
    <circle cx="48" cy="34" r="7" fill="url(#cr)" stroke="#000"/><circle cx="48" cy="34" r="3" fill="#000"/>${bat}
    ${lid}<rect x="18" y="9" width="60" height="6" rx="3" fill="url(#cr)" stroke="#000"/>${[33, 48, 63].map((x) => `<path d="M${x} 9.5v5" stroke="#000" stroke-opacity=".6"/>`).join("")}`, 96, 58);
};
const mushroom = (down: boolean) => dataUri(`<defs>${CHROME}<radialGradient id="mc" cx="40%" cy="32%"><stop offset="0" stop-color="#ffd0e4"/><stop offset=".35" stop-color="${LANE_COLOURS[0]}"/><stop offset="1" stop-color="#5a1030"/></radialGradient></defs>
  <circle cx="26" cy="27" r="24" fill="#000" fill-opacity=".55"/><circle cx="26" cy="26" r="24" fill="url(#cr)" stroke="#000"/><circle cx="26" cy="26" r="19" fill="#08090c" stroke="#000"/>
  ${down ? `<circle cx="26" cy="27" r="15" fill="url(#mc)" stroke="#000" fill-opacity=".8"/>` : `<circle cx="26" cy="28.5" r="17" fill="#000" fill-opacity=".6"/><circle cx="26" cy="25" r="17" fill="url(#mc)" stroke="#000"/><ellipse cx="21" cy="18" rx="7" ry="3.5" fill="#fff" fill-opacity=".45"/>`}`, 52, 52);
const rotary = (turned: boolean) => dataUri(`<defs>${CHROME}<radialGradient id="bk" cx="40%" cy="30%"><stop offset="0" stop-color="#3a3e48"/><stop offset="1" stop-color="#050608"/></radialGradient></defs>
  <circle cx="26" cy="28" r="18" fill="#000" fill-opacity=".5"/><circle cx="26" cy="27" r="18" fill="#14161c" stroke="#000"/>
  ${[-60, -30, 0, 30, 60].map((a) => `<line x1="26" y1="7" x2="26" y2="10" stroke="${a === 60 ? LANE_COLOURS[0] : INK}" stroke-width="1.4" transform="rotate(${a} 26 27)"/>`).join("")}
  <text x="0" y="9" font-size="10" font-family="${MONO}" fill="${INK}" fill-opacity=".8">USR</text><text x="52" y="9" text-anchor="end" font-size="10" font-weight="700" font-family="${MONO}" fill="${LANE_COLOURS[0]}">DEF</text>
  <g transform="rotate(${turned ? 60 : -60} 26 27)"><path d="M21 12 L31 12 L34 40 Q26 46 18 40 Z" fill="url(#bk)" stroke="#000"/><line x1="26" y1="13" x2="26" y2="24" stroke="#f4f6fa" stroke-width="2" stroke-linecap="round"/></g>
  <circle cx="26" cy="31" r="6" fill="url(#cr)" stroke="#000"/>`, 52, 52);
export const RESET_TAKES = {
  key: { up: keySwitch(false), lift: keySwitch(false), down: keySwitch(true), w: 48, h: 57 },
  guard: { up: guarded("shut"), lift: guarded("lifted"), down: guarded("thrown"), w: 96, h: 58 },
  mushroom: { up: mushroom(false), lift: mushroom(false), down: mushroom(true), w: 52, h: 52 },
  dial: { up: rotary(false), lift: rotary(false), down: rotary(true), w: 52, h: 52 },
} as const;
