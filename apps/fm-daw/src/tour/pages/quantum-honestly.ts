// Tour page "Quantum, honestly." (#7509, brief 13): for the curious, the quantum part under every pedal: bands and
// gaps, why silicon and not copper, tunnelling and breakdown. Each stop is a live Learn figure, its line under "why" is
// the "okay, but why?" answer, and each "Go deeper" link is the lesson it came from. The one new figure is
// `tunnel-hear`: an electron at a wall, each one that gets through a click you hear.
import { conceptHref } from "../../learn/concept.ts";
import type { TourPage } from "../tour.ts";

const BANDS = conceptHref("bands");

export const page: TourPage = {
  id: "quantum-honestly",
  order: 13,
  title: "Quantum, honestly.",
  promise: "The strange rules under every pedal, shown as they are: no magic, no hand-waving, and you can hear one of them.",
  description: "Bands and gaps, why chips are silicon and not copper, tunnelling and breakdown. Each one is a live picture with an honest answer to \"okay, but why?\"",
  hero: {
    figure: "tunnel-hear",
    say: "An electron meets a wall it can't climb, and some get through anyway. Tap Listen: each click is one that made it. Now drag the thickness up a little.",
  },
  sections: [
    {
      id: "bands", kicker: "Bands", title: "One atom has levels. A crystal has bands.", figure: "level-splitting",
      say: [
        "An electron in an atom can only have certain energies, like rungs on a ladder.",
        "Drag the atoms closer, or add more of them. Every rung splits into as many rungs as there are atoms, and with billions they blur into wide bands.",
      ],
      why: "Okay, but why do they split? Two atoms close together share their electrons, and two electrons can't sit in exactly the same state. So each shared level has to become two, one a little lower and one a little higher.",
      more: { name: "Energy bands, the lesson", href: BANDS },
    },
    {
      id: "gaps", kicker: "Gaps", title: "Metal, semiconductor, insulator: it's all in the gap", figure: "band-diagram", set: { mode: "materials" },
      say: [
        "In a metal the bands overlap with no gap, so electrons always have empty room right next to them and move at the smallest push.",
        "In silicon a gap of 1.12 eV sits between the full band and the empty one. In diamond the gap is about 5.5 eV. Switch to germanium and see its gap shrink to 0.66.",
      ],
      why: "Okay, but why does a gap stop current? To move, an electron needs an empty state to move into. A full band has none, and heat at room temperature has only about 0.026 eV to give, far less than the gap, so only a very few jump it.",
      more: { name: "Energy bands, the lesson", href: BANDS },
    },
    {
      id: "silicon", kicker: "Why silicon", title: "Copper always conducts. Silicon can be told when.", figure: "toy-conduct", set: { stuff: "silicon" },
      say: [
        "Pick copper, silicon or plastic and switch the battery on.",
        "Copper's free crowd always flows. Plastic holds every electron. Silicon lets a trickle through, from the few bonds that shake loose.",
      ],
      why: "Okay, but why not use copper? You can't turn copper off: it has about one free electron per atom, all the time. Silicon has almost none, so a pinch of phosphorus or boron, or a voltage on a gate, decides how much flows. That control is a diode, a transistor and a pedal.",
      more: { name: "Silicon, the lesson", href: conceptHref("silicon") },
    },
    {
      id: "tunnel", kicker: "Tunnelling", title: "Through the wall, not over it", figure: "tunnel-hear", set: { width: "0.8" },
      say: [
        "This wall is 0.8 nm thick, a few atoms. Almost nothing gets through, so Listen is nearly silent.",
        "Drag the thickness down to 0.3 nm and the clicks come back as a crackle. A few tenths of a nanometre is the difference between none and lots.",
      ],
      why: "Okay, but why can it pass at all? An electron is a wave, and a wave doesn't stop dead at a wall. It shrinks inside it, exponentially. If the wall ends before the wave has shrunk to nothing, what's left carries on out the far side.",
      more: { name: "Breakdown and tunnelling, the lesson", href: conceptHref("breakdown") },
    },
    {
      id: "breakdown", kicker: "Breakdown", title: "Turn a diode round and push until it gives", figure: "avalanche", set: { supply: "11.8" },
      say: [
        "This is a 12 V Zener diode, wired backwards on purpose. Below 12 V only a tiny leak gets through.",
        "Raise the supply. Near 12 V one fast carrier knocks a new pair loose, then those two knock loose two more, and the current runs away until the resistor holds it.",
      ],
      why: "Okay, but why doesn't it burn out? It holds its voltage and the resistor sets the current, so it's safe while it stays cool. In thin, heavily doped junctions under about 5 V, the breakdown is tunnelling instead: the electrons go straight through the junction, like the wall above.",
      more: { name: "Breakdown and tunnelling, the lesson", href: conceptHref("breakdown") },
    },
  ],
  forWho: [
    "Anyone who has heard \"it's quantum\" and wanted the real answer.",
    "Students between a physics class and a first circuit.",
    "Guitar players who want to know what a diode is really doing to their sound.",
    "Teachers who want a picture that is honest about what is a model.",
  ],
  tryIt: {
    name: "Start the bands lesson",
    href: BANDS,
    say: "The How it works lessons go one step at a time, from energy bands to the PN junction to breakdown, with a live figure at every step and a few questions to check yourself.",
  },
};
