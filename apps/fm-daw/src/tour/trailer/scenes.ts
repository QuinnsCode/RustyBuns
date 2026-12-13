// The Quantum to stage trailer (#7534): one scene list for the picture, the captions, the scale readout and the music.
// Change a layer here (its words, its length, its order in a cut) and both the zoom (zoom.ts) and the score (score.ts)
// follow: `bun scripts/zoom-trailer.ts` renders both cuts from it again. Pure data and time maths, no DOM.

/** The tempo the picture and the music share: a layer holds the screen for a whole number of beats. */
export const BPM = 66;

export type LayerId = "electron" | "atom" | "lattice" | "junction" | "diode" | "board" | "pedal" | "player" | "gathering";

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
  /** The music's moment at this layer: the player in the studio swells, the Desert Gathering opens out wide. */
  music?: "swell" | "wide";
}

/** Every layer, smallest first. A layer's place in this list is its place on the zoom. */
export const LAYERS: readonly Layer[] = [
  { id: "electron", name: "Here we are. One electron.", line: "A probability cloud of where it may be.", across: 1e-10, drawn: "Nucleus far bigger than life", beats: 12 },
  { id: "atom", name: "One silicon atom", line: "Having fourteen electrons, but only outer four do the work.", across: 2e-10, drawn: "Nucleus far bigger than life", beats: 12 },
  { id: "lattice", name: "Silicon crystal", line: "Each atom holds four neighbours. Swap one, and a charge gets free.", across: 2e-9, beats: 12 },
  { id: "junction", name: "A PN junction", line: "N meets P. A thin empty strip decides which way current may go.", across: 1.4e-5, beats: 12 },
  { id: "diode", name: "One diode", line: "That PN junction is sealed in glass.", across: 3e-3, drawn: "Die drawn 3 times its size", beats: 12 },
  { id: "board", name: "A Pedal's circuit board", line: "2 diodes in a circuit clip the sound wave distorting it tastefully.", across: 3e-2, drawn: "Copper drawn 6 times thicker", beats: 12 },
  { id: "pedal", name: "A Distortion pedal", line: "All inside one stomp box; the whole circuit underneath wakes it up.", across: 0.1, beats: 12 },
  { id: "player", name: "In the studio", line: "Your guitar, your pedal, Qollab apps, your live signal clipping right behind you.", across: 6, beats: 12, music: "swell" },
  // the Event holds on while the ground spins round under the stage to bigger and wilder places (LOCALES)
  { id: "gathering", name: "Your Live Event", line: "From that electron. That distortion. That same pedal. A wall of speakers you setup, where a live crowd feels it.", across: 60, beats: 12 + 3 * 8, music: "wide" },
];

/** A place the Event stands in: real ground from a national park (@rustybuns/terrain's zones, the ground Skate Tech
 *  Park rides), its colours, and its caption. The stage, the player and the crowd stay put while the ground turns
 *  under them like a lazy susan and the next place comes round behind the stage, each one bigger and wilder. */
export interface Locale {
  /** The zone's id in @rustybuns/terrain. */
  zone: string;
  name: string;
  line: string;
  /** Beats into the Event that it starts turning in (the first is there from the start). */
  at: number;
  /** The ground low and high, the sky from the top down to the horizon. */
  ground: [number, number];
  sky: [number, number, number, number];
}

/** Beats the ground takes to turn one place round. */
export const TURN = 3;

/** The Event's places, in order: how wild the stage gets goes up one with each (more stacks, beams, lasers, fireworks). */
export const LOCALES: readonly Locale[] = [
  { zone: "joshua-tree", name: "Your Live Event", line: "", at: 0, ground: [0x5e4c3e, 0x8a7a66], sky: [0x0b0e14, 0x2a1d44, 0x6a3a5a, 0xc8644e] },
  { zone: "great-sand-dunes", name: "Then the dunes", line: "Same stage, same people. The ground turns, the floor gets bigger, and the purple horn stacks come in.", at: 12, ground: [0xb08458, 0xd9b27c], sky: [0x121a33, 0x3b2f6b, 0xb0607a, 0xf2a65a] },
  { zone: "grand-canyon", name: "Then the canyon rim", line: "Night on the edge of the canyon. More stacks, lasers over the crowd.", at: 20, ground: [0x6e3520, 0xb5653a], sky: [0x05060c, 0x101a3a, 0x2b2350, 0x5a2e4a] },
  { zone: "haleakala", name: "Then the volcano", line: "Above the clouds on a crater's rim. As loud and as wild as it goes.", at: 28, ground: [0x2e2224, 0x6b3b2f], sky: [0x07040a, 0x2a0f1e, 0x7a1e1e, 0xff5a1f] },
];

