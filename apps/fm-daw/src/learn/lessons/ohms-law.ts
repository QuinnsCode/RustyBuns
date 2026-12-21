// Ohm's law and power: Circuit basics (#7358). One stop down: why a material resists at all (bands).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sci, sub, sup, u, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "ohms-law",
  path: "ee",
  title: "Ohm's law and power",
  minutes: 25,
  wonder: { figure: "stretch-wire", say: "Stretch the wire, thin it or heat it, and watch the current and the heat change at once: V = IR, live." },
  steps: [
    { say: "Every material pushes back a little on the charge that flows through it. Copper pushes back very little. Carbon and nichrome push back more. Rubber and glass push back so much that almost no current flows.",
      term: { word: "resistance", means: "how much a part opposes current, measured in ohms (Ω). 1 Ω lets 1 A flow when 1 V is across it." } },
    { say: "For a resistor, the current is in proportion to the voltage across it: twice the voltage gives twice the current. That rule is Ohm's law, V = IR.",
      term: { word: "Ohm's law", means: "V = IR: the voltage across a resistor is its current times its resistance. It holds for resistors and metal wires at a steady temperature." } },
    { say: "Not every part obeys it. An LED or a diode lets almost no current through until the voltage gets near its turn-on voltage, then lets a lot through. We call parts that obey Ohm's law \"ohmic\"." },
    { say: "When current flows through a resistance, the charge loses energy there, and the resistor turns that energy into heat. The energy each second is the power.",
      term: { word: "power", means: "energy each second, measured in watts (W). 1 W is 1 joule each second." } },
    { say: "Power is the voltage times the current. With Ohm's law you can also get it from the current alone or from the voltage alone: P = VI = I²R = V²/R." },
    { say: "A resistor can only get rid of so much heat before it burns. Its rating says how much. The small resistors in a pedal are rated at 1/4 W; a power amp uses big ones rated at 5 W or more.",
      term: { word: "power rating", means: "the most power a part can turn to heat without damage. Good practice is to stay well under it, often at half or less." } },
    { say: "A pot is a resistor with a third contact, the wiper, that slides along it. Between the two end lugs it is always the full value, such as 500 kΩ. The wiper splits it into two parts that add up to that value. Turn the knob and the split moves.",
      term: { word: "pot", means: "a potentiometer: a resistor with a sliding middle contact (the wiper). Volume and tone knobs are pots." } },
    { say: "A wire's resistance comes from its material, its length and its thickness. Twice as long gives twice the resistance. Twice the area of the cut end gives half the resistance.",
      term: { word: "resistivity", means: "how strongly a material resists, for a piece 1 m long and 1 m² in area. Its symbol is ρ (rho) and its unit is the ohm-metre (Ω·m)." } },
    { say: "Heat a metal and its resistance goes up: the hotter atoms shake more and get in the way of the electrons. Nichrome changes only a little, which is why heaters use it. Copper changes more: about 0.4 % for each degree." },
  ],
  maths: [
    { say: "Ohm's law, and the same law solved for the current and for the resistance:", formula: math(v("V"), o("="), v("I"), v("R"), o(","), v("I"), o("="), frac(v("V"), v("R")), o(","), v("R"), o("="), frac(v("V"), v("I"))) },
    { say: "Power, three ways (the last two use Ohm's law):", formula: math(v("P"), o("="), v("V"), v("I"), o("="), sup(v("I"), n(2)), v("R"), o("="), frac(sup(v("V"), n(2)), v("R"))) },
    { say: "A wire of length L, cut-end area A and resistivity ρ:", formula: math(v("R"), o("="), frac(row(v("ρ"), v("L")), v("A"))) },
    { say: "Copper at 20 °C (nichrome is about 65 times higher, 1.1 × 10⁻⁶ Ω·m):", formula: math(v("ρ"), u("copper"), o("≈"), sci("1.68", -8), u("Ω·m")) },
  ],
  worked: {
    ask: "A pedal's LED lights from the 9 V supply through a 4.7 kΩ resistor. The LED takes 2.0 V when lit. What current flows, and how much heat does the resistor make?",
    steps: [
      { say: "We take the LED's voltage as a fixed 2.0 V. That is a simplification: it changes a little with the current. The resistor gets the rest of the 9 V:", formula: math(sub(v("V"), v("R")), o("="), n(9), u("V"), o("−"), n("2.0"), u("V"), o("="), n("7.0"), u("V")) },
      { say: "Ohm's law gives the current through the resistor, which is also the current through the LED:", formula: math(v("I"), o("="), frac(row(n("7.0"), u("V")), row(n(4700), u("Ω"))), o("≈"), n("1.49"), u("mA")) },
      { say: "The resistor's heat, as P = VI:", formula: math(v("P"), o("="), n("7.0"), u("V"), o("×"), n("0.00149"), u("A"), o("≈"), n("0.0104"), u("W")) },
      { say: "Check it with P = I²R:", formula: math(v("P"), o("="), sup(row(o("("), n("0.00149"), u("A"), o(")")), n(2)), o("×"), n(4700), u("Ω"), o("≈"), n("0.0104"), u("W")) },
    ],
    answer: "About 1.49 mA through the LED, and about 10.4 mW of heat in the resistor: 24 times under a 1/4 W rating, so it stays cool.",
  },
  problems: [
    { ask: "A 100 W head plays a sine wave into an 8 Ω speaker. Take the speaker as an 8 Ω resistor (a real one's impedance changes with frequency). What are the RMS voltage and current?", answer: "V = √(PR) = √(100 × 8) = √800 ≈ 28.3 V RMS. I = V / R = 28.3 / 8 ≈ 3.54 A RMS. Check: 28.3 × 3.54 ≈ 100 W." },
    { ask: "A speaker is 10 m from the head, so the copper cable is 20 m there and back. Its cores are 0.75 mm² each. What is the cable's resistance?", answer: "R = ρL / A = 1.68 × 10⁻⁸ Ω·m × 20 m / 0.75 × 10⁻⁶ m² ≈ 0.448 Ω." },
    { ask: "That cable is in the loop with the 8 Ω speaker, so the same current goes through both. What part of the power does the cable turn to heat? And with 2.5 mm² cable?", answer: "With the same current, P = I²R, so the power splits in proportion to the resistance: 0.448 / (8 + 0.448) ≈ 5.3 %. For 2.5 mm²: R = 1.68 × 10⁻⁸ × 20 / 2.5 × 10⁻⁶ ≈ 0.134 Ω, and 0.134 / 8.134 ≈ 1.7 %. Long thin cable wastes power." },
    { ask: "Someone puts a 100 Ω, 1/4 W resistor straight across a 9 V supply. What happens?", answer: "P = V² / R = 81 / 100 = 0.81 W. That is more than three times its 0.25 W rating, so it gets very hot and can burn out." },
    { ask: "A 500 kΩ linear pot has its wiper exactly in the middle. What resistance is between the wiper and each end, and between the two ends?", answer: "250 kΩ from the wiper to each end, and always 500 kΩ between the two ends. (A volume pot is often a log, or audio, taper, where the middle of the turn is not the middle of the resistance.)" },
  ],
  check: { say: "Open Circuit Lab, pick a pedal and put the scope on its output net while the riff plays. Then swap one of its fixed resistors a size up and look again. The swing changes, because that resistor sets a current, and the current through the next parts sets their voltage. Put the stock part back with the reset button.", href: "/builder.html" },
  why: { say: "Why does copper let current through so easily, and glass hardly at all? The answer is in how the electrons in a solid sit in energy bands, and how many of them are free to move.", lesson: "bands" },
  gear: { say: "Q Amp's floor: each pedal's LED has a resistor in series to set its current, and the head's speaker cable carries tens of volts to the cab: 28.3 V RMS for 100 W into 8 Ω.", href: "/amp.html" },
  canNow: "use V = IR and P = VI, size a resistor's power rating, and work out a wire's resistance",
  readMore: [
    { name: "OpenStax University Physics 2: Resistivity and resistance", href: "https://openstax.org/books/university-physics-volume-2/pages/9-3-resistivity-and-resistance" },
    { name: "OpenStax University Physics 2: Ohm's law", href: "https://openstax.org/books/university-physics-volume-2/pages/9-4-ohms-law" },
    { name: "OpenStax University Physics 2: Electrical energy and power", href: "https://openstax.org/books/university-physics-volume-2/pages/9-5-electrical-energy-and-power" },
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "All About Circuits: Direct current (free textbook)", href: "https://www.allaboutcircuits.com/textbook/direct-current/" },
  ],
};

