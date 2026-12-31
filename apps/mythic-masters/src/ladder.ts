// The rival ladder (#8482, docs/LADDER.md): "People Who Want Me", the list the Book keeps of everyone who wants it,
// weakest first. Eight rungs, one a playable region in the road's order. Two groups of equal strength stand on each, with
// a real quarrel, and you beat one of their leaders. Before that you can tell one side something about the other: they
// wear the other down (its team is one creature shorter), they owe you a favour, and the other remembers who talked. At
// the last rung each favour takes one more off the company's side. The words and teams are content/ladder.json.
// Pure: no three.js, no DOM. main.ts gives a leader the floor; world/rivals-view.ts draws them.
import { arr, Bad, bool, int, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";
import { esc } from "@rustybuns/util";
import type { Foe } from "./factions/engine.ts";
import { cleared, sections, TRAIL_REGIONS, type Journey } from "./journey.ts";
import { REGIONS } from "./regions.ts";
import { ROSTER } from "./roster.ts";
import { verge, type Spot } from "./road.ts";
import { road } from "./world/world.ts";
import raw from "../content/ladder.json";

/** Whose clothes a leader wears (world/rivals-view.ts): a faction's, or one of the ladder's own. */
export const LADDER_WEAR = ["opinion", "trade", "deepcut", "underkin"] as const;
export type LadderWear = (typeof LADDER_WEAR)[number];
const Side = obj({
  id: str(20, { min: 2 }), group: str(40), leader: str(40), wear: oneOf([...LADDER_WEAR, "office", "institute", "lamplighters"]),
  /** Never fights you: you can only tell them things. */ friend: opt(bool()),
  team: arr(str(32), 6), hail: str(220),
  /** What you can tell them about the other side, and what they say to it. */ tip: str(80, { min: 0 }), thanks: str(220, { min: 0 }),
  /** What they say first when you have told the other side about them. */ grudge: str(220, { min: 0 }), won: str(200, { min: 0 }), lost: str(200, { min: 0 }),
});
const Rung = obj({ n: int(1, 64), k: int(0, 10), /** Creatures in a leader's team. */ size: int(2, 6), quarrel: str(140), book: str(200), sides: arr(Side, 2, { min: 2 }) });
const Shape = obj({ title: str(40), intro: str(200), last: str(80), rungs: arr(Rung, 8, { min: 8 }) });
export type Side = Of<typeof Side>;
export type Rung = Of<typeof Rung>;

/** Reads the ladder, and refuses one a player could not climb: a rung off the road's order, a creature nobody knows, two sides that cannot be told apart. */
export function readLadder(v: unknown): Of<typeof Shape> {
  const l = Shape(v), order = road().filter((n) => TRAIL_REGIONS.some((g) => g.n === n)).slice(0, l.rungs.length), ids = l.rungs.flatMap((r) => r.sides.map((s) => s.id));
  if (l.rungs.some((r, i) => r.n !== order[i])) throw new Bad("one rung a region, in the road's order", ["rungs"]);
  if (new Set(ids).size !== ids.length) throw new Bad("two sides share an id", ["rungs"]);
  for (const r of l.rungs) {
    if (r.sides.every((s) => s.friend)) throw new Bad("nobody to beat on a rung", ["rungs", r.n]);
    for (const s of r.sides) {
      if (!s.friend && s.team.length !== r.size) throw new Bad(`${s.id} needs a team of ${r.size}`, ["rungs", r.n]);
      for (const id of s.team) if (!ROSTER.some((c) => c.id === id)) throw new Bad(`${s.id} brings ${id}, which is no creature`, ["rungs", r.n]);
    }
  }
  return l;
}
export const LADDER = readLadder(raw);

type Climb = Pick<Journey, "ladder">;
const at = (j: Climb, n: number) => ((j.ladder ??= {})[n] ??= {});
export const other = (r: Rung, s: Side) => r.sides.find((o) => o.id !== s.id)!;
export const rungOf = (side: string) => LADDER.rungs.find((r) => r.sides.some((s) => s.id === side));
export const leaderOf = (side: string) => LADDER.rungs.flatMap((r) => r.sides).find((s) => s.id === side);

/** Who owes you: on each rung climbed, the side you told, if it was the other one you then beat. */
export function favours(j: Climb): Side[] {
  return LADDER.rungs.flatMap((r) => { const l = j.ladder?.[r.n], s = r.sides.find((q) => q.id === l?.told); return s && l?.beat && l.beat !== s.id ? [s] : []; });
}
/** Whether the leaders of rung r stand by their section: you have reached it, and neither is beaten. */
export const open = (j: Journey, r: Rung) => cleared(j, r.n) >= r.k && !j.ladder?.[r.n]?.beat;

/** The fewest anyone brings, however many turn on them. */
const LEAST = 2;
/** Side s's team as it stands: one short when you told the other side, and at the top one shorter again for each favour. */
export function teamOf(j: Climb, s: Side): Foe[] {
  const r = rungOf(s.id);
  if (!r || s.friend) return [];
  const worn = j.ladder?.[r.n]?.told === other(r, s).id ? 1 : 0, called = r === LADDER.rungs.at(-1) ? favours(j).length : 0;
  const level = sections(REGIONS[r.n - 1]!)[r.k]!.level, left = Math.max(LEAST, s.team.length - worn - called);
  const name = s.leader.split(",")[0]!.split(" ").at(-1);
  // the front of the list is who goes first: what is worn away is the front, so the leader's best still stands
  return s.team.slice(s.team.length - left).map((id, i) => ({ id, level: level + Math.min(i, 2), title: `${name}'s ${i === left - 1 ? "best" : ["first", "second", "third", "fourth", "fifth"][i]}` }));
}

/** What a leader says when you walk up, first to last, and what you can say back. */
export function meetLeader(j: Climb, s: Side): { said: string[]; replies: { id: "fight" | "tell"; say: string }[] } {
  const r = rungOf(s.id)!, o = other(r, s), told = j.ladder?.[r.n]?.told;
  const said = [told === o.id && s.grudge, s.hail, r === LADDER.rungs.at(-1) && !s.friend && favours(j).length ? `Behind you, one after another, ${favours(j).length === 1 ? "somebody who owes" : "the people who owe"} you a favour step out of the trees.` : ""].filter((x): x is string => !!x);
  if (told === s.id) return { said: [s.thanks], replies: s.friend ? [] : [{ id: "fight", say: "I want to fight you anyway." }] };
  return { said, replies: [...(s.friend ? [] : [{ id: "fight" as const, say: "Then let us get on with it." }]), ...(s.tip && !told ? [{ id: "tell" as const, say: s.tip }] : [])] };
}
/** You tell side s about the other: one tip a rung, kept. Their answer, or null when you have already talked. */
export function tellLeader(j: Climb, s: Side): string | null {
  const r = rungOf(s.id)!, l = at(j, r.n);
  if (l.told || l.beat || !s.tip) return null;
  l.told = s.id;
  return s.thanks;
}
/** The duel is over: kept if you won (a lost one can be tried again), and what they say. */
export function dueled(j: Climb, s: Side, won: boolean): string {
  const r = rungOf(s.id)!;
  if (won) at(j, r.n).beat = s.id;
  return won ? s.won : s.lost;
}

const spots = new Map<string, Spot | undefined>();
/** Where a leader stands: by their section's path, the two of them on opposite sides of it, glaring. */
export function leaderSpot(side: string): Spot | undefined {
  if (!spots.has(side)) {
    const r = rungOf(side), i = r?.sides.findIndex((s) => s.id === side) ?? 0, way = i ? -1 : 1;
    // on the bank they were given; where it is water or another country, a little farther on, but never on the other's heels
    spots.set(side, r && (verge(r.n, r.k, i ? 0.7 : 0.66, 5.5, [way]) ?? verge(r.n, r.k, i ? 0.8 : 0.56, 5.5)));
  }
  return spots.get(side);
}
/** The leaders standing in region n. */
export function leadersIn(j: Journey, n: number): { rung: Rung; side: Side; at: Spot }[] {
  const r = LADDER.rungs.find((q) => q.n === n);
  return r && open(j, r) ? r.sides.flatMap((side) => { const s = leaderSpot(side.id); return s ? [{ rung: r, side, at: s }] : []; }) : [];
}

/** The list as the Book keeps it: eight lines, both sides of each, who is crossed out in rust, who owes you, and one line it will not talk about. */
export function ladderPage(j: Journey): string {
  const owed = new Set(favours(j).map((s) => s.id));
  const line = (r: Rung) => {
    const l = j.ladder?.[r.n], here = open(j, r), name = (s: Side) => {
      const out = l?.beat === s.id;
      return `<span class="side${out ? " out" : ""}">${out ? `<s>${esc(s.group)}</s>` : esc(s.group)}${owed.has(s.id) ? `<small class="gloss">owes you</small>` : ""}</span>`;
    };
    return `<li data-rung="${r.n}"${here ? ' class="here"' : ""}>${r.sides.map(name).join('<i class="vs">v.</i>')}${here ? `<p class="dim">${esc(r.quarrel)} At ${esc(sections(REGIONS[r.n - 1]!)[r.k]!.name)}.</p>` : ""}</li>`;
  };
  return `<section class="wanted"><h3>${esc(LADDER.title)}</h3><p class="dim">${esc(LADDER.intro)}</p><ol>${LADDER.rungs.map(line).join("")}<li class="blank" aria-label="${esc(LADDER.last)}" title="${esc(LADDER.last)}"></li></ol></section>`;
}
