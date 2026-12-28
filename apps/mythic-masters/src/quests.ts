// What we are doing (#8482): everything open on this journey, in five kinds. STORY is the road, its cases and its
// mythics; RIVALS want the Book; SIDE is other people's problems; HUNT is a cryptid you are tracking; CATCH is what lives
// here that you don't hold. Read from the save alone: every quest's state stays with the module that owns it (next.ts,
// cases.ts, road.ts, ladder.ts, factions, evenings.ts, lodges.ts, believers.ts, hunts.ts, tracks.ts), and this only asks them.
// `follow` keeps the one you tapped; the trail's objective and the map's mark are then its own (`goalOf`). Following
// nothing, they are next.ts's, as ever. The words are content/quests.json. No three.js and no DOM.
import { obj, rec, str } from "@rustybuns/util/guard";
import { BELIEVERS, campOf, ROAD } from "./believers.ts";
import { lead, frontier, next } from "./next.ts";
import { missing, solved, type Ring } from "./cases.ts";
import { FACTION, waitingAll } from "./factions/engine.ts";
import { STRONG, FIELDS } from "./fields.ts";
import { LADDER, leaderSpot, open as standing, other, teamOf } from "./ladder.ts";
import { cleared, mythicOf, owns, SECTIONS, sections, TRAIL_REGIONS, type Journey } from "./journey.ts";
import { REGIONS } from "./regions.ts";
import { crewK, crewSpot, meetingsIn, OPINION, showIn, wonOnce } from "./road.ts";
import { creature } from "./roster.ts";
import { NIGHT } from "./tiers.ts";
import * as evenings from "./world/evenings.ts";
import { CLUES, DONE, huntsIn, stageOf as boardStage } from "./world/hunts.ts";
import { LODGES, stageOf as lodgeStage } from "./world/lodges.ts";
import { skyOf } from "./world/nature.ts";
import { POIS } from "./world/poi.ts";
import { stageSpot } from "./world/posts.ts";
import { catchable, nearestDen, SIGNS, start, trackOf, type Pt } from "./world/tracks.ts";
import { bandAt, TRAILS } from "./world/trail.ts";
import { arenaOf } from "./world/world.ts";
import raw from "../content/quests.json";

/** In the order the page prints them. */
export const KINDS = ["story", "rivals", "side", "hunt", "catch"] as const;
export type Kind = (typeof KINDS)[number];
const S = str(200, { min: 1 }), Named = obj({ name: str(20, { min: 1 }), none: S });
export const WORDS = obj({
  kinds: obj({ story: Named, rivals: Named, side: Named, hunt: Named, catch: Named }),
  chasing: S, more: S, follow: S, leave: S, get: S, road: S,
  gets: obj({ keeper: S, mythic: S, case: S, gate: S, tidy: S, crew: S, rung: S, rungOwed: S, faction: S, evening: S, eveningInk: S, lodge: S, letter: S, meeting: S, board: S, track: S, catch: S, loose: S }),
  caseTitle: S, crew: S, rung: S, rungLine: S, rungTold: S, faction: S, lodge: S, lodgeOpen: S, letters: S, letterFirst: S, letter: S, meeting: S, boardNew: S, boardSigns: S, boardLair: S, loose: S,
  clue: S, hours: obj({ any: S, night: S }), ground: rec(S, 32), sky: obj({ misty: S, wet: S, cold: S, dry: S }), field: S,
  trackSign: S, trackSignShort: S, trackRing: S, trackNear: S, asked: S, ringed: S, closer: S, found: S, easier: S, huntDone: S, opened: S, openedMore: S, openedNone: S, ended: S, crewComes: S, crewOr: S,
})(raw);
export const fill = (text: string, vars: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (all, k: string) => String(vars[k] ?? all));

export interface Quest {
  /** The same from its first step to its last, so what you follow stays followed. */
  id: string; kind: Kind;
  title: string; /** One plain line: what to do. */ line: string; /** The same, cut short for the card in the corner. */ short?: string; /** The place, in words. */ where: string; /** What it is worth. */ get: string;
  /** For the map: its region (and section), its spot, and the ring to look in. */
  n: number; k?: number; at?: Pt; ring?: Ring;
}
/** What a source may ask beyond the save: the hour (a faction's first step waits for dark). */
export interface When { now: number; night: boolean }
type Source = (j: Journey, when: When) => Quest[];

