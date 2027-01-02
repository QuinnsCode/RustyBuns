// Pictures for answers, as a line of shapes an agent can type, on a 160 by 100 sheet:
//
//   rect 10 10 60 30 blood; dot 80 50 12 bone; line 0 90 160 90 vein 3; text 12 30 14 bone Hello there
//
// Tones, not colours: black, greys, white, and `blood` is the one ember. A shape that doesn't read is left out, so a typing slip costs one shape, not the picture.
export const TONES = { tar: "#0a0a0a", vein: "#3d3d3d", blood: "#ff7a29", flesh: "#8c8c8c", bone: "#f1f1f1", bile: "#c2c2c2" } as const;
type Tone = keyof typeof TONES;
export interface Shape { tag: "rect" | "circle" | "line" | "text"; at: Record<string, string>; words?: string }

const isTone = (s: string | undefined): s is Tone => s !== undefined && Object.hasOwn(TONES, s);
const SIZES = { rect: 4, dot: 3, line: 4, text: 3 } as const;
const isKind = (s: string | undefined): s is keyof typeof SIZES => s !== undefined && Object.hasOwn(SIZES, s);

export function shapes(draw: string): Shape[] {
  return draw.split(";").slice(0, 60).flatMap((one): Shape[] => {
    const [kind, ...rest] = one.trim().split(/\s+/);
    if (!isKind(kind)) return [];
    const n = rest.slice(0, SIZES[kind]), tone = rest[SIZES[kind]], more = rest.slice(SIZES[kind] + 1);
    if (n.length < SIZES[kind] || !n.every((x) => /^-?\d{1,3}(\.\d+)?$/.test(x)) || !isTone(tone)) return [];
    const [a = "0", b = "0", c = "0", d = "0"] = n, fill = TONES[tone];
    if (kind === "rect") return [{ tag: "rect", at: { x: a, y: b, width: c, height: d, rx: "3", fill } }];
    if (kind === "dot") return [{ tag: "circle", at: { cx: a, cy: b, r: c, fill } }];
    if (kind === "line") return [{ tag: "line", at: { x1: a, y1: b, x2: c, y2: d, stroke: fill, "stroke-width": /^\d{1,2}$/.test(more[0] ?? "") ? more[0]! : "3", "stroke-linecap": "round" } }];
    return [{ tag: "text", at: { x: a, y: b, "font-size": c, fill, "font-weight": "700" }, words: more.join(" ") }];
  });
}

const COUNT = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** A picture for an answer nobody drew, when its words make a plain one: a tick, a cross, or the number in it. Else null. */
export function sketch(answer: string): string | null {
  const s = answer.trim().toLowerCase(), first = s.split(/[^a-z]+/)[0] ?? "", word = COUNT.indexOf(first), number = /[$€£]?\d[\d.,]*\d%?|[$€£]?\d%?/.exec(s)?.[0] ?? (word > 1 || s === "one" ? String(word) : null);
  if (number) { const size = Math.min(64, Math.floor(230 / number.length)); return `text ${Math.round(80 - number.length * size * .3)} ${Math.round(50 + size * .36)} ${size} bone ${number}`; }
  if (/^(yes|on|go)$/.test(first)) return "line 48 52 70 74 bone 12; line 70 74 114 28 bone 12";
  if (/^(no|never|off|none|nothing)$/.test(first)) return "line 52 24 108 76 flesh 12; line 108 24 52 76 flesh 12";
  return null;
}

const NS = "http://www.w3.org/2000/svg";
export function picture(draw: string): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 160 100");
  svg.setAttribute("aria-hidden", "true");
  for (const s of shapes(draw)) {
    const e = document.createElementNS(NS, s.tag);
    for (const [k, v] of Object.entries(s.at)) e.setAttribute(k, v);
    if (s.words) e.textContent = s.words;
    svg.append(e);
  }
  return svg;
}
