// Power amp classes: Circuits advanced B (#7358). One stop down: how a transistor amplifies (bjt).
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const V = (s: string) => sub(v("V"), up(s));
const I = (s: string) => sub(v("I"), up(s));
const P = (s: string) => sub(v("P"), up(s));

export const lesson: ConceptLesson = {
  id: "power-amp-classes",
  path: "ee",
  title: "Power amp classes: A, B, AB and D",
  minutes: 30,
  wonder: { figure: "power-classes", say: "One sine wave, four ways to carry it to the speaker. Watch how much of the supply's power reaches the speaker and how much turns to heat." },
  steps: [
    { say: "A power amp's last stage is its output stage. It takes a signal of a few volts and drives the speaker with tens of volts and several amperes. Its parts are big transistors (or tubes) called the output devices.",
      term: { word: "output stage", means: "the last part of an amplifier: the devices that pass the large current to the speaker. Every stage before it only makes the voltage bigger." } },
    { say: "The power to the speaker is V²/R, where V is the RMS voltage across it and R its resistance.",
      term: { word: "RMS", means: "root mean square: the steady (DC) value that would make the same heat in a resistor. For a sine wave it is the peak ÷ √2, about 0.707 × the peak." } },
    { say: "A sine wave's RMS voltage is its peak divided by √2. For 100 W into 8 Ω the RMS voltage is √(100 × 8) = 28.3 V, so the peak is 28.3 × √2 = 40 V." },
    { say: "The current is the voltage divided by the resistance: 28.3 / 8 = 3.54 A RMS, and 40 / 8 = 5 A at the peak." },
    { say: "The output stage runs from its supply rails, usually one positive and one negative. Vcc is the usual name for each rail's size, so the rails are +Vcc and −Vcc, such as ±40 V.",
      term: { word: "rail", means: "a fixed supply voltage that feeds a stage. The output can swing up to the positive rail and down to the negative one, and no further." } },
    { say: "The output devices sit between the rails and the speaker. Whatever voltage the speaker does not get, the device has across it, while the current flows through it. Volts times amps in the device is heat.",
      term: { word: "efficiency", means: "the power to the load divided by the power taken from the supply, as a per cent. The rest is heat in the amp." } },
    { say: "The way the devices share the wave is the amp's class. It sets how much heat the amp makes, and how clean it is.",
      term: { word: "class", means: "a name for how an output stage's devices conduct over each cycle: all of it (A), half each (B), a bit more than half (AB), or switched fully on and off (D)." } },
    { say: "Class A: one device carries the whole wave and never turns off. It idles at a large current, so the signal only moves the current up and down around it. It is clean, but it makes heat even when nothing plays. At best it is 25 % efficient when a resistor from the supply carries its idle current (a resistor feed), and 50 % when a transformer does.", figure: "power-classes" },
    { say: "Class B: two devices, one for each half. The top one pushes current into the speaker on the positive half; the bottom one pulls it out on the negative half. Each is off for half the time, so the heat falls a lot: at best π/4, which is 78.5 %." ,
      term: { word: "push-pull", means: "two devices that take turns: one pushes current into the load on one half of the wave, the other pulls it out on the other half." } },
    { say: "But a transistor needs about 0.65 V between its base and emitter before it conducts. Near zero, where one device hands over to the other, neither is on, and the wave has a small flat step. Its harmonics are high and unpleasant, and it is worst at low volume, where the step is a big part of the wave.",
      term: { word: "crossover distortion", means: "the flat step in a class B output where the wave crosses zero and neither device conducts." } },
    { say: "Class AB: a small idle current, tens of milliamps, keeps both devices just on near zero. The hand-over is smooth and the step is gone, and the heat is still close to class B's. Most transistor and tube power amps, Q Amp's tube heads among them, are class AB.",
      term: { word: "bias", means: "the small steady current or voltage set on a device when no signal plays. In class AB it is the idle current that removes the crossover step." } },
    { say: "Class D: the devices are switches, either fully on (almost no voltage across them) or fully off (almost no current through them). Either way, volts times amps in the device is small. A real stage switches a few hundred thousand times a second, and the share of time it is on follows the wave. That is pulse-width modulation.",
      term: { word: "pulse-width modulation (PWM)", means: "a train of fixed-height pulses whose width carries the signal: wider pulses when the wave is high, narrower when it is low." } },
    { say: "A filter of a coil and a capacitor after the switches removes the switching frequency and leaves the audio wave for the speaker. Class D stages are often over 90 % efficient, which is why big PA amps and powered speakers run cool. (Most of their light weight comes from their switching power supplies, which need no heavy mains transformer, not from the class itself.)" },
    { say: "Every number above is an ideal limit. Real stages lose more: the devices never swing fully to the rails, the resistors in the emitters take a little, and the supply has losses of its own. That is why we say \"at best\"." },
  ],
  maths: [
    { say: "Power into a resistance R, with RMS values; and a sine's RMS from its peak:", formula: math(v("P"), o("="), frac(sup(sub(v("V"), up("rms")), n(2)), v("R")), o(","), sub(v("V"), up("rms")), o("="), frac(sub(v("V"), up("peak")), row(o("√"), n(2)))) },
    { say: "Efficiency, and where the rest goes:", formula: math(v("η"), o("="), frac(P("out"), P("supply")), o(","), P("heat"), o("="), P("supply"), o("−"), P("out")) },
    { say: "Ideal class B on rails of ±Vcc with a peak output Vp: each rail gives a half sine of current with a peak Ip = Vp/R, and a half sine averaged over a whole cycle is Ip/π.", formula: math(P("supply"), o("="), frac(row(n(2), V("cc"), sub(v("V"), up("p"))), row(v("π"), v("R"))), o(","), v("η"), o("="), frac(v("π"), n(4)), frac(sub(v("V"), up("p")), V("cc"))) },
    { say: "So at full swing (Vp = Vcc) class B is at best π/4. Class A with a resistor feed draws the same from the supply at every level, and at full swing gets at best a quarter of it to the load:", formula: math(sub(v("η"), up("B,max")), o("="), frac(v("π"), n(4)), o("≈"), n("78.5"), u("%"), o(","), sub(v("η"), up("A,max")), o("="), n(25), u("%")) },
    { say: "Class AB adds its idle current Iq, flowing from one rail to the other. A simplification: we add it at every level, though near full swing most of it is taken into the signal current, so this is a little high:", formula: math(P("supply"), o("="), frac(row(n(2), V("cc"), sub(v("V"), up("p"))), row(v("π"), v("R"))), o("+"), n(2), V("cc"), I("q")) },
  ],
  worked: {
    ask: "The guitar amp head in our gear list is rated 100 W into 8 Ω. Take an ideal class B transistor stage on ±40 V rails doing the same job. At full power and at a quarter of the voltage (6.25 W), what does it draw, what does it waste, and how efficient is it?",
    steps: [
      { say: "Full power: 100 W into 8 Ω is a 40 V peak, so the rails just reach it (Vp = Vcc = 40 V). The supply gives:", formula: math(P("supply"), o("="), frac(row(n(2), o("×"), n(40), o("×"), n(40)), row(v("π"), o("×"), n(8))), o("="), frac(n(3200), n("25.13")), o("≈"), n("127.3"), u("W")) },
      { say: "Heat and efficiency at full power:", formula: math(P("heat"), o("="), n("127.3"), o("−"), n(100), o("="), n("27.3"), u("W"), o(","), v("η"), o("="), frac(n(100), n("127.3")), o("≈"), n("78.5"), u("%")) },
      { say: "A quarter of the voltage is a 10 V peak. The power goes as the square: (10/40)² × 100 W = 6.25 W. The supply gives:", formula: math(P("supply"), o("="), frac(row(n(2), o("×"), n(40), o("×"), n(10)), row(v("π"), o("×"), n(8))), o("="), frac(n(800), n("25.13")), o("≈"), n("31.83"), u("W")) },
      { say: "Heat and efficiency at a quarter of the voltage:", formula: math(P("heat"), o("="), n("31.83"), o("−"), n("6.25"), o("≈"), n("25.6"), u("W"), o(","), v("η"), o("="), frac(n("6.25"), n("31.83")), o("≈"), n("19.6"), u("%")) },
      { say: "Check with η = (π/4)(Vp/Vcc): 0.7854 × 10/40 = 0.7854 × 0.25 ≈ 19.6 %. It agrees." },
    ],
    answer: "At 100 W it draws 127.3 W and wastes 27.3 W (78.5 %). At 6.25 W it draws 31.83 W and wastes 25.6 W (19.6 %): turned down, class B gets less efficient, but the heat stays about the same. Simplification: an ideal stage, swinging all the way to its rails, with no idle current.",
  },
  problems: [
    { ask: "A 50 W head plays a sine into an 8 Ω cab. What are the RMS voltage, the peak voltage and the RMS current?", answer: "V = √(50 × 8) = √400 = 20 V RMS. Peak = 20 × √2 ≈ 28.3 V. I = 20 / 8 = 2.5 A RMS. Check: 20 × 2.5 = 50 W." },
    { ask: "A class A stage with a resistor feed is to give 100 W at its best efficiency. What does it draw from the supply, and what does it turn to heat when nothing plays?", answer: "At best 25 %: 100 / 0.25 = 400 W from the supply, at every level. With nothing playing, all 400 W is heat. That is why class A power amps are rare and hot." },
    { ask: "The ideal class B stage of the worked example (±40 V, 8 Ω) plays at half its peak voltage, 20 V. What are the output power, the supply power and the efficiency?", answer: "Out = 20² / (2 × 8) = 400 / 16 = 25 W. Supply = 2 × 40 × 20 / (π × 8) = 1600 / 25.13 ≈ 63.7 W. η = 25 / 63.7 ≈ 39.3 %, which is π/4 × 1/2 = 39.27 %." },
    { ask: "That stage is made class AB with an idle current of 50 mA. How much more does it draw from the supply, at any level?", answer: "The idle current flows from +40 V to −40 V, across 80 V: 80 V × 0.05 A = 4 W more, also at idle. At full power the draw is 127.3 + 4 = 131.3 W, and the efficiency falls from 78.5 % to 100 / 131.3 ≈ 76.2 %. (A simplification: near full swing most of the idle current is part of the signal current, so the real cost there is less.)" },
    { ask: "A class D stage puts out 100 W and is 93 % efficient. How much heat does it make? Compare it with the class B stage's 27.3 W.", answer: "Supply = 100 / 0.93 ≈ 107.5 W, so heat = 107.5 − 100 = 7.5 W. That is about 3.6 times less than class B's 27.3 W (27.3 / 7.5 ≈ 3.6), so the heatsink can be much smaller." },
    { ask: "Why is crossover distortion worse at low volume than at high volume?", answer: "The dead band is the same size, about ±0.65 V, at any volume. On a 40 V peak it is under 2 % of the wave; on a 1 V peak it is 65 %. So the quieter the music, the bigger the step is in proportion." },
  ],
  check: { say: "Open Q Amp and pick Q Clean T, the head with a bias tremolo. Set one screen to Scope, Depth to 10 and Rate to 0, and play the riff with Master low. The tremolo pulls the power tubes' bias colder in each dip; near cutoff the class AB stage acts more like class B, and at the dips the wave's zero crossing gets a step, the crossover notch. At the tops of the throb it is smooth again.", href: "/amp.html" },
  why: { say: "Why does an output transistor need 0.65 V before it turns on, and how does a small base current control a large collector current? That is how a transistor amplifies, one stop down.", lesson: "bjt" },
  gear: { say: "Q Amp's tube heads end in a class AB push-pull stage: one pair of power tubes in Q Brit 3 and Q Clean T, two pairs in Q Lead 50 and Q Triple. The guitar amp head in our gear list is rated 100 W into 8 Ω or 4 Ω.", href: "/amp.html" },
  canNow: "say how class A, B, AB and D stages carry a wave, and work out their power, heat and best efficiency",
  readMore: [
    { name: "MIT OpenCourseWare 6.101: Introductory Analog Electronics Laboratory", href: "https://ocw.mit.edu/courses/6-101-introductory-analog-electronics-laboratory-spring-2007/" },
    { name: "MIT OpenCourseWare 6.002: Circuits and Electronics", href: "https://ocw.mit.edu/courses/6-002-circuits-and-electronics-spring-2007/" },
    { name: "All About Circuits, Vol. III: Amplifier classes and efficiency", href: "https://www.allaboutcircuits.com/textbook/semiconductors/chpt-4/amplifier-class-operation/" },
    { name: "Wikibooks: Electronics / Amplifiers", href: "https://en.wikibooks.org/wiki/Electronics/Amplifiers" },
  ],
};