/** Where the ground is at `into` beats into the Event: which place is behind the stage (0, 1, 2 ...), between two while
 *  it turns. Pure time maths, so every frame of it is the same every time. */
export function localeAt(into: number): number {
  let p = 0;
  for (const l of LOCALES.slice(1)) { const k = Math.min(1, Math.max(0, (into - l.at) / TURN)); p += k * k * (3 - 2 * k); }
  return p;
}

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

/** The two cuts. Out is the lead: electron to pedal, out to a player in the studio and on to the Desert Gathering. In goes back down from the player. Out's words are the owner's script (#7562). */
export const CUTS: Readonly<Record<Cut["id"], Cut>> = {
  out: {
    id: "out", layers: order("electron", "gathering"), intro: 4, outro: 8,
    card: { title: "From Quantum to Live Stage", line: "Every sound starts smaller than you can see." },
    end: { title: "Qollab Studio", line: "LEARN how it works. From quantum to circuit to 3d live.\nPlay it together in STUDIO.\nGo live with friends in EVENT." },
  },
  in: {
    id: "in", layers: order("player", "electron"), intro: 4, outro: 6,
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

/** The view's width, metres, with the camera at `zoom` on the zoom: in log between the two layers either side. */
export function acrossAt(zoom: number): number {
  const lo = Math.max(0, Math.min(LAYERS.length - 2, Math.floor(zoom))), f = Math.min(1, Math.max(0, zoom - lo));
  return Math.exp(Math.log(LAYERS[lo]!.across) * (1 - f) + Math.log(LAYERS[lo + 1]!.across) * f);
}

/** The cut at `t` seconds: the zoom moves steadily from each layer to the next across the layer's beats, so it never
 *  stops and never jumps; the readout's width moves in log between the two layers' widths. */
export function frameAt(cut: Cut, t: number): Frame {
  const b = (t * BPM) / 60, { starts } = timeline(cut), n = cut.layers.length;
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
  const across = acrossAt(zoom);
  // the caption is the layer the camera is nearest, from half a layer before it arrives
  let near = 0;
  while (near + 1 < n && b >= (starts[near]! + starts[near + 1]!) / 2) near++;
  const card = b < cut.intro ? 1 - smooth((b - cut.intro + 1) / 1) : 0;
  const end = smooth((b - last) / 1.5);
  const shown = b < cut.intro - 0.5 || end > 0.5 ? -1 : near;
  const from = shown < 0 ? 0 : shown === 0 ? cut.intro : (starts[shown - 1]! + starts[shown]!) / 2;
  return { zoom, across: Math.min(Math.max(across, LAYERS[0]!.across), LAYERS[LAYERS.length - 1]!.across * 1.5), shown, card, end, caption: smooth((b - from) / 0.75) };
}

/** From the pedal's width up, things you hold and rooms you stand in: the readout gives feet and inches too. */
const IMPERIAL = 0.1 * 0.999;

/** A width for the readout: two figures and the unit that reads best (100 pm, 2 nm, 14 µm, 3 mm, 3 cm), and from the
 *  pedal up the same in inches or feet beside it (10 cm · 4 in, 6 m · 20 ft, 60 m · 200 ft). */
export function readout(m: number): string {
  const units: [number, string][] = [[1, "m"], [1e-2, "cm"], [1e-3, "mm"], [1e-6, "µm"], [1e-9, "nm"], [1e-12, "pm"]];
  const [k, u] = units.find(([k]) => m >= k * 0.999) ?? units[units.length - 1]!;
  const v = m / k, metric = `${v >= 10 ? Math.round(v) : Number(v.toFixed(1))} ${u}`;
  if (m < IMPERIAL) return metric;
  const inches = m / 0.0254;
  return `${metric} · ${inches < 12 ? `${Math.round(inches)} in` : `${Number((inches / 12).toPrecision(2))} ft`}`;
}

/** Each layer of a cut with the beat it arrives on: what the score adds a voice at. */
export const cues = (cut: Cut) => { const { starts } = timeline(cut); return cut.layers.map((id, i) => ({ layer: layer(id), at: starts[i]! })); };