const region = (n: number) => REGIONS[n - 1]!;
const place = (n: number, k?: number) => [k === undefined ? undefined : sections(region(n))[k]?.name, region(n).name].filter(Boolean).join(", ");
/** The regions you are walking or have walked: the only ones with anything to do in them. */
const walked = (j: Journey) => { const f = frontier(j).n; return TRAIL_REGIONS.filter((g) => cleared(j, g.n) > 0 || g.n === f).map((g) => g.n); };
/** Ground this journey may stand on. */
const open = (j: Journey, n: number, at: Pt) => bandAt(at.x, at.z) <= cleared(j, n) + 1;

const story: Source = (j) => {
  const now = next(j), f = frontier(j), n = f.n ?? now.n ?? 1, k = f.n === undefined ? undefined : cleared(j, n);
  const gets = WORDS.gets, get = now.kind === "keeper" || now.kind === "mythic" || now.kind === "case" ? gets[now.kind] : now.kind === "flier" || now.kind === "swimmer" || now.kind === "carrier" ? fill(gets.gate, { region: region(n).name }) : gets.tidy;
  const at = now.at ?? (now.n === undefined ? undefined : now.k === undefined ? arenaOf(region(n)) : TRAILS.get(n)?.stones[now.k]);
  const out: Quest[] = [{ id: f.n !== undefined ? `story:${n}:${k}` : f.gate ? `story:gate:${n}` : "story:road", kind: "story", title: WORDS.road, line: now.line, ...(now.short && { short: now.short }), where: place(n, now.k), get, n, ...(now.k !== undefined && { k: now.k }), ...(at && { at: { x: at.x, z: at.z } }) }];
  // the region's case, from its first clue or its first stone; once the lair is all that is left it is the road's own line
  if (f.n !== undefined && now.kind !== "case" && (k! > 0 || j.cases?.[n]?.length) && !solved(j, n) && missing(j, n)) {
    const l = lead(j, n);
    out.push({ id: `story:case:${n}`, kind: "story", title: fill(WORDS.caseTitle, { region: region(n).name }), line: l.line, where: region(n).name, get: gets.case, n, ...(l.at && { at: { x: l.at.x, z: l.at.z } }) });
  }
  return out;
};

const crew: Source = (j) => walked(j).flatMap((n): Quest[] => {
  const s = showIn(j, n), k = crewK(j, n), at = k === undefined ? undefined : crewSpot(n, k);
  return s && k !== undefined && at && cleared(j, n) >= k ? [{ id: `rivals:crew:${n}`, kind: "rivals", title: OPINION.name, line: fill(WORDS.crew, { vehicle: s.vehicle }), where: place(n, k), get: WORDS.gets.crew, n, k, at: { x: at.x, z: at.z } }] : [];
});
const factions: Source = (j, when) => waitingAll({ ...j }, { now: when.now, n: 1, k: 0, night: when.night }).map(({ faction, stage }) => {
  const at = stageSpot(faction, stage.n, stage.k);
  return { id: `rivals:${stage.id}`, kind: "rivals", title: FACTION[faction].name, line: fill(WORDS.faction, { title: stage.title }), where: place(stage.n, stage.k), get: WORDS.gets.faction, n: stage.n, k: stage.k, ...(at && { at }) };
});
/** The ladder's pairs you have reached and not settled: whoever you can tell something first, then, once told, the other side. */
const rungs: Source = (j) => LADDER.rungs.filter((r) => standing(j, r)).map((r) => {
  const told = r.sides.find((s) => s.id === j.ladder?.[r.n]?.told), foe = told && other(r, told), at = leaderSpot((foe ?? r.sides.find((s) => s.tip) ?? r.sides[0]!).id);
  const line = told && foe ? fill(WORDS.rungTold, { told: told.group, foe: foe.group, n: teamOf(j, foe).length }) : fill(WORDS.rungLine, { quarrel: r.quarrel });
  return { id: `rivals:rung:${r.n}`, kind: "rivals", title: fill(WORDS.rung, { a: r.sides[0]!.group, b: r.sides[1]!.group }), line, where: place(r.n, r.k), get: told ? WORDS.gets.rungOwed : WORDS.gets.rung, n: r.n, k: r.k, ...(at && { at: { x: at.x, z: at.z } }) };
});
/** Everyone who wants the Book. The page, following, the map and "that opened something" work for whatever is listed here. */
const RIVALS: readonly Source[] = [crew, rungs, factions];

