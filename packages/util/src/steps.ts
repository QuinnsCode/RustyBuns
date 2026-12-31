// Fixed steps: a game's rules run at one steady rate, whatever rate the screen draws at. The page adds each frame's
// time and takes the steps that are due, so a slow phone and a fast monitor play the same game. Card: pieces/steps.md.

/** The clock between a page's frames and a game's steps. Any unit of time, as long as every number here uses the same one. */
export class Steps {
  /** Time added and not yet played: what is left after the last whole step. */
  owed = 0;
  /**
   * @param step how long one step of the game is
   * @param most the longest frame that counts. Time past it is dropped, so a tab that slept doesn't come back and sprint.
   */
  constructor(readonly step: number, readonly most: number) {}

  /** A frame of `dt` went by. */
  add(dt: number): void { this.owed += Math.min(dt, this.most); }

  /** Is a step due? If so it is taken off what is owed: `while (!over && steps.next()) play();` */
  next(): boolean {
    if (this.owed < this.step) return false;
    this.owed -= this.step;
    return true;
  }

  /** How far the picture is from the last step to the next, 0 to 1: draw things that far between their last two places. */
  get part(): number { return this.owed / this.step; }

  /** Forget what is owed: after a rewind, a new round or a long pause. */
  clear(): void { this.owed = 0; }
}
