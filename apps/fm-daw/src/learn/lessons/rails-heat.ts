// Rails and heat: Circuits advanced B (#7358). One stop down: power is V times I (ohms-law).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const V = (s: string) => sub(v("V"), up(s));
const P = (s: string) => sub(v("P"), up(s));
const T = (s: string) => sub(v("T"), up(s));
const th = (s: string) => sub(v("θ"), up(s));

export const lesson: ConceptLesson = {
  id: "rails-heat",
  path: "ee",
  title: "Supply rails, heat and heatsinks",
  minutes: 30,
  wonder: { figure: "heat-chain", say: "Heat leaves a transistor the way current leaves a battery: through resistances in a chain. Turn the heat up and watch each step get hotter." },
  steps: [
    { say: "An amp's output can't swing past the voltages that feed it. Those supply voltages are its rails: a transistor power amp usually has two, one positive and one negative, such as ±44 V.",
      term: { word: "rail", means: "a fixed supply voltage that feeds a stage, drawn as a line across the top or the bottom of a schematic. The output swings between the rails." } },
    { say: "To give 100 W into 8 Ω, the output must reach a 40 V peak. The devices can't swing all the way to the rail: a few volts stay across them and their emitter resistors. So the rails must be the peak plus a few volts of headroom, about ±44 V for 100 W into 8 Ω.",
      term: { word: "headroom", means: "the voltage between the highest point the output needs to reach and the rail. Without it, the tops of the wave are cut flat (clipping)." } },
    { say: "Energy is not lost: every watt the supply gives goes to the speaker or turns to heat. Heat in the amp is the power in minus the power out." },
    { say: "In a class B or AB stage, the heat is worst at part volume, not at full. At full swing the device has little voltage across it while the large current flows; with no signal there is no current. Between the two, both are large. For an ideal class B stage the worst is 2·Vcc²/(π²R), about 40 % of its full power, at a peak of 2/π (64 %) of the rail." },
    { say: "Heat flows from hot to cold, the way current flows from high voltage to low. Each layer it crosses has a thermal resistance, in degrees per watt. Ohm's law for heat is: temperature difference = power × thermal resistance.", figure: "heat-chain",
      term: { word: "thermal resistance", means: "how many degrees hotter one side of a part gets for each watt flowing through it, in °C/W. Its symbol is θ (theta)." } },
    { say: "The chain from the silicon to the air has three steps: from the junction to the device's case (θjc, set by the part), from the case to the heatsink (θcs, a thin pad or paste) and from the heatsink to the air (θsa, the heatsink you choose).",
      term: { word: "junction", means: "here, the hot silicon inside the device. Silicon power parts are rated to a top junction temperature, often 150 °C; good designs stay well under it." } },
    { say: "The resistances are in series, so they add. The junction's temperature is the air's plus the power times the sum. You pick a heatsink with a θsa small enough to keep the junction under its limit on the hottest day.",
      term: { word: "heatsink", means: "a metal block with fins that spreads heat into the air. A bigger one, or one with a fan, has a smaller θsa." } },
    { say: "The supply is not perfect: its transformer, its rectifier and its wires have resistance. When the amp draws a large current, the rail falls by that current times the resistance. This is sag. When the current falls again, the rail comes back.",
      term: { word: "sag", means: "the drop in a supply's voltage while it delivers a large current, because the supply has resistance." } },
    { say: "Sag lowers the ceiling that the wave can reach, so a loud chord comes out a little squashed and then recovers. A tube rectifier has more resistance than silicon diodes, so a tube-rectified amp sags more. Many players like that feel." },
  ],
  maths: [
    { say: "The rails for a power P into R: the peak voltage, plus headroom:", formula: math(V("rail"), o("≥"), sub(v("V"), up("peak")), o("+"), V("headroom"), o(","), sub(v("V"), up("peak")), o("="), row(o("√"), row(n(2), v("P"), v("R")))) },
    { say: "Heat is the power in minus the power out:", formula: math(P("heat"), o("="), P("supply"), o("−"), P("out")) },
    { say: "An ideal class B stage on rails of ±Vcc into R: its worst heat (both devices), at a peak of 2Vcc/π:", formula: math(P("heat,max"), o("="), frac(row(n(2), sup(V("cc"), n(2))), row(sup(v("π"), n(2)), v("R")))) },
    { say: "Ohm's law for heat, the chain from the junction to the air:", formula: math(T("j"), o("="), T("air"), o("+"), v("P"), o("·"), row(o("("), th("jc"), o("+"), th("cs"), o("+"), th("sa"), o(")"))) },
    { say: "Sag: a supply with resistance R_s, delivering a current I more than at idle:", formula: math(V("rail"), o("="), sub(v("V"), n(0)), o("−"), v("I"), sub(v("R"), up("s"))) },
  ],
  worked: {
    ask: "A 100 W into 8 Ω class B stage runs on ±40 V (an ideal one: no headroom, no idle current). Both output transistors share one heatsink. Each has θjc = 0.7 °C/W and sits on a pad of θcs = 0.2 °C/W (typical values, not one part's sheet). Inside a hot rack the air is 40 °C, and we keep the junctions at 125 °C or under. What is the largest θsa the heatsink can have?",
    steps: [
      { say: "The worst heat, both devices together:", formula: math(P("heat,max"), o("="), frac(row(n(2), o("×"), sup(n(40), n(2))), row(sup(v("π"), n(2)), o("×"), n(8))), o("="), frac(n(3200), n("78.96")), o("≈"), n("40.53"), u("W")) },
      { say: "That is 40.53 / 100 ≈ 40 % of full power. Each device takes half: 40.53 / 2 ≈ 20.26 W." },
      { say: "Each device's own path, junction to case to sink, is 0.7 + 0.2 = 0.9 °C/W, so each junction sits above the heatsink by:", formula: math(n("20.26"), u("W"), o("×"), n("0.9"), u("°C/W"), o("≈"), n("18.24"), u("°C")) },
      { say: "The heatsink carries both devices' heat, 40.53 W, to the air. It may get to 125 − 18.24 = 106.76 °C, which is 106.76 − 40 = 66.76 °C above the air:", formula: math(th("sa"), o("≤"), frac(row(n("66.76"), u("°C")), row(n("40.53"), u("W"))), o("≈"), n("1.65"), u("°C/W")) },
      { say: "Pick a heatsink of 1.2 °C/W, under the limit. Check: the sink is 40 + 40.53 × 1.2 = 40 + 48.64 = 88.64 °C, and the junctions 88.64 + 18.24 = 106.88 °C." },
    ],
    answer: "The heatsink must be 1.65 °C/W or less. With a 1.2 °C/W one, the sink runs at about 88.6 °C and the junctions at about 106.9 °C, under the 125 °C we allowed. Simplifications: an ideal class B stage at its worst steady level, and steady state (the temperatures once they have settled). Music is not a steady sine, so real heat is usually less.",
  },
  problems: [
    { ask: "An amp's rails are ±44 V and its output stage needs 4 V of headroom. What is the most it can give into 8 Ω? And into 4 Ω, if the supply keeps its voltage?", answer: "The peak is 44 − 4 = 40 V, which is 40 / √2 ≈ 28.3 V RMS. Into 8 Ω: 28.3² / 8 = 800 / 8 = 100 W. Into 4 Ω: 800 / 4 = 200 W, and the peak current doubles from 5 A to 10 A. (In practice, the supply sags more under that current, so it is less.)" },
    { ask: "A class B stage on ±30 V drives 8 Ω. What is its worst heat, and at what peak voltage does it come?", answer: "P = 2 × 30² / (π² × 8) = 1800 / 78.96 ≈ 22.8 W, at a peak of 2 × 30 / π ≈ 19.1 V." },
    { ask: "A transistor makes 30 W of heat. θjc = 0.7, θcs = 0.2 and θsa = 2 °C/W, and the air is 25 °C. What is the junction temperature?", answer: "Tj = 25 + 30 × (0.7 + 0.2 + 2) = 25 + 30 × 2.9 = 25 + 87 = 112 °C." },
    { ask: "Q Amp's tube heads run their power tubes from B+ = 450 V (packages/gear/src/circuit/power.ts). Q Brit 3's supply has 250 Ω of resistance and Q Triple's 60 Ω. A loud chord draws 0.1 A more than idle. How far does each supply fall?", answer: "Q Brit 3: 450 − 0.1 × 250 = 450 − 25 = 425 V. Q Triple: 450 − 0.1 × 60 = 450 − 6 = 444 V. Q Brit 3 sags four times as far, so it squashes more on a loud chord." },
    { ask: "Our PA rack amp's sheet (in our gear list as the 4 × 1250 W rack amp) gives 1667 W out at one third of full power into 4 Ω, with 500 W of heat. How efficient is the whole amp there, supply and all?", answer: "It draws 1667 + 500 = 2167 W. η = 1667 / 2167 ≈ 76.9 %. That is for the whole amp, its supply and fans with it, at a part level, so it is well under an output stage's best." },
  ],
  check: { say: "Open Q Amp, pick Q Brit 3, set one screen to Scope and play the riff at Master 9. On each loud chord the peaks come out a little squashed, then the level comes back over about a tenth of a second: that is the 450 V supply sagging through its 250 Ω. Switch to Q Triple (60 Ω, diode-style) and play the same: it holds its peaks better.", href: "/amp.html" },
  why: { say: "Why does a device with volts across it and amps through it get hot? Because power is volts times amps, and in a resistance that power is heat: Ohm's law and power, one stop down.", lesson: "ohms-law" },
  gear: { say: "Each of Q Amp's heads has its supply's resistance as a number, from 60 Ω (Q Triple) to 250 Ω (Q Brit 3 and Q Clean T), on a 450 V B+ (packages/gear/src/circuit/heads.ts and power.ts). In our gear list, the guitar amp head draws 60 W from the mains at idle: that is all heat.", href: "/amp.html" },
  canNow: "size an amp's rails, find its worst heat, choose a heatsink with thermal resistances and explain sag",
  readMore: [
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "OpenStax University Physics 2: Heat transfer methods", href: "https://openstax.org/books/university-physics-volume-2/pages/1-6-mechanisms-of-heat-transfer" },
    { name: "All About Circuits, Vol. III: Amplifier classes", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-4/amplifier-class-operation/" },
    { name: "MIT OpenCourseWare 2.51: Intermediate Heat and Mass Transfer", href: "https://ocw.mit.edu/courses/2-51-intermediate-heat-and-mass-transfer-fall-2008/" },
  ],
};
