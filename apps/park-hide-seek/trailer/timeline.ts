// What the trailer's picture (film.json, through stage.ts and shoot.ts) and its music (score.ts) share, so they change
// together: the beat, and when the film turns. Every cut in film.json lands on a half beat of this. Times in seconds.
export const TIMELINE = {
  length: 40,
  fps: 30,
  bpm: 120,
  /** The night opens on a heartbeat; the band comes in on the cut to daylight. */
  day: 6,
  /** The band drops out for the torch closing in, and the hit lands as the camper is found. */
  dark: 25,
  found: 27,
  /** Bigfoot stands up. */
  bigfoot: 28.5,
  /** Friends at the camp: the tune at its fullest. */
  friends: 31,
  /** The title, and the last chord. */
  title: 35,
};
