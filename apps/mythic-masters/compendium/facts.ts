// What the compendium takes from the game itself, so none of it can go stale: `facts`, the numbers the .md files here
// name in braces, and `pages()`, the entries written from the game's data (the rules, creatures, regions, the story
// bible, and the people you meet). Ask it with `bun run compendium mythic-masters "..."`.
import factionsDoc from "../docs/FACTIONS.md" with { type: "text" };
import undergroundDoc from "../docs/UNDERGROUND.md" with { type: "text" };
import believers from "../content/believers.json";
import cities from "../content/cities.json";
import crew from "../content/second-opinion.json";
import institute from "../content/faction-institute.json";
import lamplighters from "../content/faction-lamplighters.json";
import office from "../content/faction-office.json";
import story from "../content/story.json";
import underRoads from "../content/under-roads.json";
import { TALE } from "../src/creatures.ts";
import { ENTRANCES } from "../src/entrances.ts";
import { mythicOf, sections, STARTERS, TRAIL_REGIONS } from "../src/journey.ts";
import { LADDER } from "../src/ladder.ts";
import { DEFAULT_FEEL, FACTION_KIND, KIND, OPENINGS, REACT, RIVAL_KIND } from "../src/opener.ts";
import { DELAY } from "../src/net/duel.ts";
import { REGIONS, type Region } from "../src/regions.ts";
import { body, creature, ROSTER } from "../src/roster.ts";
import { RULES } from "../src/rules.ts";
import { ARENA, CAUGHT, HEAVY, HZ, PERFECT, ROUND_TICKS, TAKEOFF } from "../src/sim.ts";
import { awake, SEASON, tierOf } from "../src/tiers.ts";
import { CITIES } from "../src/world/cities.ts";
import { EVENINGS } from "../src/world/evenings.ts";
import { SOCIETIES } from "../src/world/lodges.ts";
import { EVERY, STIRS, TITANS, WORDS } from "../src/world/titans.ts";
import { LAMP_MEET_R } from "../src/world/tools.ts";
import { GATES, MEET_R, NIGHT_MEET_R } from "../src/world/world.ts";

const pc = (x: number) => Math.round(x * 100);
/** Seconds of level flight from full stamina: what it holds, over what a second in the air spends. */
const aloft = (id: string) => { const b = body(creature(id)); return Math.round((b.stamina / b.lift) * 10) / 10; };

export const facts = {
  roster: ROSTER.length,
  regions: { all: REGIONS.length, trails: TRAIL_REGIONS.length, far: REGIONS.filter((g) => g.tier === "high-level").length, soon: REGIONS.filter((g) => g.tier === "coming-soon").length },
  starters: STARTERS.map((id) => creature(id).name).join(", "),
  fight: { hz: HZ, seconds: ROUND_TICKS / HZ, ring: ARENA.radius * 2, ceiling: ARENA.ceiling, slower: pc(HEAVY - 1), caught: pc(CAUGHT.hurt), perfect: pc(PERFECT.worth - 1), guard: PERFECT.guard, late: PERFECT.late },
  fly: { takeoff: pc(TAKEOFF), wolpertinger: aloft("wolpertinger"), jersey: aloft("jersey-devil"), roc: aloft("roc") },
  bot: { min: REACT.min / HZ, max: REACT.max / HZ, read: pc(OPENINGS.read), guard: pc(OPENINGS.guard), knee: pc(OPENINGS.knee), feel: DEFAULT_FEEL },
  kind: { first: pc(KIND[0]), second: pc(KIND[1]), third: pc(KIND[2]), rival: pc(RIVAL_KIND), faction: pc(FACTION_KIND) },
  duel: { min: DELAY.min, max: DELAY.max },
  meet: { day: MEET_R, night: NIGHT_MEET_R, lamp: LAMP_MEET_R },
  titan: { every: EVERY, stirs: STIRS },
  evenings: EVENINGS.length,
};

