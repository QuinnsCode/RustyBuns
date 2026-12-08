// The Quantum to stage trailer (#7534): one scene list for the picture, the captions, the scale readout and the music.
// Change a layer here (its words, its length, its order in a cut) and both the zoom (zoom.ts) and the score (score.ts)
// follow: `bun scripts/zoom-trailer.ts` renders both cuts from it again. Pure data and time maths, no DOM.

/** The tempo the picture and the music share: a layer holds the screen for a whole number of beats. */
export const BPM = 66;

export type LayerId = "electron" | "atom" | "lattice" | "junction" | "diode" | "board" | "pedal" | "stage" | "studio" | "event";

export interface Layer {
  id: LayerId;
  /** The caption's head: what is on screen. */
  name: string;
  /** One short line under it. */
  line: string;
  /** How wide the view is when this layer fills it, metres (the readout interpolates between layers in log). */
  across: number;
  /** What is not drawn to that scale, so the caption never claims more than the picture shows. */
  drawn?: string;
  /** Beats it holds the screen. */
  beats: number;
  /** The music's moment at this layer: the Studio swells, the Event opens out wide. */
  music?: "swell" | "wide";
}

/** Every layer, smallest first. A layer's place in this list is its place on the zoom. */
export const LAYERS: readonly Layer[] = [
  { id: "electron", name: "One electron", line: "Never a dot. A cloud of where it may be.", across: 1e-10, drawn: "Nucleus far bigger than life", beats: 8 },
  { id: "atom", name: "One silicon atom", line: "Fourteen electrons. The outer four do the work.", across: 2e-10, drawn: "Nucleus far bigger than life", beats: 8 },
  { id: "lattice", name: "The silicon crystal", line: "Each atom holds four neighbours. Swap one, and a charge gets free.", across: 2e-9, beats: 8 },
  { id: "junction", name: "A PN junction", line: "N meets P. A thin empty strip decides which way current may go.", across: 1.4e-5, beats: 8 },
  { id: "diode", name: "One diode", line: "That junction, sealed in glass.", across: 3e-3, drawn: "Die drawn 3 times its size", beats: 8 },
  { id: "board", name: "The pedal's circuit board", line: "Two diodes clip the wave. That clip is the sound.", across: 3e-2, drawn: "Copper drawn 6 times thicker", beats: 8 },
  { id: "pedal", name: "A distortion pedal", line: "One stomp, and the whole chain under it wakes up.", across: 0.1, beats: 8 },
  { id: "stage", name: "On the board, on the stage", line: "Guitar in, amp out, into the air.", across: 3, beats: 8 },
  { id: "studio", name: "Qollab Studio: Studio", line: "A room of your own. Your friends walk in and play.", across: 8, beats: 8, music: "swell" },
  { id: "event", name: "Qollab: Event", line: "Then the doors open, and the room fills.", across: 40, beats: 8, music: "wide" },
];

export interface Cut {
  id: "out" | "in";
  /** The layers it plays, in order. */
  layers: readonly LayerId[];
  /** Beats of the title card over the first layer before the zoom moves, and of the end card after the last. */
  intro: number;
  outro: number;
  card: { title: string; line: string };
  end: { title: string; line: string };
}

const order = (from: LayerId, to: LayerId): LayerId[] => {
  const a = LAYERS.findIndex((l) => l.id === from), b = LAYERS.findIndex((l) => l.id === to), step = a <= b ? 1 : -1;
  return Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => LAYERS[a + i * step]!.id);
};

/** The two cuts. Out is the lead: electron to stage, on into the Studio and out into an Event. In goes back down. */
export const CUTS: Readonly<Record<Cut["id"], Cut>> = {
  out: {
    id: "out", layers: order("electron", "event"), intro: 4, outro: 8,
    card: { title: "Quantum to stage", line: "Every sound starts smaller than you can see." },
    end: { title: "Qollab Studio", line: "Learn how it works. Build it. Play it together." },
  },
  in: {
    id: "in", layers: order("stage", "electron"), intro: 4, outro: 6,
    card: { title: "Stage to quantum", line: "Go inside the sound." },
    end: { title: "Qollab Studio", line: "Every step of it is a lesson you can touch." },
  },
};

