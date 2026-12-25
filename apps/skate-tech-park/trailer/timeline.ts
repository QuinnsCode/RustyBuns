// What the trailer's picture (film.json, through stage.ts and shoot.ts) and its music (score.ts) share, so they change
// together: the beat, and when the film turns. Every cut in film.json lands on a half beat of this. Times in seconds.
export const TIMELINE = {
  length: 43.2,
  fps: 30,
  /** A bar is 1.6 s. */
  bpm: 150,
  /** The band comes in, on the cut to speed. */
  drop: 4.8,
  /** The band stops: the board alone in the air. */
  hush: 32,
  /** Tab: the board becomes the rocket roadster, and the band is back. */
  swap: 33.6,
  /** The title, and the last chord. */
  title: 38.4,
};
