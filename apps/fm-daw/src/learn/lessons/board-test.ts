// Testing a board (#7360, Boards B): look, then check continuity net by net against the netlist and look for a short
// from 9 V to ground, all before power; first power through a current limit; then the voltages a working Q Dist must
// show, worked from its own circuit (circuits/q-dist.tsx inside q-box.tsx); then following the signal to a fault.
// The numbers come from figures/boards-b-maths.ts. One stop down: Ohm's law, which every reading here is.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, u, up, v } from "../math.ts";

export const lesson: ConceptLesson = {
  id: "board-test",
  path: "boards",
  title: "Testing a board before and after power",
  minutes: 30,
  wonder: { figure: "board-probe", say: "Q Dist's real board and a meter. Each net lights up in turn. Power off, the meter beeps between two pads of the same net. Power on, it reads the voltage that net must show." },
  steps: [
    { say: "Test before you power a new board. A fault found with the power off costs nothing. The same fault with power on can burn a part or a trace. Start by looking: every part in its place, the right way round, no solder bridges, no joint that is dull and lumpy." },
    { say: "Then check continuity with a multimeter. In this mode it puts a small current through its probes and beeps if the resistance between them is low: most meters beep below some tens of ohms (the level differs from meter to meter). Touch two pads of one net from the netlist: it must beep. Touch pads of two nets that are not joined: it must not.",
      term: { word: "continuity", means: "an unbroken path for current between two points. A meter's continuity mode beeps when the resistance between its probes is below some tens of ohms." } },
    { say: "The most important check is from the supply to ground. On Q Dist, put the probes on V9 and ground. It must not beep. A reading near 0 Ω is a short: do not power the board.",
      term: { word: "short", means: "a path of very low resistance where there should not be one, often a solder bridge. Across a supply, it lets a large current flow." } },
    { say: "Switch the meter to ohms and take the op-amp out of its socket. The reading climbs as the meter charges the capacitors, and settles at 20 kΩ: the two bias resistors R6 and R7 in series, the only path for DC from V9 to ground." },
    { say: "Power it the first time from a bench supply with a current limit. Set the limit a little above what the board should draw. A good Q Dist draws about 3.3 mA with the effect on, so a limit of 20 mA (an example) is safe. If the board hits the limit, the supply holds the current there and its voltage falls: something is wrong, and nothing burns.",
      term: { word: "current limit", means: "a setting on a bench supply: the most current it will give. Above it, it lowers its voltage instead of giving more current." } },
    { say: "Now measure DC voltages, with the black probe on ground. Q Dist's 9 V comes in through D3, a Schottky diode. It lets current in only the right way, so a reversed adapter does nothing. It drops a little voltage, so V9 sits a little below 9 V.", figure: "board-probe",
      term: { word: "Schottky diode", means: "a diode made of a metal against silicon. Its forward drop is lower than a silicon diode's (about 0.2 to 0.3 V at a few milliamps, against about 0.6 V); the diode-drop lesson explains a diode's drop." } },
    { say: "R6 and R7 are equal, so the bias VREF is half of V9. The op-amp's inputs and output, and the whole signal path to the tone control, sit at VREF.",
      term: { word: "bias", means: "a steady DC voltage that a signal rides on. On a 9 V pedal it is half the supply, so the signal can swing up and down." } },
    { say: "Why does the whole path sit at VREF? No DC current flows in it. C1 blocks DC at the input. R1 joins the op-amp's + input to VREF, and that input draws almost no current, so no voltage is lost across R1." },
    { say: "C2 blocks DC in the feedback, so the op-amp's DC gain is 1 and its output follows VREF. The diodes D1 and D2 go to VREF, so they have 0 V across them. This is a simplification: the op-amp's tiny input current and offset move these by millivolts.",
      term: { word: "DC gain", means: "how many times an amplifier multiplies a steady (DC) voltage, as against a changing signal. With C2 open to DC, Q Dist's op-amp multiplies DC by 1." } },
    { say: "One net reads low, and the board is fine. U1's + input is at 4.39 V, but it is fed through R1, 1 MΩ. A digital meter has an input resistance of about 10 MΩ, so meter and R1 make a divider, and the meter reads 4.39 × 10 / (10 + 1) = 3.99 V. The meter changes what it measures: on a net fed through a high resistance, expect a low reading.",
      term: { word: "meter loading", means: "a meter drawing current from the circuit it measures, so it reads less than the voltage that is there without it." } },
    { say: "If the voltages are right and the sound is not, follow the signal. Play a note in and listen or look stage by stage: the input, the op-amp's output (louder), the diodes' node (flattened), the tone node (smoother), the output. The fault is between the last good stage and the first bad one.",
      term: { word: "signal tracing", means: "finding a fault by checking the signal at each stage in order, from input to output." } },
  ],
  maths: [
    { say: "A divider of two resistors from V9 to ground gives, at its middle:", formula: math(sub(v("V"), up("REF")), o("="), sub(v("V"), n(9)), frac(sub(v("R"), n(7)), row(sub(v("R"), n(6)), o("+"), sub(v("R"), n(7))))) },
    { say: "A diode's forward drop at a current I, from the diode equation (the sim's model: Iₛ = 1 µA, n = 1.05, V_T = 25.85 mV at 300 K):", formula: math(sub(v("V"), up("D")), o("="), v("n"), sub(v("V"), up("T")), up("ln"), row(o("("), n(1), o("+"), frac(v("I"), sub(v("I"), up("S"))), o(")"))) },
    { say: "A meter of input resistance R_m on a net at V fed through R_s reads less: the two make a divider.", formula: math(sub(v("V"), up("read")), o("="), v("V"), frac(sub(v("R"), up("m")), row(sub(v("R"), up("m")), o("+"), sub(v("R"), up("s"))))) },
    { say: "The supply current is the sum of what each part draws (Kirchhoff's current law):", formula: math(v("I"), o("="), sub(v("I"), up("U1")), o("+"), frac(sub(v("V"), n(9)), row(sub(v("R"), n(6)), o("+"), sub(v("R"), n(7)))), o("+"), frac(row(sub(v("V"), n(9)), o("−"), sub(v("V"), up("LED"))), sub(v("R"), n(9)))) },
  ],
  worked: {
    ask: "Q Dist runs on a 9 V adapter with the effect on. R6 = R7 = 10 kΩ, the LED's resistor R9 = 4.7 kΩ, D3 is a 1N5817. What do V9 and VREF read, and what current does the board draw? Take the TL071's typical 1.4 mA from its data sheet, and the red LED's drop from the app's own LED model at its current: 1.81 V at about 1.48 mA.",
    steps: [
      { say: "With no drop in D3, the divider would give exactly half:", formula: math(sub(v("V"), up("REF")), o("="), n(9), u("V"), o("×"), frac(n(10), row(n(10), o("+"), n(10))), o("="), n("4.5"), u("V")) },
      { say: "D3 drops a little. At about 3.32 mA (the current we will find), with the sim's Schottky model (made for its sister part, the B5819W: a simplification):", formula: math(sub(v("V"), up("D")), o("="), n("1.05"), o("×"), n("0.02585"), o("×"), up("ln"), row(o("("), n(1), o("+"), n(3320), o(")")), o("="), n("0.02714"), o("×"), n("8.108"), o("="), n("0.22"), u("V")) },
      { say: "So V9 and VREF are:", formula: math(sub(v("V"), n(9)), o("="), n(9), o("−"), n("0.22"), o("="), n("8.78"), u("V"), o(","), sub(v("V"), up("REF")), o("="), frac(n("8.78"), n(2)), o("="), n("4.39"), u("V")) },
      { say: "The divider's current, then the LED's:", formula: math(frac(n("8.78"), n("20000")), o("="), n("0.439"), u("mA"), o(","), frac(row(n("8.78"), o("−"), n("1.81")), n("4700")), o("="), frac(n("6.97"), n("4700")), o("="), n("1.483"), u("mA")) },
      { say: "Add them up with the op-amp:", formula: math(v("I"), o("="), n("1.4"), o("+"), n("0.439"), o("+"), n("1.483"), o("="), n("3.322"), u("mA")) },
    ],
    answer: "V9 ≈ 8.78 V and VREF ≈ 4.39 V (not quite 4.5 V, because of D3's 0.22 V). The board draws about 3.32 mA, which agrees with the current we took for D3's drop. A meter that reads VREF between 4.3 V and 4.5 V says the bias is right.",
  },
  problems: [
    { ask: "With the effect bypassed, the LED is off. What does Q Dist draw then?", answer: "1.4 + 0.44 = 1.84 mA: the op-amp and the divider. (D3's drop is a little less at this current, about 0.20 V, so V9 ≈ 8.80 V and the divider draws 0.44 mA.)" },
    { ask: "R7 was fitted as 1 kΩ instead of 10 kΩ (brown-black-red, not brown-black-orange). What does VREF read, with V9 = 8.78 V?", answer: "VREF = 8.78 × 1 / (10 + 1) = 8.78 / 11 = 0.80 V. The op-amp's inputs sit far too low, so the signal clips hard on one side." },
    { ask: "A Q Dist trace is 0.15 mm wide and 30 mm long, in 35 µm copper (1.68 × 10⁻⁸ Ω·m ÷ 35 µm = 0.48 mΩ a square). What is its resistance? Will the meter beep across it?", answer: "30 / 0.15 = 200 squares; 200 × 0.48 = 96 mΩ, about 0.1 Ω. That is far below a meter's beep level of some tens of ohms, so it beeps. The meter's own leads add a few tenths of an ohm too." },
    { ask: "You power a new board through a 20 mA limit. The supply shows 20 mA and its voltage drops to 0.6 V. What does that tell you, and what do you check first?", answer: "The board wants more than 20 mA: a short, or a part in backwards. Turn it off and check V9 to ground with the meter: look for a solder bridge or a reversed electrolytic capacitor (C5, C6)." },
    { ask: "On U1's pin 3 (its + input, fed from VREF through R1 = 1 MΩ) your meter reads 3.99 V, but VREF itself reads 4.39 V. Is the board faulty? What would a meter with 1 MΩ input resistance read?", answer: "Not faulty: the meter (about 10 MΩ) and R1 make a divider: 4.39 × 10 / (10 + 1) = 3.99 V. With a 1 MΩ meter: 4.39 × 1 / (1 + 1) = 2.20 V (2.195 V). The op-amp's input itself draws almost nothing, so without the meter the pin sits at 4.39 V." },
    { ask: "Your pedal makes no sound. The signal is good at U1's output, and at the diodes' node, but gone at TONE. Where is the fault?", answer: "Between the diodes' node and TONE: R5 (an open joint or a wrong value) or C3 shorted to ground. Check R5's joints and its resistance first." },
  ],
  check: { say: "Open Circuit Lab, pick Q Dist and trace the signal: probe IN, then U1's output, then the diodes' node (R4, D1, D2, R5), then TONE, and watch the scope at each. The note grows at U1, flattens at the diodes and smooths at TONE: that order is what signal tracing checks on a real board.", href: "/builder.html" },
  why: { say: "Why is VREF half of V9, and why does a trace read 0.1 Ω? Each reading is Ohm's law: the current a resistance lets through for a voltage.", lesson: "ohms-law" },
  gear: { say: "Every Q pedal has the same 9 V input, the same D3 and the same 4.5 V bias as Q Dist, because they all sit in the same box design around their own circuit: learn these readings once and they work on all of them.", href: "/builder.html" },
  canNow: "check a board before power, power it safely, and read the voltages it must show",
  readMore: [
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "MIT OpenCourseWare 6.101: Introductory Analog Electronics Laboratory", href: "https://ocw.mit.edu/courses/6-101-introductory-analog-electronics-laboratory-spring-2007/" },
    { name: "Wikipedia: Multimeter", href: "https://en.wikipedia.org/wiki/Multimeter" },
    { name: "All About Circuits: Volume I, DC (free textbook)", href: "https://www.allaboutcircuits.com/textbook/direct-current/" },
  ],
};
