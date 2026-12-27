// Who gets heard. A battle throws hundreds of things a second at the ear; the mix lets through at most `VOICES` at
// once, the ones that matter first, and turns each down as the room fills. No Web Audio here: `Mix` answers what to
// play and how loud, sound.ts plays it, and a test counts it.
import { KIT, type Kind } from "./kit.ts";

/** Something to hear: how loud it reaches you (0 to 1, distance done), and which side it is on (-1 left, 1 right). */
export interface Heard { kind: Kind; near: number; pan: number; /** We are in the wheelhouse and it is outside: it comes through the deck, low and dull. */ within?: boolean }
/** What to play: `gain` into the mix, and `cut`, the pitch in Hz it is muffled above. `take` picks among a kind's takes. */
export interface Voice extends Heard { gain: number; cut: number; take: number; id: number; /** The voice that gives way to it. */ drops: number | null }

/** The most sounds at once. */
export const VOICES = 20;
/** Quieter than this isn't worth a voice. */
const QUIET = 0.015;

/** How much each matters (a full room drops the least) and the shortest time between two of it, in seconds. */
const RANK: Record<Kind, readonly [rank: number, gap: number]> = {
  alarm: [9, 2.5], nuke: [9, 1], breakup: [8, 0.5], winglost: [8, 0.6], ack: [8, 0.25], click: [8, 0.1], toll: [8, 1], ping: [8, 0.5], pulse: [7, 0.5],
  thunder: [7, 0.5], flare: [7, 3], rail: [7, 0.25], boom: [8, 0.25], wakes: [6, 0.6],
  jump: [6, 0.15], break: [6, 0.2], torp: [6, 0.09], heat: [6, 0.2], crack: [7, 0.5], phase: [6, 0.6], give: [6, 0.35], launch: [5, 0.25], dark: [5, 0.5], rake: [4, 0.3], hull: [4, 0.12], shield: [4, 0.16], pop: [3, 0.07], flyby: [3, 0.35],
  "bolt.navy": [2, 0.09], "bolt.rim": [2, 0.09], pdc: [1, 0.22], "gun.navy": [0, 0.08], "gun.rim": [0, 0.08],
};
/** The bridge and the score are in the room with you: nothing muffles them and no crowd turns them down. */
export const INSIDE: ReadonlySet<Kind> = new Set(["alarm", "winglost", "ack", "click", "toll", "ping", "pulse", "flare"]);

export class Mix {
  private live: { id: number; until: number; rank: number; gain: number }[] = [];
  private last = new Map<Kind, number>();
  private crowd = 0;
  private crowdAt = 0;
  private n = 0;
  /** How many of each it has let through, and the most at once: for the harness and the tests. */
  readonly played: Partial<Record<Kind, number>> = {};
  most = 0;

  /** At second `now`: the voice `h` gets, or null (too soft, too soon after the last, or the room is full of better). */
  take(h: Heard, now: number): Voice | null {
    const [rank, gap] = RANK[h.kind], inside = INSIDE.has(h.kind);
    if (h.near * KIT[h.kind].loud < QUIET || now - (this.last.get(h.kind) ?? -Infinity) < gap) return null;
    this.live = this.live.filter((v) => v.until > now);
    let drops: number | null = null;
    if (this.live.length >= VOICES) {
      const least = this.live.reduce((a, b) => (b.rank < a.rank || (b.rank === a.rank && b.gain < a.gain) ? b : a));
      if (least.rank >= rank) return null;
      drops = least.id;
      this.live.splice(this.live.indexOf(least), 1);
    }
    // The more there has been in the last second or so, the less of the room each new one gets.
    this.crowd = this.crowd * Math.exp(-(now - this.crowdAt) / 0.8) + (inside ? 0 : 1);
    this.crowdAt = now;
    const gain = KIT[h.kind].loud * h.near * (inside ? 1 : (h.within ? 0.7 : 1) / Math.sqrt(1 + this.crowd / 6)), id = ++this.n;
    this.last.set(h.kind, now);
    this.live.push({ id, until: now + KIT[h.kind].seconds, rank, gain });
    this.most = Math.max(this.most, this.live.length);
    this.played[h.kind] = (this.played[h.kind] ?? 0) + 1;
    return { ...h, gain, cut: inside ? 9000 : h.within ? 190 + 260 * h.near : 260 + 5200 * h.near ** 1.4, take: id, id, drops };
  }

  /** Everything stops: a scene cut, a new battle. The counts stay. */
  hush() { this.live = []; this.crowd = 0; this.last.clear(); }
  get voices() { return this.live.length; }
}