const stories: Source = (j) => evenings.EVENINGS.flatMap((e): Quest[] => {
  const g = walked(j).includes(e.n) && evenings.ready(j, e) && !evenings.over(j, e) ? evenings.goalOf(j, e) : null;
  if (!g) return [];
  const ink = e.steps.some((s) => s.spots.some((q) => q.ink));
  return [{ id: `side:${e.id}`, kind: "side", title: e.title, line: g.line, where: place(e.n, e.k), get: ink ? WORDS.gets.eveningInk : WORDS.gets.evening, n: e.n, k: e.k, at: g.at }];
});
const lodges: Source = (j) => [...LODGES.values()].flatMap((l): Quest[] => {
  const s = lodgeStage(j, l.id);
  if (s > 1 || !walked(j).includes(l.n) || !open(j, l.n, l.door)) return [];
  return [{ id: `side:lodge:${l.id}`, kind: "side", title: s ? l.s.name : l.s.disguise.name, line: s ? WORDS.lodgeOpen : WORDS.lodge, where: place(l.n, l.s.section), get: WORDS.gets.lodge, n: l.n, k: l.s.section, at: { ...l.door } }];
});
const letters: Source = (j) => {
  const i = j.letters ?? 0, g = BELIEVERS.groups.find((q) => q.id === ROAD[i]), fire = g && POIS.get(g.n)?.find((p) => p.id === campOf(g.id));
  return g && fire && walked(j).includes(g.n) && open(j, g.n, fire) ? [{ id: `side:letter:${i}`, kind: "side", title: WORDS.letters, line: i ? WORDS.letter : WORDS.letterFirst, where: `${g.camp}, ${region(g.n).name}`, get: WORDS.gets.letter, n: g.n, k: 0, at: { x: fire.x, z: fire.z } }] : [];
};

/** The first two stretches of the first road, where little else is near (#8540): the Book points out who waits at the
 *  verge there. Further on, a chance meeting is left to chance. One spot is one line, whoever stands there next. */
const EARLY = 2, MEETING = /^side:meeting:/;
const meetings: Source = (j, when) => (cleared(j, 1) >= EARLY ? [] : meetingsIn(j, 1, when.night).filter((q) => q.k <= cleared(j, 1)).map(({ m, k, at }): Quest => (
  { id: `side:meeting:1:${k}`, kind: "side", title: m.who, line: WORDS.meeting, where: place(1, k), get: WORDS.gets.meeting, n: 1, k, at: { x: at.x, z: at.z } })));

/** You had your word with whoever stood there: the Book stops pointing at the spot. */
export function metAt(j: Journey, n: number, k: number) { if (j.follow === `side:meeting:${n}:${k}`) delete j.follow; }
/** This near, you can see who is there; and the next one only comes once you have gone (main.ts `stepRoad`). */
const IN_SIGHT = 60;

const boards: Source = (j) => walked(j).flatMap((n) => huntsIn(n)).flatMap((h): Quest[] => {
  const s = boardStage(j, h.id);
  if (s === DONE || !open(j, h.n, h.board)) return [];
  const at = s === undefined ? h.board : h.clues[s]?.at ?? h.lair;
  return [{ id: `hunt:${h.id}`, kind: "hunt", title: h.title, line: s === undefined ? WORDS.boardNew : s < CLUES ? fill(WORDS.boardSigns, { found: s, signs: CLUES }) : WORDS.boardLair, where: place(h.n, h.k), get: fill(WORDS.gets.board, { level: h.level }), n: h.n, k: h.k, at: { x: at.x, z: at.z } }];
});