const layer = (id: LayerId) => LAYERS.find((l) => l.id === id)!;
const place = (id: LayerId) => LAYERS.findIndex((l) => l.id === id);

/** Where each layer of a cut starts (beats from the cut's start), and the cut's whole length in beats. */
export function timeline(cut: Cut): { starts: number[]; beats: number } {
  const starts: number[] = [];
  let at = cut.intro;
  for (const id of cut.layers) { starts.push(at); at += layer(id).beats; }
  return { starts, beats: at + cut.outro };
}

export const seconds = (beats: number) => (beats * 60) / BPM;
export const cutSeconds = (cut: Cut) => seconds(timeline(cut).beats);

export interface Frame {
  /** Where the camera is on the zoom: a layer's place in LAYERS, between two while it moves. */
  zoom: number;
  /** Width of the view, metres. */
  across: number;
  /** The layer the caption names (its index in the cut), or -1 during the cards. */
  shown: number;
  /** How far the title card (at the start) and end card are in, 0 to 1 (1 fully on). */
  card: number;
  end: number;
  /** How far into the shown layer's caption, 0 to 1 (for its fade). */
  caption: number;
}

const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k); };

/** The cut at `t` seconds: the zoom moves steadily from each layer to the next across the layer's beats, so it never
 *  stops and never jumps; the readout's width moves in log between the two layers' widths. */
export function frameAt(cut: Cut, t: number): Frame {
  const b = (t * BPM) / 60, { starts, beats } = timeline(cut), n = cut.layers.length;
  const last = starts[n - 1]! + layer(cut.layers[n - 1]!).beats;
  let k = 0;
  while (k + 1 < n && b >= starts[k + 1]!) k++;
  let zoom: number;
  const here = place(cut.layers[k]!);
  if (b < starts[0]!) zoom = here;
  else if (k + 1 < n) zoom = here + (place(cut.layers[k + 1]!) - here) * ((b - starts[k]!) / (starts[k + 1]! - starts[k]!));
  else {
    // the last layer drifts on a little the same way, slowing to a stop as the end card comes up
    const dir = n > 1 ? Math.sign(here - place(cut.layers[n - 2]!)) : 1, f = Math.min(1, (b - starts[k]!) / (last - starts[k]! + cut.outro));
    zoom = here + dir * 0.35 * (1 - (1 - f) * (1 - f));
  }
  const lo = Math.max(0, Math.min(LAYERS.length - 2, Math.floor(zoom))), f = Math.min(1, Math.max(0, zoom - lo));
  const across = Math.exp(Math.log(LAYERS[lo]!.across) * (1 - f) + Math.log(LAYERS[lo + 1]!.across) * f);
  // the caption is the layer the camera is nearest, from half a layer before it arrives
  let near = 0;
  while (near + 1 < n && b >= (starts[near]! + starts[near + 1]!) / 2) near++;
  const card = b < cut.intro ? 1 - smooth((b - cut.intro + 1) / 1) : 0;
  const end = smooth((b - last) / 1.5);
  const shown = b < cut.intro - 0.5 || end > 0.5 ? -1 : near;
  const from = shown < 0 ? 0 : shown === 0 ? cut.intro : (starts[shown - 1]! + starts[shown]!) / 2;
  return { zoom, across: Math.min(Math.max(across, LAYERS[0]!.across), LAYERS[LAYERS.length - 1]!.across * 1.5), shown, card, end, caption: smooth((b - from) / 0.75) };
}

/** A width for the readout: two figures and the unit that reads best (100 pm, 2.0 nm, 14 µm, 3.0 mm, 3.0 cm, 8.0 m). */
export function readout(m: number): string {
  const units: [number, string][] = [[1, "m"], [1e-2, "cm"], [1e-3, "mm"], [1e-6, "µm"], [1e-9, "nm"], [1e-12, "pm"]];
  const [k, u] = units.find(([k]) => m >= k * 0.999) ?? units[units.length - 1]!;
  const v = m / k;
  return `${v >= 10 ? Math.round(v) : v.toFixed(1)} ${u}`;
}

/** Each layer of a cut with the beat it arrives on: what the score adds a voice at. */
export const cues = (cut: Cut) => { const { starts } = timeline(cut); return cut.layers.map((id, i) => ({ layer: layer(id), at: starts[i]! })); };
