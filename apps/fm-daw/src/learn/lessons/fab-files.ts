// The fab files (#7360, Boards A): what a board house needs (a Gerber per layer, the drill file, the BOM, the
// pick-and-place file), what RS-274X looks like inside, the design-rule check a fab runs, and panels, V-scores and
// finishes. Runs on Q Dist's own kit (circuits/q-dist/). One stop down: the layout these files are drawn from.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sup, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "fab-files",
  path: "boards",
  title: "The files a board house needs",
  minutes: 30,
  wonder: { figure: "gerber-draw", say: "Q Dist's own fab files, read one command at a time. Each command draws what it says: the outline, the copper, the mask, the print, then every hole." },
  steps: [
    { say: "A board house (a fab) does not open your design program. It makes the board from a set of plain files: one picture of each layer, a list of the holes, and, if it fits the parts too, a parts list and a list of where each part goes.",
      term: { word: "fab", means: "a factory that makes bare circuit boards, and often fits the parts too (assembly)." } },
    { say: "Each layer is one Gerber file: the top and bottom copper, the top and bottom solder mask, the top and bottom silkscreen, and the outline. Q Dist's kit has 10 Gerber files and 1 drill file. Its two paste layers are for a stencil, used only for surface-mount parts.",
      term: { word: "Gerber file", means: "a text file that draws one layer of a board as shapes: lines drawn with a round pen, and pad shapes stamped down. Its full name is RS-274X." } },
    { say: "Solder mask is the coloured coat (often green) over the copper. It has an opening at each pad, so solder sticks only there. The mask's Gerber draws the openings, not the coat. Silkscreen is the white print on top: part names, outlines, the pin 1 marks.", figure: "layer-stack",
      term: { word: "solder mask", means: "a thin coat of resin over the board's copper, open only at the pads, so that solder does not run onto traces." } },
    { say: "A Gerber file starts with its format and units. Then it defines apertures: the shapes it draws with, such as a circle 0.15 mm across for traces, or a 1.6 mm circle for a pad. Then come the commands. D01 draws a line from the last point to a new one, D02 moves without drawing, and D03 stamps the aperture once: a flash.",
      term: { word: "aperture", means: "a shape a Gerber file names once (a circle or a rectangle, with its size) and then draws or flashes with." } },
    { say: "The drill file (in the Excellon format) is not a Gerber. It lists the drill tools, each with its diameter, and then the place of every hole made with each tool. Q Dist has 85 holes, made with 6 tools from 0.3 mm to 1.3 mm.",
      term: { word: "drill file", means: "a text file that lists every hole in a board: the drill sizes, then the place of each hole." } },
    { say: "The BOM (bill of materials) lists every part: its designator, its value and its footprint. The pick-and-place file gives each part's centre (x and y, in millimetres), the side it goes on, and its rotation in degrees. A fab's machine reads it to put each surface-mount part down.",
      term: { word: "pick-and-place file", means: "a list of each part's place, side and rotation on the board, for the machine that fits them." } },
    { say: "Before it makes your board, a fab runs a design-rule check: it looks for anything its machines cannot make. Typical numbers for a low-cost two-layer board are: traces and gaps no less than 0.127 mm (5 mil), holes no less than 0.3 mm, an annular ring no less than 0.13 mm. These are typical, not a standard; each fab gives its own numbers.",
      term: { word: "annular ring", means: "the ring of copper left round a drilled hole: (pad diameter − hole diameter) ÷ 2." } },
    { say: "Q Dist's traces are 0.15 mm, so they pass. Its vias are 0.3 mm holes in 0.6 mm pads, a 0.15 mm ring, so they pass too. Our first layout had 0.2 mm holes in 0.3 mm pads, a 0.05 mm ring: many low-cost fabs will not make that without a higher price." },
    { say: "Small boards are often made several at a time on one larger sheet: a panel. The boards are held in the panel by tabs, or by V-scores: V-shaped grooves cut part way through from both sides, so the boards snap apart along a straight line.",
      term: { word: "V-score", means: "a V-shaped groove cut into both faces of a panel, along a straight line, so the boards break apart cleanly." } },
    { say: "The finish is the thin coat on the bare copper of the pads, so it stays solderable. HASL (hot air solder levelling) dips the board in solder and blows the extra off: it is cheap, but the pads are not quite flat. ENIG (nickel, then a thin layer of gold) is flat and lasts well on the shelf, but costs more.",
      term: { word: "finish", means: "the coat on the exposed copper pads, which keeps them from oxidising and lets solder wet them." } },
  ],
  maths: [
    { say: "Q Dist's Gerbers say %FSLAX46Y46*%: leading zeros may be left out, absolute coordinates, 4 digits before the decimal point and 6 after. Our writer still pads some numbers with a leading zero (Y-01270000), so a reader must take both. So a coordinate is the number in the file divided by 10⁶, in millimetres (%MOMM*%):", formula: math(v("x"), o("="), frac(v("N"), sup(n(10), n(6))), u("mm")) },
    { say: "The annular ring round a hole, from the pad's diameter D and the hole's diameter d:", formula: math(v("ring"), o("="), frac(row(v("D"), o("−"), v("d")), n(2))) },
    { say: "The smallest pad for a hole d, if the fab asks for a ring of at least r:", formula: math(v("D"), o("≥"), v("d"), o("+"), n(2), v("r")) },
  ],
  worked: {
    ask: "In Q Dist's top copper Gerber, the line %ADD11C,1.600000*% comes first. Later, D11* and then X-14910000Y-01270000D03*. What does this draw, and what is the annular ring if the drill file makes that hole with tool T10 (0.8 mm)?",
    steps: [
      { say: "%ADD11C,1.600000*% defines aperture D11: a circle (C), 1.6 mm across. D11* picks it." },
      { say: "Turn the coordinates into millimetres:", formula: math(v("x"), o("="), frac(n("−14910000"), sup(n(10), n(6))), o("="), n("−14.91"), u("mm"), o(","), v("y"), o("="), frac(n("−1270000"), sup(n(10), n(6))), o("="), n("−1.27"), u("mm")) },
      { say: "D03 is a flash: the aperture is stamped once. So this is a round pad 1.6 mm across, at (−14.91, −1.27) mm. That is C1's first pin." },
      { say: "The ring of copper round the 0.8 mm hole:", formula: math(v("ring"), o("="), frac(row(n("1.6"), o("−"), n("0.8")), n(2)), o("="), n("0.4"), u("mm")) },
    ],
    answer: "A round pad 1.6 mm across at (−14.91, −1.27) mm: C1's pin 1. Its ring is 0.4 mm, about three times the typical low-cost minimum of 0.13 mm.",
  },
  problems: [
    { ask: "Q Dist's first vias had a 0.3 mm pad and a 0.2 mm hole. What was the ring? Does it pass a fab that asks for 0.13 mm?", answer: "(0.3 − 0.2) / 2 = 0.05 mm. That is less than 0.13 mm, so it does not pass. The hole (0.2 mm) is also under the typical 0.3 mm minimum. That is why its vias are now 0.3 mm holes in 0.6 mm pads." },
    { ask: "What is the smallest pad for a 0.3 mm via hole, if the fab asks for a 0.13 mm ring?", answer: "D ≥ 0.3 + 2 × 0.13 = 0.56 mm. A 0.6 mm pad gives a ring of (0.6 − 0.3) / 2 = 0.15 mm." },
    { ask: "Q Dist's traces are 0.15 mm wide. What is that in mil? Does it pass a 5 mil rule?", answer: "0.15 / 0.0254 ≈ 5.9 mil. That is more than 5 mil, so it passes." },
    { ask: "What does %ADD15R,1.600000X1.600000*% define? Which pads on Q Dist use a shape like that?", answer: "Aperture D15: a rectangle 1.6 mm by 1.6 mm, a square. Q Dist's square pads mark pin 1, for example U1's pin 1." },
    { ask: "Q Dist's pick-and-place file says R4,2.46,-15.15,top,-90. What does it tell the machine?", answer: "R4's centre is at x = 2.46 mm, y = −15.15 mm, on the top side, turned by −90° (a quarter turn clockwise) from its footprint's drawn position." },
  ],
  check: { say: "Open Circuit Lab, pick Q Dist, go to Build it and press Gerbers. Open the zip: count the files (11), find the drill file, and count the copper layers (F_Cu and B_Cu: 2). The line under the board gives the holes and pads it read from the same files.", href: "/builder.html" },
  why: { say: "Why do the files look like this? Each one is a drawing of something the layout already holds: the copper, the holes, the parts and where they go. The fab files are the layout, written out so a machine can make it.", lesson: "layout-routing" },
  gear: { say: "Every Q pedal and every sound wall module has its kit in circuits/: the Gerbers, the drill file, bom.csv and pnp.csv, written by scripts/pcb.ts. Circuit Lab's Gerbers and Kit buttons zip them.", href: "/builder.html" },
  canNow: "read a Gerber line, name the files a fab needs, and check a pad against a fab's rules",
  readMore: [
    { name: "Ucamco: the Gerber format specification", href: "https://www.ucamco.com/en/gerber" },
    { name: "KiCad documentation: fabrication outputs", href: "https://docs.kicad.org/" },
    { name: "Wikipedia: Gerber format", href: "https://en.wikipedia.org/wiki/Gerber_format" },
    { name: "Wikipedia: Excellon format (drill files)", href: "https://en.wikipedia.org/wiki/Excellon_format" },
    { name: "MIT OpenCourseWare 6.101: Introductory Analog Electronics Laboratory", href: "https://ocw.mit.edu/courses/6-101-introductory-analog-electronics-laboratory-spring-2007/" },
  ],
};
