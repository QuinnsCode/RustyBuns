// Soldering (#7360, Boards B): what solder is, why flux matters, what a joint really is (a thin layer of tin-copper
// compound), how to make one, the good, the cold and the bridge, the order of assembly, and why a big copper area is
// hard to heat. On Q Dist's own pads (circuits/q-dist/). One stop down: the fab files the board was made from.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sup, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "soldering",
  path: "boards",
  title: "Soldering: how metal joins metal",
  minutes: 30,
  wonder: { figure: "solder-joint", say: "Two joints, made the same way but one. On the left the iron heats the pad and the leg together, and the solder flows into a smooth fillet. On the right it heats only the leg: the pad stays cold and the solder never sticks to it." },
  steps: [
    { say: "Safety first, every time. The tip of a soldering iron is at 300 °C or more: hold it by the handle and put it back in its stand. The smoke is flux fumes: work with air moving, a window open or a fan pulling it away. Wash your hands after using solder with lead in it, and do not eat at the bench. Wear eye protection when you clip legs: a cut leg flies." },
    { say: "Solder is a metal that melts at a low temperature, so it can join parts without melting them. Tin-lead solder (63 % tin, 37 % lead) melts at 183 °C. Lead-free solder (tin with a little silver and copper, SAC) melts at about 217 to 220 °C. Copper melts at 1085 °C, so it stays solid.",
      term: { word: "solder", means: "an alloy, mostly tin, that melts well below the metals it joins and wets them when it is molten." } },
    { say: "Copper in air grows a thin skin of oxide. Molten solder will not stick to oxide: it pulls up into a ball. Flux is a chemical, in the core of the solder wire, that cleans the oxide away as it warms, just before the solder melts.",
      term: { word: "flux", means: "a cleaner (often made from pine rosin) that removes oxide from hot metal, so that solder can touch the metal itself." } },
    { say: "When clean molten solder touches clean hot copper, it spreads over it. This is wetting. Tin and copper then react at the boundary and make a very thin layer of a new compound (mostly Cu₆Sn₅). That layer is the joint. Solder is not glue: it joins because it bonds with both metals.",
      term: { word: "wetting", means: "molten solder spreading over a metal and bonding with it, instead of sitting on top as a ball." } },
    { say: "So heat the metal, not the solder. Touch the iron to the pad and the leg together. After a second or two, feed the solder wire to the joint (not to the iron). It melts on the hot metal, flows round the leg and down the hole. Take the solder away, then the iron. Do not move the part while it sets.", figure: "solder-joint" },
    { say: "A good joint is smooth and shiny (lead-free solder is a little duller) and makes a concave cone round the leg: a fillet. A cold joint is lumpy or grey, or balls up with a gap under it: the pad was not hot enough to wet. A bridge is solder joining two pads that should not be joined: a short circuit.",
      term: { word: "fillet", means: "the smooth, concave cone of solder between a pad and a part's leg in a good joint." } },
    { say: "Fit the lowest parts first, so the board can lie flat while you solder: resistors and diodes, then sockets, then film capacitors, then electrolytic capacitors, then the tallest parts. Polarity matters for some parts. The square pad marks pin 1 (Boards A). On a diode, the band is the cathode." },
    { say: "A pad on a big area of copper is hard to heat: the copper conducts the heat away as fast as the iron brings it. Boards with a copper pour join such pads with thin spokes, called a thermal relief, so the pad gets hot. Q Dist has no pour: its ground is traces, so every pad heats about the same.",
      term: { word: "thermal relief", means: "a pad joined to a copper area by a few thin spokes, not all round, so it does not lose heat too fast to solder." } },
  ],
  maths: [
    { say: "The heat Q (in joules) to warm a mass m of copper by ΔT, with copper's specific heat c = 0.385 J/(g·K):", formula: math(v("Q"), o("="), v("m"), v("c"), v("Δ"), v("T")) },
    { say: "The mass of a copper area A that is t thick, with copper's density ρ = 8.96 × 10⁻³ g/mm³:", formula: math(v("m"), o("="), v("ρ"), v("A"), v("t")) },
    { say: "The copper area of a round pad of diameter D round a hole of diameter d:", formula: math(v("A"), o("="), frac(v("π"), n(4)), row(sup(v("D"), n(2)), o("−"), sup(v("d"), n(2)))) },
  ],
  worked: {
    ask: "U1's pads on Q Dist are 1.6 mm across round a 0.8 mm hole, in copper 35 µm (0.035 mm) thick. How much heat does it take to warm one pad's ring of copper by 200 °C? And a 10 mm × 10 mm copper area of the same copper? (Simplification: only the flat copper, not the plated hole, the board, or the heat that flows away while you wait.)",
    steps: [
      { say: "The ring's area:", formula: math(v("A"), o("="), frac(v("π"), n(4)), o("×"), row(sup(n("1.6"), n(2)), o("−"), sup(n("0.8"), n(2))), o("="), n("0.7854"), o("×"), row(n("2.56"), o("−"), n("0.64")), o("="), n("0.7854"), o("×"), n("1.92"), o("="), n("1.508"), u("mm²")) },
      { say: "Its mass:", formula: math(v("m"), o("="), n("8.96"), o("×"), sup(n(10), n("−3")), o("×"), n("1.508"), o("×"), n("0.035"), o("="), n("4.73"), o("×"), sup(n(10), n("−4")), u("g")) },
      { say: "The heat for 200 °C:", formula: math(v("Q"), o("="), n("4.73"), o("×"), sup(n(10), n("−4")), o("×"), n("0.385"), o("×"), n(200), o("="), n("0.036"), u("J")) },
      { say: "The 10 mm × 10 mm area is 100 mm², so:", formula: math(v("Q"), o("="), n(100), o("×"), n("0.035"), o("×"), n("8.96"), o("×"), sup(n(10), n("−3")), o("×"), n("0.385"), o("×"), n(200), o("="), n("2.41"), u("J")) },
      { say: "Compare them, with one more digit kept than printed above (0.0364 J and 2.415 J), so the rounding does not show in the ratio:", formula: math(frac(n("2.415"), n("0.0364")), o("≈"), n("66.3")) },
    ],
    answer: "About 0.036 J for the pad, and about 2.41 J for the area: about 66 times as much. And the area keeps carrying heat away while you wait, which is why a pad on a pour needs a thermal relief, or a bigger tip.",
  },
  problems: [
    { ask: "Your iron is set to 330 °C. How far above the melting point of lead-free SAC solder (taken as 220 °C) and of 63/37 tin-lead (183 °C) is that?", answer: "330 − 220 = 110 °C above SAC; 330 − 183 = 147 °C above tin-lead. The iron must be well above the melting point, because the joint is cooler than the tip." },
    { ask: "C2's pads on Q Dist are 2.0 mm across round a 1.0 mm hole. What is the copper area of one ring, and the heat to warm it by 200 °C in 35 µm copper?", answer: "A = (π/4)(2.0² − 1.0²) = 0.7854 × 3 = 2.356 mm². m = 8.96 × 10⁻³ × 2.356 × 0.035 = 7.39 × 10⁻⁴ g. Q = 7.39 × 10⁻⁴ × 0.385 × 200 = 0.057 J." },
    { ask: "U1's pins are 2.54 mm apart and its pads are 1.6 mm across. How wide is the gap of bare board between two pads? What happens if a blob of solder is wider than that?", answer: "2.54 − 1.6 = 0.94 mm. A blob wider than 0.94 mm can touch both pads: a bridge, which joins two nets that the netlist keeps apart." },
    { ask: "C2 is an electrolytic capacitor. Its pin 1 goes to R2 and its pin 2 to ground. Which leg is +, and how do you find its pad?", answer: "Pin 1 is the + leg: it sits at the higher voltage (R2's side), and pin 2 is at ground. Pin 1 is the square pad. The capacitor's − leg is the one marked with a stripe on its can." },
    { ask: "Put these Q Dist parts in the order you would fit them: the 16 mm pots, the resistors, the 8-pin socket for U1, the electrolytic capacitors, the film capacitors.", answer: "Resistors (lowest), the socket, the film capacitors, the electrolytic capacitors, then the pots (tallest). Each one sits flat while the board lies on it." },
  ],
  check: { say: "Open Circuit Lab, pick Q Dist, press Kit and open bom.csv from the zip. List the parts you would solder in order of height, lowest first, and mark the ones with a polarity (C2, C5, C6, D3, the LED). Then check: which parts go in sockets, so you solder the socket and not the part?", href: "/builder.html" },
  why: { say: "Why are the pads where they are, and that size? The fab files drew them: each pad is a flash in the copper and mask layers, each hole a line in the drill file.", lesson: "fab-files" },
  gear: { say: "Every Q pedal is a through-hole kit you solder: Q Dist's clipping diodes D1 and D2, its tone cap C3 and its op-amp U1 sit in sockets, so you can swap them after the soldering is done.", href: "/builder.html" },
  canNow: "make a good solder joint safely, and tell it from a cold one and a bridge",
  readMore: [
    { name: "MIT OpenCourseWare 6.101: Introductory Analog Electronics Laboratory", href: "https://ocw.mit.edu/courses/6-101-introductory-analog-electronics-laboratory-spring-2007/" },
    { name: "Wikipedia: Solder", href: "https://en.wikipedia.org/wiki/Solder" },
    { name: "Wikipedia: Soldering", href: "https://en.wikipedia.org/wiki/Soldering" },
    { name: "Wikipedia: Through-hole technology", href: "https://en.wikipedia.org/wiki/Through-hole_technology" },
  ],
};
