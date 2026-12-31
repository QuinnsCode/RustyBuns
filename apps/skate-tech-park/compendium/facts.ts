// What the compendium takes from the game itself, so none of it can go stale: `facts`, the numbers the .md files here
// name in braces, and `pages()`, the entries written from the game's data (parks, regions, tricks, grinds, stalls, grabs,
// weather, scenery, landmarks, flick layouts, the chasing animals, the judge's measures). Ask it with
// `bun run compendium skate-tech-park "..."`.
import { readdirSync, readFileSync } from "node:fs";
import { written } from "@rustybuns/util/compendium";
import JUDGE from "../scripts/judge/reference.json";
import { ACTIONS } from "../src/bindings.ts";
import { CATCH, CLOSE, GRACE, HEAD_START, PACE, SPECIES, type Species } from "../src/chaser.ts";
import type { Stroke } from "../src/flick.ts";
import { PROFILES } from "../src/flick-profiles.ts";
import { GRIND_NAME, GRIND_POINTS, type GrindKind, restOf, STALL_NAME, STALL_POINTS, type StallKind, tippiness } from "../src/grinds.ts";
import { BOARD } from "../src/level.ts";
import { HILL, WORKS } from "../src/levels/earthworks.ts";
import { BEATS, type BeatName, GAP_SECONDS } from "../src/levels/lines.ts";
import { BIOMES, type Biome, type Goal, GROWTH, MAP, type ParkSpec, type PeakModel, PEAK_MODELS, SPREAD, TERRAIN_SCALE } from "../src/levels/park.ts";
import { type ParkRow, PARKS, REGIONS, regionOf } from "../src/levels/parks.ts";
import { SCATTER } from "../src/levels/scatter.ts";
import { MAX_RIDERS } from "../src/net/room.ts";
import { CATALOG } from "../src/parts.ts";
import { ALERT } from "../src/render/critters.ts";
import { MOODS, type MoodName } from "../src/render/weather.ts";
import { BAIL_TIME, JETS, SCALE, SIDE_FEELS } from "../src/sim.ts";
import { type Flick, TRICKS } from "../src/tricks.ts";

const and = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const say = (xs: readonly (string | false | undefined)[]) => xs.filter(Boolean).join(" ");
const kmh = (metresASecond: number) => Math.round(metresASecond * 3.6);
const tenth = (x: number) => Math.round(x * 10) / 10;