/** What players call things here, after the word the entries use. */
export const same = [
  ["creature", "monster", "beast", "animal", "cryptid", "critter"], ["boss", "mythic"], ["bind", "catch", "caught", "capture", "captured", "tame"],
  ["line-up", "line up", "team", "party", "squad"], ["release", "let go", "let one go", "let it go", "set free", "get rid of"], ["region", "area", "zone"],
  ["fight", "match", "battle", "combat"], ["foe", "enemy", "enemies", "opponent"], ["level", "levelling", "leveling"], ["fast", "faster", "speed", "quicker"],
  ["office", "government", "suits"], ["institute", "scientist"], ["underkin", "cave people", "cave folk"], ["deepcut", "mining company"], ["friend", "mate", "buddy", "buddies"],
];

// --- entries ----------------------------------------------------------------------------------------------------------

const MAX = 110; // words: under the format's 120, so a heading line never tips one over
const count = (s: string) => s.split(/\s+/).filter(Boolean).length;
/** Whole paragraphs together, as many as fit in one entry. */
function parts(says: readonly string[], max = MAX): string[][] {
  const out: string[][] = [[]];
  for (const s of says) {
    if (out.at(-1)!.length && count([...out.at(-1)!, s].join(" ")) > max) out.push([]);
    out.at(-1)!.push(s);
  }
  return out;
}
/** The first whole sentences of a text that fit. */
function short(text: string, max: number): string {
  const all = text.match(/[^.!?]+[.!?]+["”']?\s*/g) ?? [text];
  let out = "";
  for (const s of all) { if (out && count(out + s) > max) break; out += s; }
  return out.trim();
}
// Quoted words go in as they are, but a brace or a new heading in them would be read as the format's own.
const plain = (s: string) => s.replace(/[{}]/g, "").replace(/\s*\n\s*/g, " ");
const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const entry = (title: string, kind: string, text: string, more: { also?: string[]; see?: string[] } = {}) =>
  `## ${title}\n\`${kind}\`${more.also?.length ? ` · also: ${more.also.map((a) => a.replaceAll(",", "")).join(", ")}` : ""}${more.see?.length ? ` · see: ${more.see.join(", ")}` : ""}\n\n${plain(text)}\n`;

/** A doc's tables, a row at a time, cells as plain words. */
const rows = (doc: string) => doc.split("\n").filter((l) => l.startsWith("|") && !/^\|[\s|:-]+$/.test(l)).map((l) => l.split("|").slice(1, -1).map((c) => c.replace(/[`*]/g, "").trim()));
const regionOf = (n: number): Region | undefined => REGIONS.find((g) => g.n === n);
const nameOf = (n: number) => regionOf(n)?.name ?? `region ${n}`;

/** What each rule is called here, and what a player calls it: a rule too long for one entry is several, each with a name
 *  of its own. A rule that grows or is new says so below, by name. */
const CALLED: Record<number, [title: string, ...also: string[]][]> = {
  1: [["Controls and stamina", "keys", "buttons", "breath", "tired", "exhausted"], ["Energy", "meter", "special cost", "ultimate cost", "strongest move"], ["What beats what in a swing", "attack circle", "hold an attack", "charge"]],
  2: [["Fields", "types", "elements", "type chart", "weakness", "resist"]],
  3: [["Levels", "stats", "stronger", "level cap"], ["When a foe is too strong", "warning", "level gap", "outmatched", "walk away"]],
  4: [["XP", "experience", "level up", "who earns it", "whole team"]],
  5: [["Health between fights", "heal", "healing", "campfire", "wild food", "revive"]],
  6: [["When a creature is knocked out", "fainted", "down", "send in the next"], ["Losing a fight", "defeat", "all knocked out", "penalty", "death"]],
  7: [["Binding", "catch", "catching", "capture", "tame", "how to catch a creature"], ["Ink and the trace", "tries", "draw", "tracked", "luck", "chance"], ["Knocked out before it is bound", "catch too late", "it gets away"]],
  8: [["The line-up and the Compendium", "carry with me", "carry limit", "how many can I own", "swap", "release", "roster size"]],
  9: [["The trail", "sections", "stones", "keepers", "progress"], ["Levels of the wild ones", "dens"]],
  10: [["Roads and gates", "unlock a region", "next region", "flier", "swimmer"]],
  11: [["Tiers", "rarity", "rare", "common", "legendary", "spawn rate"]],
  12: [["Night", "dark", "day length", "sleep", "morning", "safe", "lit paths"], ["What stalks you in the dark", "stalker", "chased", "following me", "caught at night"]],
  13: [["Night-only and seasonal creatures", "after dark", "season", "event", "winter", "Christmas"]],
  14: [["Sighting boards", "hunts", "reports", "optional"]],
  15: [["The three factions", "groups", "quests", "steps"]],
  16: [["The Book's demands", "what it wants next", "spare ink"]],
  17: [["Joining a friend's fight", "co-op", "team up", "harder with friends", "how many players", "gang up"], ["Rewards in a shared fight", "co-op XP", "who gets the creature"]],
  18: [["Fast travel", "teleport", "campfire", "map", "get around faster"]],
  19: [["The wild ones of the far south", "regions 10 to 16", "no boss"]],
  20: [["Saving", "save file", "another device", "phone", "progress", "new journey"]],
};
function rules(): string[] {
  return RULES.flatMap((r) => {
    const bits = parts(r.says), names = CALLED[r.n] ?? [];
    if (bits.length !== names.length) throw new Error(`rule ${r.n} ("${r.title}") makes ${bits.length} entries and CALLED in facts.ts names ${names.length}`);
    return bits.map((says, i) => { const [title, ...also] = names[i]!; return entry(title, "mechanic", says.join("\n\n"), { also, see: ["src/rules.ts", "docs/RULES.md"] }); });
  });
}

function creatures(): string[] {
  return ROSTER.map((c) => {
    const g = regionOf(c.region), trail = g && TRAIL_REGIONS.includes(g) ? sections(g) : [], b = body(c), star = c.moves.find((m) => m.slot === "ultimate");
    const boss = TRAIL_REGIONS.find((t) => mythicOf(t).id === c.id), at = trail.filter((s) => s.wilds.includes(c.id)).map((s) => s.name), season = SEASON[c.id];
    const text = [
      TALE[c.id] ?? "",
      `A ${tierOf(c.id)} ${c.archetype} of ${and(c.fields)}, from ${nameOf(c.region)}. ${c.heightM} m, ${c.massKg} kg, ${Math.round(b.hp)} health, ${b.topSpeed.toFixed(1)} m a second.`,
      star ? `Its own move: ${star.name} (${star.field}).` : "",
      boss ? `It is the boss of ${boss.name}, in its lair at the end of the trail.` : at.length ? `Wild at ${and(at.slice(0, 4))}.` : "",
      season ? "It roams only in its season." : awake(c.id, false) ? "" : "It roams only after dark.",
      ENTRANCES[c.id] ? `How it comes in: ${ENTRANCES[c.id]!.only}.` : "",
    ];
    return entry(c.name, "creature", text.filter(Boolean).join(" "), { also: c.aka, see: ["src/creatures.ts", `content/lore/${c.id}.json`].slice(0, PAPERS.has(c.id) ? 2 : 1) });
  });
}
// Creatures with papers of their own under content/lore.
const PAPERS = new Set([...new Bun.Glob("*.json").scanSync(`${import.meta.dir}/../content/lore`)].map((f) => f.replace(".json", "")));

function regions(): string[] {
  return REGIONS.filter((g) => g.tier !== "coming-soon").flatMap((g) => {
    const road = TRAIL_REGIONS.includes(g) ? sections(g) : [], feel = story.areas.find((a) => a.region === g.id)?.feel ?? "", city = [...CITIES.values()].find((c) => c.n === g.n);
    const wild = [...new Set(road.flatMap((s) => s.wilds))].map((id) => creature(id).name), gate = GATES[g.n];
    const page = entry(g.name, "place", [
      `Region ${g.n}, ${g.block}.`, short(feel, 40),
      road.length ? `Its trail runs from ${road[0]!.name} to ${road.at(-1)!.name}, where its boss waits: ${mythicOf(g).name}.` : "It is built and high level, with no trail, keepers or boss yet.",
      wild.length ? `Wild there: ${and(wild)}.` : "", city ? `Its city is ${city.name}.` : "", gate ? `The road in needs a ${gate.needs} in the line-up.` : "",
    ].filter(Boolean).join(" "), { also: [`region ${g.n}`, ...(g.n === 1 ? ["first region", "where you start"] : [])], see: ["src/regions.ts", "src/journey.ts"] });
    const lore = g.lore ? [entry(`The legend of ${g.name}`, "lore", `${short(g.lore.legend, 75)} Told by: ${short(g.lore.from, 25)}`, { see: ["src/lore.ts"] })] : [];
    const stops = road.length ? parts(road.map((s) => `${s.name}: ${short(s.lore, 22)}`), 100).map((p, i) => entry(`Places on the ${g.name} trail${i ? ` (part ${i + 1})` : ""}`, "place", p.join("\n"), { see: ["src/journey.ts"] })) : [];
    return [page, ...lore, ...stops];
  });
}

/** Beings held sacred today, never a fighter: told by the region that holds them. */
function sacred(): string[] {
  const held = REGIONS.flatMap((g) => { const names = g.folklore.filter((b) => b.sacred).map((b) => b.name); return names.length ? [`${g.name}: ${and(names)}.`] : []; });
  return parts(["These are held sacred by living people. They are setting and story, never a creature you fight or bind.", ...held]).map((p, i) =>
    entry(i ? `Sacred beings (part ${i + 1})` : "Sacred beings", "lore", p.join(" "), { also: ["off limits", "never a fighter"], see: ["src/regions.ts#sacredIds", "src/lore.ts"] }));
}

/** The story bible's threads, and every beat the game plays. One the owner has not said yes to says so; one only the
 *  owner may write is an open question. */
function threads(): string[] {
  return story.arcs.flatMap((a) => [
    entry(`Story thread: ${a.title}`, "story", `${short(a.pitch, 70)} ${a.beats.filter((b) => b.status === "built").length} of its ${a.beats.length} beats are in the game.`, { see: ["content/story.json", "docs/STORY.md"] }),
    ...a.beats.map((b) => {
      const left = "owner" in b && b.owner && b.status !== "built";
      const note = left ? "The owner writes this one. Not in the game." : b.status === "built" ? "" : "An idea: the owner has not said yes, and it is not in the game.";
      return entry(a.beats.some((x) => x !== b && x.title === b.title) || TITLES.has(b.title) ? `${b.title} (${a.title})` : b.title, left ? "open" : "story", `${short(b.text, 90)} ${note}`, { also: [a.title], see: ["content/story.json"] });
    }),
  ]);
}
// Beat titles that something else here is already called.
const TITLES = new Set<string>([...ROSTER.map((c) => c.name), ...REGIONS.map((g) => g.name), ...TITANS.map((t) => WORDS[t.id].name)]);

/** What you would call the Office, the Institute and the Lamplighters if you had only seen them. */
const DOES = (rows(factionsDoc).find((r) => r[0] === "What they do with a cryptid") ?? []).slice(1);
const KNOWN = [["government agents", "grey suits"], ["scientists", "research team"], ["locals", "rangers", "who lights the paths"]];
const ABOUT = new Map(cities.cities.map((c) => [c.n, c.about]));
function people(): string[] {
  const groups = [office, institute, lamplighters].map((f, i) => entry(f.name, "person",
    `One of the three factions. They call you ${f.calls}. What they do with a creature: ${DOES[i]} ${f.people.map((p) => `${p.name}: ${short(p.role, 12)}`).join(" ")} What they think the Book is (they are wrong): ${short(f.theory, 40)}`,
    { also: [f.short, "faction", ...KNOWN[i]!], see: [`content/faction-${["office", "institute", "lamplighters"][i]}.json`, "docs/FACTIONS.md"] }));
  const friends = believers.groups.map((g) => entry(g.name, "person", `Friendly believers at the first campfire of ${nameOf(g.n)}. ${short(g.meet, 70)}`, { also: ["believers"], see: ["content/believers.json"] }));
  const lodges = SOCIETIES.map((s) => entry(s.name, "person", `The secret society of ${nameOf(s.n)}. ${short(s.want, 60)} Their lodge looks like this: ${s.disguise.name}. It opens when you use the things outside it in the order its sign says.`, { also: ["society", "lodge"], see: [`content/society-${s.id}.json`] }));
  const towns = [...CITIES.values()].map((c) => entry(c.name, "place", `The city of ${nameOf(c.n)}. ${ABOUT.get(c.n) ?? ""}`, { also: ["city", "town"], see: ["content/cities.json", "src/world/cities.ts"] }));
  const rungs = LADDER.rungs.map((r, i) => entry(`Ladder rung ${i + 1}: ${and(r.sides.map((s) => s.group))}`, "story", `In ${nameOf(r.n)}. ${r.quarrel} You face one of their leaders: ${r.sides.map((s) => s.leader).join(", or ")}.`, { also: ["rival"], see: ["content/ladder.json", "docs/LADDER.md"] }));
  const con = entry(crew.name, "person", `Three con artists who want the Book for their show. ${Object.values(crew.people).map((p) => `${p.name}: ${p.sub.toLowerCase()}.`).join(" ")} They wait once in every region with a new disguise and a worse vehicle (${crew.shows.map((s) => s.vehicle).join(", ")}) and fight you three against three.`, { also: ["con artists", "grifters"], see: ["content/second-opinion.json"] });
  const pens = underRoads.crews.map((c) => entry(`The pen under ${nameOf(c.n)}`, "story", `${c.leader} of ${c.crew} holds ${and(c.pen.map((id) => creature(id).name))} in the great room of the cave. Win the team fight and the pen is open for good. ${c.kin} of the Underkin is there after.`, { also: ["cave", "held", "cage"], see: ["content/under-roads.json", "docs/UNDERGROUND.md"] }));
  const titans = TITANS.map((t) => entry(WORDS[t.id].name, "creature", `A titan, ${t.length} m long, in ${nameOf(t.region)}. You cannot fight it: you run or hide. ${short(WORDS[t.id].page, 60)}`, { also: ["titan"], see: ["src/world/titans.ts", "content/titans.json"] }));
  return [con, ...towns, ...groups, ...friends, ...lodges, ...rungs, ...pens, ...titans];
}

/** The factions' steps, and everyone named in a "People" row of their pages. */
function cast(): string[] {
  const named = [factionsDoc, undergroundDoc].flatMap((doc) => {
    const all = rows(doc), groups = all[0] ?? [], who = all.find((r) => r[0] === "People") ?? [];
    return who.slice(1).flatMap((cell, i) => [...cell.matchAll(/([^(),][^(),]*) \(([^)]+)\)/g)].map((m) =>
      entry(m[1]!.trim().replace(/^the /, "The "), "person", `Of ${groups[i + 1]!.replace(/^The /, "the ")}. ${m[2]!.replace(/^./, (c) => c.toUpperCase())}.`, { also: [groups[i + 1]!], see: [doc === factionsDoc ? "docs/FACTIONS.md" : "docs/UNDERGROUND.md"] })));
  });
  const steps = rows(factionsDoc).flatMap(([id = "", where = "", what = ""]) => {
    const m = /^(office|institute|lamplighters)\.(\d) (.+)$/.exec(id);
    return m ? [entry(`Step: ${m[3]}`, "story", `The ${m[1]}'s step ${m[2]}, in ${where}. ${what}`, { see: ["docs/FACTIONS.md", `content/faction-${m[1]}.json`] })] : [];
  });
  const cross = factionsDoc.split("## Where the three cross")[1]?.split("\n## ")[0] ?? "";
  const crossings = parts(rows(cross).slice(1).map(([what = "", how = ""]) => `${what}: ${how}`), 90).map((p, i) =>
    entry(`What you did changes the factions${i ? ` (part ${i + 1})` : ""}`, "story", p.join("\n"), { also: ["choices", "consequences", "promise", "broken promise"], see: ["docs/FACTIONS.md"] }));
  return [...named, ...steps, ...crossings];
}

export const pages = () => [...rules(), ...creatures(), ...regions(), ...sacred(), ...threads(), ...people(), ...cast()].join("\n");
