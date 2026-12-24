// What a battle sounds like: `BattleEar` looks at the world once a frame, as the view does, and says what there is to
// hear since the last look. It only reads: the sim's own fire (`w.fx`), and what changed on its ships, wings and radio.
import { HULL, alive, flagship, type FxKind, type Ship, type World } from "../sim/world.ts";
import { CAPITAL } from "../view/blasts.ts";
import type { Kind } from "./kit.ts";

/** A sound and where on the table it is; no place: it is on the bridge. */
export interface Noise { kind: Kind; x?: number; z?: number; /** How big, 1 as it comes. */ size?: number }

/** The flagship's hull shares the alarm goes at, and the seconds before it may go again. */
export const ALARM = { hull: [0.5, 0.25], rest: 12 } as const;

type WasShip = { shield: number; hull: number };
type WasWing = { deck: boolean; craft: number };

export class BattleEar {
  private fx: number;
  private ships = new Map<number, WasShip>();
  private wings = new Map<number, WasWing>();
  private radio = new Set<World["pending"][number]>();
  /** The last line on the comms at the last look (the log drops its oldest, so a count would not do). */
  private said: World["comms"][number] | undefined;
  private alarmAt = -Infinity;

  constructor(w: World) {
    this.fx = w.fxN;
    this.said = w.comms.at(-1);
    for (const s of w.ships) this.ships.set(s.id, { shield: s.shield, hull: s.hull });
    for (const g of w.wings) this.wings.set(g.id, { deck: g.state !== "out" && g.state !== "returning", craft: alive(g).length });
  }

  /** `seen`: whether you can see a ship or wing of theirs (the fog). */
  listen(w: World, seen: (id: number) => boolean = () => true): Noise[] {
    const out: Noise[] = [];
    this.bridge(w, out);
    for (const s of w.ships) this.ship(w, s, s.side === "navy" || seen(s.id), out);
    for (const g of w.wings) {
      const was = this.wings.get(g.id), now = { deck: g.state !== "out" && g.state !== "returning", craft: alive(g).length };
      this.wings.set(g.id, now);
      if (was && was.deck && g.state === "out" && now.craft && (g.side === "navy" || seen(g.id))) out.push({ kind: "launch", x: g.x, z: g.z });
      // A wing gone home to its deck is not lost: the last of it died out there.
      if (was && was.craft > 0 && !now.craft && !was.deck && g.state !== "docked" && g.side === "navy") out.push({ kind: "winglost" });
    }
    for (const f of w.fx) {
      if (f.n <= this.fx) continue;
      this.fx = f.n;
      out.push({ kind: kindOf(f.k, f.side, w, f.x1, f.z1), x: f.x1, z: f.z1 });
    }
    return out;
  }

  /** Your order keyed (a click), and the wings answering once the radio has carried it (at once under Command Voice). */
  private bridge(w: World, out: Noise[]) {
    const now = new Set(w.pending);
    let keyed = false, heard = false;
    for (const p of now) if (!this.radio.has(p)) keyed = true;
    for (const p of this.radio) if (!now.has(p)) heard = true;
    if (w.t < w.voiceUntil && w.comms.slice(this.said ? w.comms.lastIndexOf(this.said) + 1 : 0).some((c) => c.who === "You")) keyed = heard = true;
    this.radio = now;
    this.said = w.comms.at(-1);
    if (keyed) out.push({ kind: "click" });
    if (heard) out.push({ kind: "ack" });
  }

  private ship(w: World, s: Ship, seen: boolean, out: Noise[]) {
    const was = this.ships.get(s.id);
    this.ships.set(s.id, { shield: s.shield, hull: s.hull });
    if (!was || s.dead) return;
    const ring = was.shield - s.shield, thud = was.hull - s.hull, size = Math.min(1.3, 0.5 + HULL[s.kind].r / 120);
    if (seen && thud > s.hullMax * 0.002) out.push({ kind: "hull", x: s.x, z: s.z, size });
    else if (seen && ring > s.shieldMax * 0.004) out.push({ kind: "shield", x: s.x, z: s.z, size });
    if (s !== flagship(w) || w.t - this.alarmAt < ALARM.rest) return;
    const crossed = ALARM.hull.some((k) => was.hull >= s.hullMax * k && s.hull < s.hullMax * k) || (was.shield > 0 && s.shield <= 0);
    if (crossed) { this.alarmAt = w.t; out.push({ kind: "alarm" }); }
  }
}

function kindOf(k: FxKind, side: "navy" | "rim", w: World, x: number, z: number): Kind {
  switch (k) {
    case "gun": return side === "navy" ? "gun.navy" : "gun.rim";
    case "bolt": return side === "navy" ? "bolt.navy" : "bolt.rim";
    case "boom": return "pop";
    case "torphit": return "torp";
    case "bigboom": { const s = w.ships.find((o) => o.dead && o.x === x && o.z === z); return s && CAPITAL.has(s.kind) ? "breakup" : "break"; }
    case "pdc": case "rake": case "jump": return k;
  }
}
