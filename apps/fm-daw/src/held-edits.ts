// Edits made while a page's line to the sesh is down. They are held, not sent: the room's snapshot on the way back in
// is the groove as the World had it, and a page that sent its edits first would have them wiped off its own screen by
// that snapshot while everyone else got them. So the page takes the snapshot first, then puts the held edits back on
// top of it, oldest first, and sends them: the World plays them in the same order, and every page ends on one groove.
// No DOM: net.ts and the World's fuzz test (test/world-fuzz.test.ts) share it.

/** Edits held while offline, at most this many (a page offline for an hour keeps its first ones, as the socket did). */
export const MAX_HELD = 200;

export class HeldEdits<Op> {
  private held: Op[] = [];
  private online = false;
  constructor(private max = MAX_HELD) {}

  /** The line dropped: edits from here are held until the next snapshot. */
  down() { this.online = false; }

  /** An edit the page made: true, send it now; false, it's held (or, past `max`, dropped). */
  edit(op: Op): boolean {
    if (this.online) return true;
    if (this.held.length < this.max) this.held.push(op);
    return false;
  }

  /** The room's snapshot came: online from here. The held edits, oldest first, to apply on top of it and send. */
  snapshot(): Op[] {
    this.online = true;
    return this.held.splice(0);
  }
}