/** A number a file keeps to itself, read out of its text, so the entries still can't disagree with it. */
function kept(file: string, name: string): number {
  const n = Number(new RegExp(`\\b${name}\\s*[:=] ([\\d.]+)`).exec(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"))?.[1]);
  if (!Number.isFinite(n)) throw new Error(`${file} has no number called ${name} (compendium/facts.ts reads it)`);
  return n;
}
const ride = (name: string) => kept("sim.ts", name);
const G = ride("G"), T = Math.sqrt(SCALE), LONG = 2 * BOARD.halfLen;
const pop = (G * ride("OLLIE_AIR") * Math.sqrt((LONG / 0.8) * (9.81 / G))) / 2;
const key = (id: string) => (ACTIONS.find((a) => a.id === id)?.keys[0] ?? "?").replace(/^Key/, "").replace(/Left$/, "");

/** Every park's own spec, without building its ground (that takes seconds). */
const isSpec = (v: unknown): v is ParkSpec => typeof v === "object" && v !== null && "zone" in v && "sites" in v && "spawns" in v;
const NOT_PARKS = ["index.ts", "picker.ts", "thumb.ts"];
const files = readdirSync(new URL("../src/levels/", import.meta.url)).filter((f) => f.endsWith(".ts") && !NOT_PARKS.includes(f)).sort();
const SPECS: ParkSpec[] = (await Promise.all(files.map((f) => import(`../src/levels/${f}`).then((m: object): ParkSpec[] => Object.values(m).filter(isSpec))))).flat();
const rowOf = (s: ParkSpec): ParkRow => {
  const row = PARKS.find((p) => p.id === s.id || p.places?.includes(s.id));
  if (!row) throw new Error(`${s.id} is in no national park (src/levels/parks.ts)`);
  return row;
};
const airOf = (s: ParkSpec) => s.weather ?? "golden";

export const facts = {
  parks: PARKS.length, levels: SPECS.length, riders: MAX_RIDERS,
  board: { long: LONG, wide: BOARD.halfWid * 2, scale: SCALE },
  speed: { push: kmh(kept("sim.ts", "top") * T), jets: kmh(JETS.boostTop), slam: kmh(ride("SLAM") * T) },
  pop: { high: tenth((pop * pop) / (2 * G)), hang: tenth((2 * pop) / G), coyote: ride("COYOTE") },
  fall: { drop: Math.round((4 / 0.8) * LONG), lengths: 4 / 0.8, down: BAIL_TIME, caught: Math.round(ride("CATCH") * 100) },
  chain: { window: ride("CHAIN_WINDOW"), most: ride("CHAIN_MAX"), link: ride("LINK"), combo: kept("levels/goals.ts", "COMBO_WINDOW") },
  points: {
    manual: ride("MANUAL_POINTS"), grab: ride("GRAB_POINTS"), wall: ride("WALL_POINTS"), stall: ride("STALL_HOLD"), revert: ride("REVERT_POINTS"),
    nollie: ride("NOLLIE_BONUS"), comply: ride("COMPLY_BONUS"), plant: ride("PLANT_BONUS"),
  },
  comply: Math.round(ride("COMPLY_POP") * 100), tweak: ride("TWEAK"),
  stall: { reach: ride("STALL_REACH"), most: ride("STALL_MAX") }, wall: { least: ride("WALL_MIN"), most: ride("WALL_MAX") },
  clip: Math.round(ride("CLIP_KEEP") * 100), vert: ride("VERT_AIR") * SCALE,
  feel: { keep: Math.round(SIDE_FEELS.c.scrub * 100), back: Math.round(SIDE_FEELS.c.rebound * 100) },
  map: { wider: MAP, spread: SPREAD, scale: TERRAIN_SCALE, cell: SCATTER.cell * SPREAD, cuts: WORKS.hillMax, most: Math.floor(WORKS.hillMax * GROWTH), near: WORKS.near, gentle: HILL.min, steep: HILL.max },
  fence: { posts: kept("render/barrier.ts", "POSTS"), tall: kept("render/barrier.ts", "TALL"), glow: kept("render/barrier.ts", "NEAR") },
  line: GAP_SECONDS, tour: kept("render/tour.ts", "STOP_SECONDS"), weak: kept("scenario.ts", "WEAK_MS"),
  chase: { wait: GRACE, start: HEAD_START, caught: CATCH, close: CLOSE },
  key: { ollie: key("ollie"), nollie: key("nollie"), comply: key("noComply"), manual: key("manual"), nose: key("noseManual"), jets: key("boost"), fan: key("fan"), swap: key("swap") },
};

/** What people call things here, after the word the entries use. */
export const same = [
  ["board", "skateboard", "fingerboard", "deck"], ["roadster", "car", "rocket car", "vehicle"], ["jets", "rockets", "thrusters", "boost", "nitro", "turbo"],
  ["ollie", "jump", "hop", "leap"], ["bail", "fall", "crash", "wipe out", "tumble", "fall off"], ["grind", "slide along", "ride along a rail"],
  ["rail", "bar", "pipe to grind"], ["ledge", "curb", "kerb", "edge"], ["manual", "wheelie", "balance on two wheels"], ["park", "level", "map", "world", "place"],
  ["kicker", "ramp", "launch"], ["quarter pipe", "curved ramp"], ["bowl", "pool"], ["coping", "lip", "rim of the ramp"], ["combo", "chain", "string of tricks"],
  ["phone", "mobile", "touchscreen", "tablet", "thumb"], ["flick pad", "swipe", "drag"], ["gamepad", "controller", "joystick"], ["weather", "sky", "climate"],
  ["snow", "snowy", "cold"], ["rain", "rainy", "wet"], ["dust", "dusty", "sandy"], ["mist", "misty", "foggy", "fog"], ["bear", "animal that chases"],
  ["room", "lobby", "party", "multiplayer", "online"], ["finish", "paint job", "paint", "cosmetic"], ["money", "pay", "buy", "price", "cost"], ["trailer", "film", "video", "movie"],
  ["spawn", "starting place", "start point", "where you start"], ["scenery", "plants", "trees"], ["landmark", "famous thing", "monument"], ["slow computer", "old laptop", "weak machine", "laggy", "stutter"],
  ["judge", "scorecard", "marker"], ["footage", "real clips", "filmed"], ["agent", "ai", "bot"], ["hillside", "slope", "hill"], ["earthworks", "dug into the ground", "excavated"],
  ["wall", "fence", "barrier", "boundary"], ["stairs", "steps", "staircase"], ["points", "score"], ["goal", "objective", "mission", "challenge"], ["camera", "view"],
  ["triangles", "polygons", "polys"], ["switch", "wrong foot", "other foot"], ["picker", "menu", "chooser"], ["friend", "mate", "pal", "buddy"],
].map((group) => group.map((w) => w.toLowerCase()));

// --- the parks --------------------------------------------------------------------------------------------------------

const AIR: Record<MoodName, { also: string[]; is: string }> = {
  golden: { also: ["sunset", "default", "golden hour", "evening light"], is: "A low warm sun and drifting motes. What a park gets when it asks for nothing." },
  noon: { also: ["midday", "sunny", "clear blue sky", "bright"], is: "A high white sun and a deep blue sky, the furthest you can see." },
  dusk: { also: ["twilight", "pink sky", "purple", "nearly dark"], is: "A pink and indigo sky with the sun almost down." },
  overcast: { also: ["cloudy", "grey", "dull"], is: "Grey cloud over everything and flat light. Nothing falls." },
  rain: { also: ["wet", "pouring", "drizzle"], is: "Streaks that lean into the wind, a grey sky and dark shiny ground." },
  storm: { also: ["lightning", "thunder", "thunderstorm", "tempest"], is: "Heavy rain, the darkest sky and lightning." },
  snow: { also: ["snowy", "skate in the snow", "blizzard", "white ground", "winter"], is: "Falling flakes, and the flat ground turns white." },
  dust: { also: ["sandstorm", "desert air", "orange haze"], is: "An orange haze with grit blowing through it." },
  mist: { also: ["fog", "haze", "can't see far"], is: "Fog that closes in near the ground, and drifting motes." },
};
const moods = () => (Object.keys(MOODS) as MoodName[]).map((k) => {
  const here = SPECS.filter((s) => airOf(s) === k).map((s) => s.name), shown = here.slice(0, 14);
  return written(`${cap(k)} weather`, "mechanic", say([AIR[k].is, here.length ? `${here.length} ${here.length === 1 ? "level has" : "levels have"} it: ${and(here.length > shown.length ? [...shown, "more"] : shown)}.` : "No park has it by itself.", `Any park can wear it: add ?weather=${k} to the address.`]), { also: [...AIR[k].also, "which parks", "which place should I pick", "air", "switch it on", "how my map looks in", "change the weather"], see: ["src/render/weather.ts#MOODS"] });
});

const GROWS: Record<Biome, string> = {
  pine: "Pines, aspens, ferns and wildflowers. What a park gets when it names none.", desert: "Joshua trees, saguaros, sage and rock where the meadow would be.",
  hardwood: "Oaks and broad-leaved woods, for the east.", swamp: "Palms and wet green ground, for the islands and the south.", alpine: "Dead snags, rock and thin growth, for the high and cold parks.",
};
const PLANTS: Record<Biome, string[]> = { pine: ["pine trees", "forest"], desert: ["cactuses", "cactus", "cacti"], hardwood: ["oak trees", "leafy"], swamp: ["palm trees", "tropical", "jungle"], alpine: ["dead trees", "bare rock"] };
const biomes = () => BIOMES.map((b) => {
  const here = SPECS.filter((s) => (s.biome ?? "pine") === b);
  return written(`${cap(b)} scenery`, "mechanic", `${GROWS[b]} ${here.length} levels have it. Set the park's biome to ${b}, or preview it on any park with ?biome=${b}.`, { also: [...PLANTS[b], "what grows", "growing on a map", "plants", "trees", "biome", "instead of"], see: ["src/levels/park.ts#BIOMES", "scripts/scenery.ts"] });
});

const PEAK: Record<PeakModel, { also: string[]; is: string }> = {
  "half-dome": { also: ["granite", "dome", "sheer face"], is: "A granite massif with a sheer west face, dark streaks, a rounded shoulder and forest at its foot." },
  arch: { also: ["sandstone", "stone arch", "delicate arch"], is: "A free-standing sandstone arch on a slickrock pedestal, one fat leg and one slender." },
  hoodoos: { also: ["spires", "stone columns", "pillars"], is: "An amphitheatre of banded stone spires, stepped where a hard layer caps a soft one." },
  mesa: { also: ["flat top", "table mountain", "butte"], is: "A flat-topped rock with sheer fluted walls, a pale cap and a skirt of rubble." },
  volcano: { also: ["volcano", "snow cap", "cone", "glacier"], is: "A snow-capped cone whose glaciers run further down its valleys than its ridges." },
  stacks: { also: ["balanced rocks", "rhyolite", "ridge of rocks"], is: "A ridge crowded with rhyolite rock stacks." },
};
const peakOf = (s: ParkSpec) => (s.landmarks ?? []).flatMap((l) => (l.kind === "peak" ? [l.model] : []))[0];
const peaks = () => PEAK_MODELS.map((m) => written(`${cap(m.replace("-", " "))}: the far landmark`, "piece", `${PEAK[m].is} It stands past the edge of ${and(SPECS.filter((s) => peakOf(s) === m).map((s) => s.name))}, for looking at, not riding.`, { also: [...PEAK[m].also, "mountain in the distance", "in the background", "which park has a", "backdrop", "far mountain"], see: ["src/levels/park.ts#PEAK_MODELS"] }));

const goalWords = (g: Goal) => {
  switch (g.kind) {
    case "score": return `score ${g.target.toLocaleString("en-US")}`;
    case "combo": return `a combo of ${g.target.toLocaleString("en-US")}`;
    case "gap": return `clear the ${g.name}`;
    case "collect": return `collect ${g.count ?? "every"} pickups`;
    case "line": return `ride the ${g.name}`;
    case "climb": return `climb ${g.name}`;
  }
};
/** The states with their names in full, as people ask for them. A park in a new state shows its two letters. */
const STATE: Record<string, string> = {
  AK: "Alaska", AR: "Arkansas", AS: "American Samoa", AZ: "Arizona", CA: "California", CO: "Colorado", FL: "Florida", HI: "Hawaii", IN: "Indiana", KY: "Kentucky", ME: "Maine", MI: "Michigan", MN: "Minnesota", MO: "Missouri", MT: "Montana",
  NC: "North Carolina", ND: "North Dakota", NM: "New Mexico", NV: "Nevada", OH: "Ohio", OR: "Oregon", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VA: "Virginia", VI: "the US Virgin Islands", WA: "Washington", WV: "West Virginia", WY: "Wyoming",
};
const parks = () => SPECS.map((s) => {
  const row = rowOf(s), peak = peakOf(s), first = s.spawns[0]?.name;
  return written(`${s.name}: the park`, "place", say([
    s.blurb, row.blurb !== s.blurb && !row.places && `The real place: ${row.blurb}`,
    `${row.places ? `In ${row.name}, ${STATE[row.state] ?? row.state}` : `In ${STATE[row.state] ?? row.state}`}; ${regionOf(row.state)}.`,
    `Weather: ${airOf(s)}. Scenery: ${s.biome ?? "pine"}.${peak ? ` Far landmark: ${peak.replace("-", " ")}.` : ""}`,
    `You start at the ${first}.`, `Goals: ${and(s.goals.map(goalWords))}.`,
  ]), { also: ["national park", "level", row.state, ...(s.gaps ?? []).map((g) => g.name)], see: ["src/levels/parks.ts", `src/levels/${s.id}.ts`] });
});
const regions = () => REGIONS.map((r) => {
  const here = PARKS.filter((p) => regionOf(p.state) === r), states = [...new Set(here.map((p) => STATE[p.state] ?? p.state))];
  return written(`${r} (region)`, "place", `${here.length} national parks: ${and(here.map((p) => p.name.replace("National Park of ", "")))}.`, { also: [...states, "which parks are in", "filter", "group", "part of the country"], see: ["src/levels/parks.ts"] });
});
const shared = () => PARKS.flatMap((p) => (p.places && p.places.length > 1 ? [written(`${p.name}: several levels in one park`, "place", `${p.name} is one national park with ${p.places.length} levels: ${and(SPECS.filter((s) => p.places?.includes(s.id)).map((s) => s.name))}.`, { also: ["how many levels", "national park", p.state], see: ["src/levels/parks.ts"] })] : []));

// --- the tricks -------------------------------------------------------------------------------------------------------

/** Each flick for somebody who has never skated, and the key that does it. A new trick needs a line here. */
const FLICK: Record<Flick, { key: string; is: string; also: string[] }> = {
  kickflip: { key: "kickflip", is: "The board rolls over once along its length while you are in the air.", also: ["first flip", "flip the board", "basic flip"] },
  heelflip: { key: "heelflip", is: "The board rolls over once, the opposite way to a kickflip.", also: ["flip the other way"] },
  "shove-it": { key: "shoveit", is: "The board spins flat, half a turn, without rolling over.", also: ["spin the board flat", "half spin"] },
  "frontside shove-it": { key: "fsShoveit", is: "A flat half turn of the board, the other way round to a shove-it.", also: ["other way shove-it"] },
  "360 shove-it": { key: "shoveit360", is: "The board spins flat, one whole turn, without rolling over.", also: ["full spin of the board"] },
  "frontside 360 shove-it": { key: "fsShoveit360", is: "A flat whole turn of the board, the other way round to a 360 shove-it.", also: ["full spin other way"] },
  varial: { key: "varial", is: "A shove-it and a kickflip at once: half a turn and one roll.", also: ["varial kickflip", "spin and flip together"] },
  "varial heel": { key: "varialHeel", is: "A frontside shove-it and a heelflip at once.", also: ["varial heelflip"] },
  hardflip: { key: "hardflip", is: "A frontside shove-it and a kickflip at once.", also: ["frontside shove and kickflip"] },
  "360 hardflip": { key: "hardflip360", is: "A frontside whole turn and a kickflip at once.", also: ["big hardflip"] },
  "inward heel": { key: "inward", is: "A shove-it and a heelflip at once.", also: ["inward heelflip"] },
  "tre flip": { key: "tre", is: "A whole flat turn and a kickflip at once.", also: ["360 flip", "three sixty flip"] },
  "laser flip": { key: "laser", is: "A frontside whole turn and a heelflip at once.", also: ["360 heelflip"] },
  "nightmare flip": { key: "nightmare", is: "A whole flat turn and two kickflips at once.", also: ["hardest flip", "most points", "best flip"] },
  "double kickflip": { key: "doubleKick", is: "The board rolls over twice the kickflip way.", also: ["two flips", "flip twice"] },
  "double heelflip": { key: "doubleHeel", is: "The board rolls over twice the heelflip way.", also: ["two heelflips"] },
};
const WAY: Record<number, string> = { 0: "right", 45: "up and right", 90: "up", 135: "up and left", 180: "left", 225: "down and left", 270: "down", 315: "down and right" };
const classic = PROFILES[0]!;
const stroke = (s: Stroke) => `${s.min ? "a long drag" : "a drag"} ${s.dir === "tap" ? "" : (WAY[s.dir] ?? "")}${s.from === "any" ? "" : ` from the ${s.from}`}`;
const flicks = () => (Object.keys(FLICK) as Flick[]).map((k) => {
  const t = TRICKS[k], s = classic.strokes.find((x) => x.flick === k);
  return written(cap(k), "mechanic", say([FLICK[k].is, `${t.points} points.`, `Key ${key(FLICK[k].key)} in the air.`, s && `On a phone's classic layout, ${stroke(s)}.`]), { also: [...FLICK[k].also, "flip trick", "flick", "how do I do a", "how many points is a"], see: ["src/tricks.ts#TRICKS"] });
});

/** How each grind lies on the bar, in a beginner's words. */
const GRIND: Record<GrindKind, string> = {
  "50-50": "Both trucks on the bar, the board straight along it. The easiest to hold.", "5-0": "Straight along it on the back truck only.", nosegrind: "Straight along it on the front truck only.",
  smith: "Back truck on the bar, nearly across it, the hanging nose on the near side.", feeble: "Back truck on the bar, nearly across it, the hanging nose on the far side.",
  crooked: "Front truck on the bar, nearly across it, the hanging tail on the near side.", overcrook: "Front truck on the bar, nearly across it, the hanging tail on the far side.",
  boardslide: "The board straight across the bar, on its belly.", lipslide: "Straight across the bar like a boardslide, come at from the other side.",
  tailslide: "Across the bar with only the tail on it.", noseslide: "Across the bar with only the nose on it.",
  bluntslide: `A tailslide with the nose held high: hold ${key("manual")} as you catch the bar.`, "nose bluntslide": `A noseslide with the tail held high: hold ${key("noseManual")} as you catch the bar.`,
  willy: `Front truck on the bar with the tail dropped: hold ${key("manual")} as you catch it.`, salad: `Back truck on the bar with the nose dipped: hold ${key("noseManual")} as you catch it.`,
};
const SLIDE: Record<GrindKind, string[]> = {
  "50-50": ["easiest grind", "both trucks"], "5-0": ["back truck", "front up"], nosegrind: ["front truck", "back up"], smith: ["back truck, nose down"], feeble: ["back truck, far side"], crooked: ["front truck, near side"], overcrook: ["front truck, far side"],
  boardslide: ["middle of the board", "belly", "sideways on a rail"], lipslide: ["from the other side", "over the rail first"], tailslide: ["back tip of the board", "on the tail"], noseslide: ["front tip of the board", "on the nose"],
  bluntslide: ["back tip of the board", "front pointing up in the air", "nose up"], "nose bluntslide": ["front tip of the board", "back pointing up in the air", "tail up"], willy: ["front truck, tail hanging down"], salad: ["back truck, nose dipped"],
};
const grinds = () => (Object.keys(GRIND_POINTS) as GrindKind[]).map((k) => written(GRIND_NAME[k], "mechanic", `${GRIND[k]} ${GRIND_POINTS[k]} points. It tips ${tippiness(k)} times as fast as a 50-50${restOf(k) ? " and rests a little to one side, so you have to lean" : ""}.`, { also: [...SLIDE[k], "rail trick", "grind", "sliding on", "what was that", k], see: ["src/grinds.ts#GRIND_POINTS", "TRICKS.md"] }));

const STALL: Record<StallKind, { is: string; also: string[] }> = {
  "rock to fakie": { is: "The middle of the board rests on the coping, then you roll back down backwards.", also: ["easiest lip trick"] },
  disaster: { is: "Like a rock to fakie, but you turned in the air and came onto the coping turned.", also: ["turn onto the coping"] },
  "axle stall": { is: "The board sits along the coping with its trucks locked on.", also: ["trucks on the coping"] },
  "tail stall": { is: "The tail's tip rests on the coping.", also: ["stand on the tail"] }, "nose stall": { is: "The nose's tip rests on the coping.", also: ["stand on the nose"] },
  "blunt to fakie": { is: "The board stands on its tail on the coping with the nose held high.", also: ["nose up on the coping"] }, "nose blunt": { is: "The board stands on its nose on the coping with the tail held high.", also: ["tail up on the coping"] },
};
const stalls = () => (Object.keys(STALL) as StallKind[]).map((k) => written(STALL_NAME[k], "mechanic", `A lip trick at the top of a ramp. ${STALL[k].is} ${STALL_POINTS[k]} points, and more for each second you hold it.`, { also: [...STALL[k].also, "lip trick", "stall", "stop on the coping", "edge of a ramp"], see: ["src/grinds.ts#STALL_POINTS"] }));

const ANIMAL: Record<Species, string[]> = { moose: ["slowest chaser", "antlers"], bear: ["run from the bear", "bear is tired of skaters"], bigfoot: ["fastest chaser", "sasquatch", "hairy monster"] };
const chasers = () => SPECIES.map((s) => written(`The ${s} that chases you`, "creature", say([
  `Runs at ${Math.round(PACE[s] * 100)}% of the jets' top speed, about ${kmh(PACE[s] * JETS.boostTop)} km/h: faster than pushing, slower than the jets.`,
  s === "bear" ? "It is on the title screen as \"Run from the bear\": it is tired of skaters and wants you off the board." : `Only by address: ?chase=${s}.`,
]), { also: [...ANIMAL[s], "chase", "how fast"], see: ["src/chaser.ts#PACE"] }));

/** The kit in a line, by hand; how fast each sends you on is the code's. */
const BEAT: Record<BeatName, string> = {
  kicker: "a small ramp", bar: "a flat bar", rail: "a handrail", railLine: "a rail that drops", ledge: "a low block", manualPad: "a low flat box", bankLedge: "a bank with a ledge on top",
  downLedge: "a ledge that falls away", bench: "a park bench", boardwalk: "a plank walk", stairs: "steps",
};
const beats = () => written("What a line can be made of", "piece", `${cap(and((Object.keys(BEATS) as BeatName[]).map((b) => `\`${b}\` (${BEAT[b]}, sends you on at ${BEATS[b].exit} m/s)`)))}.`, { also: ["beats", "parts of a line", "list of steps", "level maker"], see: ["src/levels/lines.ts#BEATS"] });

const layouts = () => PROFILES.map((p) => written(`${cap(p.name)} (flick layout)`, "mechanic", `${p.about} Pick it with ?flick=${p.name.replaceAll(" ", "%20")} or the footprints button.`, { also: ["phone layout", "thumb pad", "swipe", "profile"], see: ["src/flick-profiles.ts#PROFILES"] }));

const cents = (c: number) => `$${(c / 100).toFixed(2)}`;
const finishes = () => written("Finishes for the board", "mechanic", (Object.keys(CATALOG) as (keyof typeof CATALOG)[]).map((part) => {
  const list: readonly { name: string; price?: number }[] = CATALOG[part];
  return `${cap(part)}: ${and(list.map((c) => (c.price ? `${c.name} (${cents(c.price)})` : c.name)))}.`;
}).join(" ") + " No price means free. Looks only.", { also: ["colours", "wheels", "trucks", "grip", "customise", "parts picker", "wrench", "which ones cost"], see: ["src/parts.ts#CATALOG"] });

// --- the physics judge ------------------------------------------------------------------------------------------------

/** What each measure is, in plain words. A new one in reference.json needs a line here. */
const MEASURE: Record<keyof typeof JUDGE.metrics, { t: string; also: string[]; is: string }> = {
  ollieAir: { t: "how long an ollie hangs", also: ["hang time", "height of a jump"], is: "Time in the air of a plain ollie." },
  rollAway: { t: "speed kept over a landing", also: ["lose speed landing"], is: "Speed after landing against speed before the pop." },
  flipTime: { t: "how fast a kickflip turns", also: ["flip speed"], is: "Time for one whole roll of the board." },
  coastDistance: { t: "how far a board coasts", also: ["rolling to a stop", "friction"], is: "Distance rolled on the flat with nobody pushing." },
  pushTop: { t: "how fast pushing gets you", also: ["top speed on foot"], is: "The top speed of a hard push." },
  pushAccel: { t: "how hard a push starts", also: ["acceleration"], is: "How quickly pushing gets you going from a stop." },
  pushGrade: { t: "pushing up a hill", also: ["uphill"], is: "A push up a gentle hill against the same push on the flat." },
  hillRoll: { t: "rolling down a hill", also: ["downhill speed"], is: "Speed after a long roll down a gentle hill, no pushing." },
  carveLateral: { t: "how hard a carve pulls", also: ["cornering", "turning force"], is: "Sideways pull at full steer and full push speed." },
  carveRadiusSlow: { t: "how tight a slow turn is", also: ["turning circle"], is: "The size of the tightest turn at a crawl." },
  grindKeep: { t: "speed lost on a rail", also: ["rail friction"], is: "Speed left after a slide along a bar." },
  pipeDecay: { t: "speed lost in a half pipe", also: ["without pumping"], is: "How much of its height a board keeps from wall to wall with nobody pumping." },
  pumpGain: { t: "height gained by pumping", also: ["pump a ramp"], is: "How much higher each wall gets when the legs pump." },
  vertAir: { t: "how high a vert air settles", also: ["air above a ramp"], is: "The height above the lip a held push settles at." },
  manualSetDown: { t: "tipping a manual forward", also: ["front wheels come down"], is: "A manual leaned forward must set its wheels down and roll on." },
  dropLimit: { t: "the biggest drop you ride away from", also: ["cliff", "how far can I fall"], is: "The highest fall onto flat ground that isn't a bail." },
};
const measures = () => (Object.keys(MEASURE) as (keyof typeof MEASURE)[]).map((k) => {
  const m = JUDGE.metrics[k], x = MEASURE[k];
  return written(`The judge measures ${x.t}`, "mechanic", `${x.is} \`${k}\`: target ${m.target}, give or take ${m.tol} (${m.unit.replaceAll(",", "")}). Where the target is from: ${m.kind.replaceAll(",", "")}.`, { also: [...x.also, "metric", "scorecard", "target"], see: ["scripts/judge/reference.json"] });
});

export function pages(): string {
  return [
    "# From the game's data", ...parks(), ...shared(), ...regions(), ...moods(), ...biomes(), ...peaks(), ...flicks(), ...grinds(), ...stalls(), ...chasers(), beats(), ...layouts(), finishes(), ...measures(),
    written("Birds, rabbits and squirrels", "creature", `They sit about, and run when you or the camera get close: birds at ${ALERT.bird} m, rabbits at ${ALERT.rabbit} m, squirrels at ${ALERT.squirrel} m. A few birds glide in circles overhead. You can never catch one, and they pass through ramps: they are only to look at.`, { also: ["wildlife", "animals", "critters", "can I catch", "hit an animal"], see: ["src/render/critters.ts#ALERT"] }),
  ].join("\n\n");
}
