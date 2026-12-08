// Wire a stack: the Speakers stop on Run the show (#7408), for crew. One stop down: the speaker as a load
// (speaker-load), which says why a box's ohms are nominal and how series and parallel add.
import type { ConceptLesson } from "../concept.ts";
import { frac, math, n, o, row, sub, sup, u, up, v } from "../math.ts";

const Z = (s: string) => sub(v("Z"), up(s));
const P = (s: string) => sub(v("P"), up(s));

export const lesson: ConceptLesson = {
  id: "wire-a-stack",
  path: "ee",
  title: "Wire a stack: the load an amp channel sees",
  minutes: 25,
  wonder: { figure: "stack-wiring", say: "Pick boxes from our gear list, wire them to one amp channel in series or in parallel, and see the load the channel sees and the power each box gets." },
  steps: [
    { say: "On a show, one amp channel often drives more than one box. How you wire the boxes sets the load the channel sees, and that load sets how much power it gives and whether it is safe.",
      term: { word: "amp channel", means: "one output of a power amp, with its own speaker jack. Our rack amp has four; our guitar head has one." } },
    { say: "Each passive box in our gear list has a nominal impedance: the 15\" top and the guitar cab are 8 Ω, the skeletal mid-high horn is 16 Ω, the 18\" tapped horn sub is 4 Ω. The triple 21\" sub is 8/3 Ω, about 2.67 Ω: its three 8 Ω drivers are in parallel inside it. Nominal is a round number, not the box's lowest impedance: the lesson one stop down shows how far a real speaker moves from it.",
      term: { word: "passive box", means: "a speaker with no amp inside it. It needs a power amp and a speaker cable. A powered box has its own amp and takes a line signal." } },
    { say: "Most passive boxes have a second speaker jack, wired straight to the first. A cable from it to the next box links them in parallel: each box has the same voltage across it. The ohms of equal boxes in parallel are one box's ohms divided by the count: two 8 Ω boxes are 4 Ω.",
      term: { word: "link (daisy chain)", means: "a cable from one box's second jack to the next box's input. It puts the boxes in parallel on the channel." } },
    { say: "In series, the channel's current passes through one box and then the next. The ohms add: two 8 Ω boxes are 16 Ω. A plain link cable can't do it: series needs a cable or a panel wired for it, so on a PA it is less common.",
      term: { word: "series wiring", means: "one box's − wire joined to the next box's + wire, so the same current flows through every box in turn." } },
    { say: "Every amp has a lowest load it is rated for: its floor. Our rack amp, a transistor amp, is rated into 8, 4 and 2 Ω, so its floor is 2 Ω. (A tube head works another way: it has taps, not a floor. That comes below.) Under the floor, too much current flows: the amp can overheat, or its protection shuts it down in the middle of the show.",
      term: { word: "floor (minimum load)", means: "the lowest impedance an amp is rated to drive. A load under it draws more current than the output stage is built for." } },
    { say: "Above 8 Ω the amp's output voltage stays about the same, so its power falls as the ohms rise: into 16 Ω it gives half its 8 Ω power. Between its ratings, our gear list draws a straight line from one rating to the next. Our rack amp gives 1150 W into 8 Ω, 1250 W into 4 Ω and only 625 W into 2 Ω: less power into its floor than into 4 Ω." },
    { say: "Equal boxes share the channel's power equally, in series or in parallel. In parallel each box has the same voltage across it; in series each has the same current through it. Change the wiring in the figure and watch the load, the watts and the current move: in parallel, the wire from the amp carries the current of every box, and each branch carries its own share.", figure: "stack-wiring" },
    { say: "The figure takes equal boxes only, but crews do mix them, and then the shares are not equal. In parallel every box has the same voltage, so the lower-ohm box takes more: an 8 Ω top in parallel with a 16 Ω horn takes twice the horn's power. In series every box has the same current, so the higher-ohm box takes more. Series has one more downside: if one box goes open (a burnt voice coil, a loose plug), the current stops and every box in the string goes silent." },
    { say: "A box's rating is the most power it is made to take. A channel can give more than that. Two 16 Ω horns linked on one rack channel see 8 Ω and could get 575 W each, but each is rated for 200 W. Turn the channel down until each box stays under its rating, or the voice coils can burn.",
      term: { word: "rating (of a box)", means: "the continuous power a speaker is made to take, from its spec sheet. Our gear list keeps it next to the box's ohms." } },
    { say: "A tube head (our guitar head, the kind Q Amp models) has no floor. Its output transformer has taps, and you put the load on the tap that matches it. Our gear list rates the head 100 W into 8 Ω or 4 Ω, and we take those two ratings as its two taps. Two 8 Ω cabs in parallel (4 Ω) go on the 4 Ω tap. A load lower than the tap makes the tubes pass more current and run hot. A load higher than the tap makes the transformer's voltage rise, and a large mismatch can arc it. Nothing shuts down to warn you: match the tap.",
      term: { word: "tap", means: "one of the output transformer's speaker connections, each made for one load (4, 8 or 16 Ω). On the matching tap, the tubes see the load they were designed for." } },
    { say: "A tube head must also never run with no load. With nothing on its jack, the output transformer's voltage flies up and can arc and destroy the transformer or the tubes. Plug the cab in before you switch the head on, and never pull it out while the head plays." },
    { say: "So the crew's rule is: work out the load before the cable goes in. Add the boxes up, check the total against the amp's floor (or match a tube head's tap), and then check the power each box gets against its rating. The big triple 21\" subs go one box to a channel." },
  ],
  maths: [
    { say: "For n equal boxes of Z ohms each, in series and in parallel:", formula: math(Z("series"), o("="), v("n"), v("Z"), o(","), Z("parallel"), o("="), frac(v("Z"), v("n"))) },
    { say: "Each of n equal boxes gets an equal share of the channel's power:", formula: math(P("box"), o("="), frac(v("P"), v("n"))) },
    { say: "With unequal boxes, box k gets its share from the voltage it shares (parallel) or the current it shares (series):", formula: math(sub(v("P"), v("k")), o("="), frac(sup(v("V"), n(2)), sub(v("Z"), v("k"))), u("in parallel,"), sub(v("P"), v("k")), o("="), sup(v("I"), n(2)), sub(v("Z"), v("k")), u("in series")) },
    { say: "The voltage and current on the cable, from the power and the load:", formula: math(v("V"), o("="), row(o("√"), row(v("P"), v("Z"))), o(","), v("I"), o("="), frac(v("V"), v("Z"))) },
    { say: "Above 8 Ω, where the amp's voltage holds:", formula: math(v("P"), row(o("("), v("Z"), o(")")), o("="), P("8"), o("×"), frac(n(8), v("Z"))) },
  ],
  worked: {
    ask: "One channel of our rack amp drives the triple 21\" sub (8/3 Ω, rated 6000 W). The crew wants a second one on the same channel. What does the channel see if they link it in parallel? And if they wire the two in series, what power does each sub get, and what are the voltage and current on the cable?",
    steps: [
      { say: "One sub alone is 8/3 Ω, about 2.67 Ω: above the rack amp's 2 Ω floor." },
      { say: "Two linked in parallel:", formula: math(frac(n(1), row(frac(n(3), n(8)), o("+"), frac(n(3), n(8)))), o("="), frac(n(1), n("0.75")), o("≈"), n("1.33"), u("Ω")) },
      { say: "1.33 Ω is under the 2 Ω floor. That is the load the patch checker warns about: don't link them." },
      { say: "Two in series:", formula: math(frac(n(8), n(3)), o("+"), frac(n(8), n(3)), o("="), frac(n(16), n(3)), o("≈"), n("5.33"), u("Ω")) },
      { say: "5.33 Ω is between the 8 Ω and 4 Ω ratings. Our gear list's straight line runs on 1/Z: 1/5.33 = 0.1875 is halfway from 1/8 = 0.125 to 1/4 = 0.25, so the power is halfway from 1150 W to 1250 W:", formula: math(n(1150), o("+"), n("0.5"), o("×"), row(o("("), n(1250), o("−"), n(1150), o(")")), o("="), n(1200), u("W")) },
      { say: "At full power each sub could get half:", formula: math(frac(n(1200), n(2)), o("="), n(600), u("W"), o(","), u("well under its 6000 W")) },
      { say: "The cable:", formula: math(v("V"), o("="), row(o("√"), row(n(1200), o("×"), n("5.333"))), o("="), row(o("√"), n(6400)), o("="), n(80), u("V"), o(","), v("I"), o("="), frac(n(80), n("5.333")), o("="), n(15), u("A")) },
    ],
    answer: "In parallel: 1.33 Ω, under the 2 Ω floor, so the amp can overheat or shut down. In series: 5.33 Ω, 1200 W from the channel at full power, 600 W each, 80 V and 15 A on the cable. The crew's answer is simpler still: one sub to a channel. Simplifications: nominal ohms (a sub's real lowest impedance is lower, one stop down), the amp's watts between its ratings estimated on a straight line, and the cable's own resistance left out.",
  },
  problems: [
    { ask: "Our tube head has two speaker jacks, in parallel, and taps for 8 Ω and 4 Ω. Two of our 8 Ω 4x12 cabs go on it, one from each jack. Which tap, and what does each cab get at full power? What if someone wired the two cabs in series instead?",
      answer: "In parallel: 1 / (1/8 + 1/8) = 4 Ω, so the 4 Ω tap, 100 W, and each cab could get 100 / 2 = 50 W (√(100 × 4) = 20 V across each). In series: 8 + 8 = 16 Ω, above the head's highest tap (8 Ω): no tap matches, the transformer's voltage rises, and nothing shuts down to warn you. Stay in parallel on the 4 Ω tap." },
    { ask: "A rack amp channel has two of our 18\" tapped horn subs (4 Ω each) linked on it. Each sub has a link jack, so someone links a third. What does the channel see, and is it safe?",
      answer: "1 / (1/4 + 1/4 + 1/4) = 4 / 3 ≈ 1.33 Ω, under the rack amp's 2 Ω floor: too much current, and the amp can overheat or shut down. Put the third sub on its own channel." },
    { ask: "Two of our skeletal mid-high horns (16 Ω, rated 200 W) are linked on one rack amp channel. What does the channel see, and what could each horn get at full power?",
      answer: "16 / 2 = 8 Ω, so the channel can give 1150 W, 1150 / 2 = 575 W each, almost three times their 200 W rating. Turn the channel down. On the cable: √(1150 × 8) = √9200 ≈ 95.9 V." },
    { ask: "Two of our 18\" tapped horn subs (4 Ω, rated 1700 W) go on one rack amp channel. Which gives each sub more power, parallel or series?",
      answer: "Parallel: 4 / 2 = 2 Ω, right on the floor, 625 W, so 312.5 W each. Series: 4 + 4 = 8 Ω, 1150 W, so 575 W each. Series gives more here, because this amp is rated for less power into 2 Ω than into 8 Ω." },
    { ask: "Four of our 15\" tops (8 Ω) on one rack amp channel: what does each get in parallel, and in series?",
      answer: "Parallel: 8 / 4 = 2 Ω, 625 W, so 625 / 4 = 156.25 W each. Series: 4 × 8 = 32 Ω, 1150 × 8 / 32 = 287.5 W, so 287.5 / 4 = 71.875, about 71.88 W each." },
  ],
  check: { say: "Open the Speakers page and pick the triple 21\" hybrid horn sub in the Rigs row. Its facts read \"Takes 6000 W at 2.7 ohm\": the 8/3 Ω you used above. Pick the 15\" two-way passive speaker and the skeletal mid-high horn and read their ohms too. Then set the same boxes in this lesson's figure, linked two on a rack amp channel, and see which ones stay above the floor.", href: "/speakers.html",
    then: { say: "Then wire it for real, on the patch Sound Guy Simulator's cabling checks: in your studio, link two triple 21\" subs on one rack amp channel and read the amp's warning (1.33 Ω, under its 2 Ω floor). Then put one sub on each channel.", href: "/jam.html?lesson=subs" } },
  why: { say: "Why is a box's \"8 Ω\" only a nominal number, and how do series and parallel add? That is the speaker as a load, one stop down.", lesson: "speaker-load" },
  gear: { say: "In our gear list, the rack amp is rated 1150, 1250 and 625 W per channel into 8, 4 and 2 Ω, and the guitar head 100 W into 8 or 4 Ω. The patch checker under Sound Guy Simulator's cabling uses these same sums: it adds up the boxes linked on each channel and says so when the load is under the floor.", href: "/speakers.html" },
  canNow: "work out the load a stack puts on an amp channel, check it against the amp's floor and each box's rating, and pick series or parallel",
  readMore: [
    { name: "OpenStax University Physics 2: Resistors in series and parallel", href: "https://openstax.org/books/university-physics-volume-2/pages/10-2-resistors-in-series-and-parallel" },
    { name: "OpenStax University Physics 2: Electrical energy and power", href: "https://openstax.org/books/university-physics-volume-2/pages/9-5-electrical-energy-and-power" },
    { name: "All About Circuits, Vol. I: Series and parallel circuits", href: "https://www.allaboutcircuits.com/textbook/direct-current/chpt-5/simple-parallel-circuits/" },
  ],
};