/** The Book's first clue to a cryptid: the ground, the hour, the weather, and which field it can't stand. */
export function firstClue(id: string, n: number): string {
  const c = creature(id), g = region(n), beats = FIELDS.filter((f) => c.fields.some((t) => STRONG[f].includes(t)) && !c.fields.some((t) => STRONG[t].includes(f)));
  return fill(WORDS.clue, { ground: WORDS.ground[g.biome] ?? g.name, hour: NIGHT.has(id) ? WORDS.hours.night : WORDS.hours.any, sky: WORDS.sky[skyOf(g.biome)], field: fill(WORDS.field, { fields: c.fields.join(" and "), beats: beats[0] ?? "almost nothing" }) });
}
/** What lives here that you don't hold. One you are tracking is a hunt; its id is the same, so following it goes on. */
const catches: Source = (j) => walked(j).flatMap((n): Quest[] => [
  ...catchable(j, n).map(({ id, k, level }): Quest => {
    const c = creature(id), t = j.tracks?.[id]?.n === n ? trackOf(j, id) : undefined, base = { id: `catch:${id}`, title: c.name, n };
    if (!t) { const at = TRAILS.get(n)?.stones[k]; return { ...base, kind: "catch", line: firstClue(id, n), where: place(n, k), get: fill(WORDS.gets.catch, { kind: c.archetype, level }), k, ...(at && { at: { x: at.x, z: at.z } }) }; }
    const at = t.sign ?? t.den, name = c.name;
    return { ...base, kind: "hunt", line: fill(t.s === 0 ? WORDS.trackSign : t.s < SIGNS ? WORDS.trackRing : WORDS.trackNear, { name }), ...(t.s === 0 && { short: fill(WORDS.trackSignShort, { name }) }), where: place(n, t.den.k), get: WORDS.gets.track, k: t.den.k, at: { x: at.x, z: at.z }, ...(t.ring && { ring: t.ring }) };
  }),
  // the region's mythic, beaten and gone back to its arena
  ...(cleared(j, n) >= SECTIONS && !owns(j, mythicOf(region(n)).id) ? [{ id: `catch:${mythicOf(region(n)).id}`, kind: "catch" as const, title: mythicOf(region(n)).name, line: WORDS.loose, where: place(n, SECTIONS - 1), get: WORDS.gets.loose, n, k: SECTIONS - 1, at: arenaOf(region(n)) }] : []),
]);

const ALL: readonly Source[] = [story, ...RIVALS, stories, lodges, letters, meetings, boards, catches];
/** Everything open now. The same cryptid roaming two regions is listed once: where you are tracking it, else the later one. */
export function quests(j: Journey, when: When = { now: 0, night: false }): Quest[] {
  const out = new Map<string, Quest>();
  for (const q of ALL.flatMap((s) => s(j, when))) if (out.get(q.id)?.kind !== "hunt") out.set(q.id, q);
  return [...out.values()];
}
/** The same list as you read it standing at `me` in region n: what roams here is as far off as its nearest den, which is
 *  where a hunt for it would lead, and not as its section's stone. A chance meeting you are standing by needs no pointing out. */
export const readAt = (list: readonly Quest[], j: Journey, me: Pt, n: number): Quest[] => list.flatMap((q) => {
  if (MEETING.test(q.id) && gap(q, me) < IN_SIGHT) return [];
  const id = q.kind === "catch" && q.n === n && q.k !== SECTIONS - 1 ? q.id.slice("catch:".length) : undefined, den = id && nearestDen(j, id, n, me);
  return [den ? { ...q, k: den.k, where: place(n, den.k), at: { x: den.x, z: den.z }, get: fill(WORDS.gets.catch, { kind: creature(den.id).archetype, level: den.level }) } : q];
});
const gap = (q: Quest, me: Pt) => (q.at ? Math.hypot(q.at.x - me.x, q.at.z - me.z) : 0);
/** The road's own next step, which leads the Story however near a clue to the case lies: it is where the Book points unless told otherwise. */
const isRoad = (q: Quest) => q.kind === "story" && !q.id.startsWith("story:case:");
/** By kind: the road before the case, then the nearest to `me` first. */
export function byKind(list: readonly Quest[], me: Pt): Record<Kind, Quest[]> {
  const of = (kind: Kind) => list.filter((q) => q.kind === kind).sort((a, b) => Number(isRoad(b)) - Number(isRoad(a)) || gap(a, me) - gap(b, me));
  return { story: of("story"), rivals: of("rivals"), side: of("side"), hunt: of("hunt"), catch: of("catch") };
}

