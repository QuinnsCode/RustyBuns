// The one event the whole game shares (#8242): the owner calls a legend up in a region, and every open page brings it up
// at the same moment. This file is the wire (what the edge and the page both read, edge/event.ts) and the page's watch:
// it asks once a minute while the page is on screen, warns in stages, then calls the one hook, `onEvent(what, region)`.
import { arr, bool, int, nul, num, obj, oneOf, str, type Of } from "@rustybuns/util/guard";
import { getJson } from "@rustybuns/util/http";

/** What can be called up, and the region each lives in (the ids are src/world/titans.ts's). */
export const LEGENDS = [{ id: "megalodon", home: 1 }, { id: "leviathan", home: 4 }, { id: "blue-ox", home: 3 }] as const;
export type LegendId = (typeof LEGENDS)[number]["id"];
const Legend = oneOf(LEGENDS.map((l) => l.id));
/** The regions one can be called up in: the built ones, which are the first eight. */
export const REGIONS_BUILT = 8;
const RegionN = int(1, REGIONS_BUILT), When = num(0, 1e14), N = int(0, 1e9);

/** How often a page asks. */
export const POLL_MS = 60_000;
/** The soonest a call can land: every open page has asked again by then, so it comes up on all of them together. */
export const HEADS_UP_MS = POLL_MS + 15_000;
/** A page busy (a fight, a scene) or only just opened still brings it up this long after its moment. Then it is over. */
export const LATE_MS = 6 * 60_000; // long enough to run to the shore from the middle of a region
/** The Book gets nervous this long before, then the birds leave. */
export const NERVOUS_MS = 5 * 60_000, BIRDS_MS = 60_000;
/** The furthest ahead a call can be made. */
export const AHEAD_MS = 48 * 3600_000;

/** The next event: its number (each call has its own), what comes up, where, and when (epoch ms, the edge's clock). */
const Called = obj({ n: N, what: Legend, region: RegionN, at: When });
export type Called = Of<typeof Called>;
/** One line of the record: who called it, or cleared it (`event` null), and when they did. */
const Call = obj({ by: obj({ id: str(200), name: str(60) }), on: When, event: nul(Called) });
export type Call = Of<typeof Call>;
/** What the owner asks for. `was`: the number of the event their panel showed (null for none), so of two calls at once
 *  only one lands. `call` null clears it; its `at` null is now. */
export const Ask = obj({ was: nul(N), call: nul(obj({ what: Legend, region: RegionN, at: nul(When) })) });
export type Ask = Of<typeof Ask>;
/** What /event answers: the next event, the edge's clock, and, only to an owner, that they are one and the last calls. */
export const Reply = obj({ event: nul(Called), now: When, owner: bool(), calls: arr(Call, 100) });
export type Reply = Of<typeof Reply>;

export type Stage = "nervous" | "birds";
/** The warning due `left` ms before an event, or null. */
export const stageAt = (left: number): Stage | null => (left <= 0 || left > NERVOUS_MS ? null : left > BIRDS_MS ? "nervous" : "birds");

export interface WatchOpts {
  /** Where /event is. */
  url: string;
  /** Say this warning. False when it can't be heard now (the title, a fight): it is asked again. */
  onWarn: (stage: Stage, e: Called) => boolean;
  /** It is time. False when it can't happen here now: asked again until LATE_MS after its moment. */
  onEvent: (what: LegendId, region: number) => boolean;
  /** It was called off after this page had warned of it. False when it can't be heard now: it is said again until its moment. */
  onOff?: (e: Called) => boolean;
  now?: () => number;
  /** The last event this browser brought up, kept over a reload. */
  kept?: { get(): number; set(n: number): void };
}

export class EventWatch {
  next: Called | null = null;
  /** The edge's clock less ours, so a page whose clock is wrong is still on time. */
  private skew = 0;
  private said: Stage[] = [];
  /** Called off, and not yet told. */
  private off: Called | null = null;
  private stops: (() => void)[] = [];
  constructor(private readonly o: WatchOpts) {}

  private now() { return (this.o.now ?? Date.now)() + this.skew; }
  private done(e: Called) { return this.o.kept?.get() === e.n; }

  /** Count down, and with `live` ask the edge too. */
  start(live = true) {
    const ask = () => { if (live && document.visibilityState === "visible") void this.poll(); };
    const poll = setInterval(ask, POLL_MS), tick = setInterval(() => this.tick(), 500);
    document.addEventListener("visibilitychange", ask);
    this.stops.push(() => clearInterval(poll), () => clearInterval(tick), () => document.removeEventListener("visibilitychange", ask));
    ask();
  }
  stop() { for (const s of this.stops.splice(0)) s(); }

  /** Ask the edge. With no answer, what we knew still stands. */
  async poll() { const r = await getJson(this.o.url, Reply); if (r) this.hear(r); }

  hear(r: Pick<Reply, "event" | "now">) {
    this.skew = r.now - (this.o.now ?? Date.now)();
    const was = this.next;
    if (was?.n === r.event?.n) return;
    this.next = r.event;
    if (was && this.said.length && this.now() < was.at) this.off = was;
    this.said = [];
    this.tellOff();
  }

  private tellOff() { if (this.off && (this.now() >= this.off.at || this.o.onOff?.(this.off) !== false)) this.off = null; }

  tick() {
    this.tellOff();
    const e = this.next;
    if (!e) return;
    const left = e.at - this.now();
    if (left <= -LATE_MS) { this.next = null; return; }
    if (this.done(e)) return;
    if (left <= 0) { if (this.o.onEvent(e.what, e.region)) this.o.kept?.set(e.n); return; }
    const stage = stageAt(left);
    if (stage && !this.said.includes(stage) && this.o.onWarn(stage, e)) this.said.push(stage);
  }

  /** The event the map marks now: from the first warning until it is over. */
  marked(): Called | null { return this.next && this.next.at - this.now() <= NERVOUS_MS ? this.next : null; }
  state() { const e = this.next; return { next: e, inMs: e && Math.round(e.at - this.now()), said: [...this.said], done: !!e && this.done(e) }; }
}
