// One timeline for the trailer's picture (film.html, through shoot.ts) and its music (score.ts), so they change together.
// Times in seconds.
export const TIMELINE = {
  length: 46,
  fps: 30,
  bpm: 54,
  beatsPerChord: 8,
  /** The heart starts after the fade-in and stops as the title lands. */
  heartIn: 2.2,
  heartOut: 37.8,
  /** When the cream blooms through the coffee (and the filter opens). */
  bloom: [17, 27] as [number, number],
  /** When the title fades in. */
  title: 37.5,
  /** Pad voices (MIDI notes) and the heartbeat's roots, a chord every eight beats; the bass may move halfway through. */
  chords: [
    { name: "Dmaj9", pad: [57, 61, 64, 66], bass: [38] },
    { name: "Bm11", pad: [54, 57, 62, 64], bass: [35] },
    { name: "Gmaj9#11", pad: [54, 57, 59, 61], bass: [43] },
    { name: "Em9 to A13sus", pad: [55, 59, 62, 66], bass: [40, 45] },
    { name: "Dmaj9", pad: [57, 61, 64, 69], bass: [38] },
    { name: "Dmaj9", pad: [57, 61, 64, 69], bass: [38] },
  ],
};
