// The huddle (#7707): at each turn of a battle the bridge officers each read one thing off their screens (the enemy's
// temper, what is flying, the ship we go for) and suggest a play from it. `suggest` is that read, pure and seeded-safe,
// so the page's play-call sheet and a captain AI can ask it the same way. No DOM, no clock: only the world.
import * as dm from "@rustybuns/util/dmath";
import type { Side } from "../names.ts";
import { PLAYS, playById, type PlayId } from "./plays.ts";
import { alive, flagship, phase, type Ship, type World } from "./world.ts";

/** One officer's suggestion: the play, its one short line, and the ship it goes on (0 for a play with none). */
export interface Call { play: PlayId; line: string; target: number }

/** How close (small-map units, times the map's spread) their fighters must be to a ship to count as guarding it. */
const GUARD = 900;
/** How close their wings must come to our flagship to read as a wave on us. */
const ON_US = 1600;

/** The ship a side goes for: their marked capital (a quarry with a core first, then a carrier), else the nearest hull
 *  that isn't a station; for the Liberation, our flagship. */
export function aimFor(w: World, side: Side): Ship | undefined {
  const foe: Side = side === "navy" ? "rim" : "navy";
  const live = w.ships.filter((s) => s.side === foe && !s.dead);
  if (foe === "navy") return live.find((s) => s.id === w.flagship) ?? live[0];
  const from = flagship(w) ?? { x: 0, z: 0 };
  const d = (s: Ship) => dm.hypot(s.x - from.x, s.z - from.z);
  const near = (ss: Ship[]) => [...ss].sort((a, b) => d(a) - d(b) || a.id - b.id)[0];
  return near(live.filter((s) => s.core && !s.core.jumped)) ?? near(live.filter((s) => s.kind === "carrier")) ?? near(live.filter((s) => s.kind !== "station")) ?? near(live);
}

/** What the page tells the officers: `can` leaves out what the player hasn't opened (sim/earned.ts), and `mark` is
 *  the ship the player has marked, which they read first. A captain AI passes nothing and hears every play. */
export interface Ask { can?: (id: PlayId) => boolean; mark?: number }

/** Three plays the officers suggest for `side` now, best first, each with one line. */
export function suggest(w: World, side: Side, { can = () => true, mark = 0 }: Ask = {}): Call[] {
  const foe: Side = side === "navy" ? "rim" : "navy";
  const k = w.scale.spread;
  const marked = w.ships.find((s) => s.id === mark && s.side === foe && !s.dead);
  const t = marked ?? aimFor(w, side);
  // The hull their wave goes for: our flagship, or for the Liberation its own marked capital.
  const ours = side === "navy" ? flagship(w) : aimFor(w, "navy");
  const out = (s: Side) => w.wings.filter((g) => g.side === s && g.state === "out" && alive(g).length > 0);
  const theirs = out(foe);
  const bombers = theirs.filter((g) => g.role === "bomber"), fighters = theirs.filter((g) => g.role !== "bomber");
  const near = (x: number, z: number, o: { x: number; z: number }, r: number) => dm.hypot(x - o.x, z - o.z) < r * k;
  const guards = t ? fighters.filter((g) => near(g.x, g.z, t, GUARD)).length : 0;
  const onUs = ours ? theirs.filter((g) => near(g.x, g.z, ours, ON_US)).length : 0;
  // How much of what we have flying is left: a wing on deck isn't thin, it's home.
  const up = w.wings.filter((g) => g.side === side && (g.state === "out" || g.state === "returning") && g.size > 0);
  const left = up.length ? up.reduce((n, g) => n + alive(g).length, 0) / up.reduce((n, g) => n + g.size, 0) : 1;
  // Their temper is the Liberation's; ours, read from their side, is a plain steady one.
  const temper = side === "navy" ? w.rimTemper : "pragmatist";
  const down = !!t && t.shieldMax > 0 && t.shield <= 0;
  const name = t ? `the ${t.name}` : "";
  const hunting = phase(w);

  const reads: { play: PlayId; score: number; line: string }[] = [
    { play: "hunt", score: bombers.length ? 10 : fighters.length >= 2 ? 3 : 0, line: bombers.length ? `Their bombers are out: kill them first.` : "Their fighters are loose: go and get them." },
    { play: "torpedo-run", score: down ? 9 : 4, line: down ? `Her shields are down: bombers straight in.` : `Bombers straight in on ${name}.` },
    { play: "pincer", score: !down && t && t.shieldMax > 0 ? 6 : 2, line: `Split ${name}'s shields from both flanks.` },
    { play: "hammer-anvil", score: guards ? 7 : 3, line: guards ? `Pin her ${guards} guard${guards > 1 ? "s" : ""}, hit her stern.` : `Loop the bombers round to her stern.` },
    { play: "feint", score: temper === "cagey" ? 6 : 1, line: "They hold back: a loud strike, then the real one." },
    { play: "screen", score: onUs ? (temper === "zealot" ? 8 : 6) : 1, line: "Their wave is on us: a wall before the flagship." },
    { play: "zone", score: hunting === "deck" || (fighters.length >= 2 && temper === "pragmatist") ? 5 : 1, line: "Cover the space their fighters cross." },
    { play: "man", score: temper === "cagey" && theirs.length ? 5 : 1, line: "Shadow each of their wings, bombers first." },
    { play: "recall", score: left < 0.5 ? 6 : 0, line: "Our wings are thin: home to rearm." },
  ];
  const order = (id: PlayId) => PLAYS.findIndex((p) => p.id === id);
  return reads
    .filter((r) => r.score > 0 && can(r.play) && (!playById(r.play).needsTarget || !!t))
    .sort((a, b) => b.score - a.score || order(a.play) - order(b.play))
    .slice(0, 3)
    .map((r) => ({ play: r.play, line: r.line, target: playById(r.play).needsTarget && t ? t.id : 0 }));
}

/** The turns of a battle that open the huddle, each once: a Chase phase opening (the page asks at its start), the
 *  hunt's first launch (their first wave off the deck), and their first capital ship's shields falling. */
export type Turn = "launch" | "shields";
export function turns(w: World, seen: Set<Turn>): Turn[] {
  const now: Turn[] = [];
  const p = phase(w);
  if (!seen.has("launch") && (p === "wave" || p === "hold")) now.push("launch");
  if (!seen.has("shields") && w.ships.some((s) => s.side === "rim" && !s.dead && s.shieldMax > 0 && s.shield <= 0 && (!!s.core || s.kind === "carrier"))) now.push("shields");
  for (const t of now) seen.add(t);
  return now;
}