/** Points the Book at quest `id`, or, for the one it points at already, back down the road. Following something that
 *  roams here starts tracking it, from where you stand. */
export function follow(j: Journey, id: string, me: Pt, when?: When): boolean {
  if (j.follow === id) { delete j.follow; return false; }
  const q = quests(j, when).find((x) => x.id === id);
  if (!q) return false;
  const beast = /^catch:(.+)$/.exec(id)?.[1];
  if (beast && q.k !== SECTIONS - 1) start(j, beast, q.n, me); // at the arena there is nothing to track: it is standing there
  j.follow = id;
  return true;
}
/** What you asked it to point at, while it is open and somebody in the line-up can stand; else undefined, and next.ts says. */
export function followed(j: Journey, when?: When): Quest | undefined {
  return j.follow === undefined || next(j).kind === "heal" ? undefined : quests(j, when).find((q) => q.id === j.follow);
}

/** Everything this journey has finished, by a name that never comes back. */
export function finished(j: Journey): Set<string> {
  return new Set([
    ...(wonOnce(j) ? ["won"] : []), ...j.pages.map((p) => `page:${p}`), ...(j.factions?.done ?? []).map((s) => `step:${s}`),
    ...Object.entries(j.road?.crew ?? {}).flatMap(([n, r]) => (r === "won" ? [`crew:${n}`] : [])),
    ...Object.entries(j.ladder ?? {}).flatMap(([n, r]) => (r.beat ? [`rung:${n}`] : [])),
    ...evenings.EVENINGS.filter((e) => evenings.over(j, e)).map((e) => `evening:${e.id}`),
    ...Object.entries(j.lodges ?? {}).flatMap(([id, s]) => (s > 1 ? [`lodge:${id}`] : [])), ...Array.from({ length: j.letters ?? 0 }, (_, i) => `letter:${i}`),
    ...Object.entries(j.hunts ?? {}).flatMap(([id, s]) => (s === DONE ? [`board:${id}`] : [])), ...[...j.party, ...j.journal].map((m) => `held:${m.id}`),
  ]);
}
/** The journey as it stood, to tell what a finish opened. */
export interface Mark { done: ReadonlySet<string>; /** What was on the page: each quest's title, by its id. */ open: ReadonlyMap<string, string> }
export const markOf = (j: Journey, when?: When): Mark => ({ done: finished(j), open: new Map(quests(j, when).map((q) => [q.id, q.title])) });
/** One line on what finishing something since `was` opened, or null when nothing was finished. The next stone is no news
 *  (demand.ts `worldLineOf` says it, and what a bind means), so a stone or a bind that opened only that is quiet. */
export function openedSince(was: Mark, j: Journey, when?: When): string | null {
  const news = [...finished(j)].filter((d) => !was.done.has(d));
  if (!news.length) return null;
  const list = quests(j, when), fresh = list.filter((q) => !was.open.has(q.id) && !MEETING.test(q.id) && !/^story:\d+:[1-9]\d*$/.test(q.id));
  // the people first: what lives here can wait to be told
  const rank: Record<Kind, number> = { rivals: 0, side: 1, story: 2, hunt: 3, catch: 4 }, first = fresh.sort((a, b) => rank[a.kind] - rank[b.kind])[0];
  if (first?.id === "rivals:crew:1" && !was.done.has("won")) {
    const side = fresh.find((q) => q.kind === "side");
    return side ? fill(WORDS.crewOr, { crew: WORDS.crewComes, title: side.title, where: side.where }) : WORDS.crewComes;
  }
  if (first) return fill(fresh.length > 1 ? WORDS.openedMore : WORDS.opened, { title: first.title, where: first.where, n: fresh.length - 1 });
  if (news.every((d) => /^(won$|page:|held:)/.test(d))) return null;
  const over = news.map((d) => `:${d.replace(/^(step|evening|board):/, "")}`), ended = [...was.open].find(([id]) => over.some((d) => id.endsWith(d)))?.[1];
  return fill(ended ? WORDS.ended : WORDS.openedNone, { title: ended ?? "", next: next(j).line });
}
