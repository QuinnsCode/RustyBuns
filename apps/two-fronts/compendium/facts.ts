// What the compendium takes from the game itself, so none of it can go stale: `facts`, the numbers the .md files here
// name in braces, and `pages()`, the entries written from the game's data (sectors, maps, worlds, cards, orders, units,
// battlefields, events, the ride-down stories). Ask it with `bun run compendium two-fronts "..."`.
import { readFileSync } from "node:fs";
import { written } from "@rustybuns/util/compendium";
import CUTSCENES from "../content/cutscenes.json";
import STORIES from "../content/dialogStories.json";
import { BIG_BATTLE, MATCH_MODES, orbitPods, SPACE_ORDERS, type MatchMode, type SectorKind, type SpaceOrder, type VehicleKind } from "../src/battle/contract.ts";
import { HUMAN_HANDICAP } from "../src/battle/handicap.ts";
import * as sim from "../src/battle/sim.ts";
import { SPACE_LIMIT, SPACE_STATS } from "../src/battle/space.ts";
import { BIG_MUSTER, clash, HULL_PER_SHIP, ROUNDS } from "../src/battle/space-picks.ts";
import { DEFAULTS } from "../src/settings.ts";
import { MODE_INFO } from "../src/ui/vote.ts";
import { PRESET_IDS, PRESETS } from "../src/war/fleet.ts";
import { GALAXIES, SECTOR_INCOME, type GalaxyId, type Ground } from "../src/war/galaxy.ts";
import { DUST_STEP, EVENT_NAMES, EVENTS, GALE_MIN, QUIET_ENERGY, type EventKind } from "../src/war/gale.ts";
import { LANDING } from "../src/war/landing.ts";
import { OBJECTIVES, POINTS, PUBLIC_OBJECTIVES, TURNS_PER_YEAR, WARS } from "../src/war/objectives.ts";
import * as rules from "../src/war/rules.ts";

const pc = (x: number) => Math.round(x * 100);
const and = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const say = (xs: readonly (string | false | undefined)[]) => xs.filter(Boolean).join(" ");
const some = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A number a file keeps to itself, read out of its text, so the entries still can't disagree with it. */
function kept(file: string, name: string): number {
  const n = Number(new RegExp(`\\b${name} = ([\\d.]+)`).exec(readFileSync(new URL(`../src/${file}`, import.meta.url), "utf8"))?.[1]);
  if (!Number.isFinite(n)) throw new Error(`${file} has no number called ${name} (compendium/facts.ts reads it)`);
  return n;
}
const field = (name: string) => kept("battle/sim.ts", name);
const war = (name: string) => kept("war/rules.ts", name);
const pods = orbitPods(1);

export const facts = {
  cost: { ship: rules.COST.fleet, army: rules.COST.army, start: rules.START_CREDITS },
  carry: rules.CARRY, bombard: rules.BOMBARD_KILLS, blockade: war("BOMBARD_FLEETS"), cannon: war("CANNON_HITS"),
  morale: pc(rules.MORALE_SHARE), hand: rules.HAND_MAX, energy: rules.ENERGY_CAP, market: rules.MARKET_SIZE, places: rules.BONUS_PLACES,
  land: { wide: LANDING.wideOrbit, open: LANDING.openSky, sealed: LANDING.sealedBy, siege: LANDING.siegeTurns },
  points: { ...POINTS, public: PUBLIC_OBJECTIVES }, year: TURNS_PER_YEAR,
  gale: { least: GALE_MIN, sight: sim.STORM_SIGHT },
  pods: { minute: pods.perMinute, ship: pods.cap, most: orbitPods(9).cap, after: sim.POD_AFTER, every: sim.POD_EVERY },
  hero: { lives: field("HERO_LIVES"), lost: rules.LOST_TURNS, hp: sim.STATS.hero.hp, overheat: sim.OVERHEAT, heat: Math.ceil(1 / sim.HEAT_PER_SHOT) },
  battle: { minutes: sim.TIME_LIMIT / 60, across: sim.HALF * 2, tickets: rules.TICKETS_PER_ARMY, bleed: field("BLEED_EVERY"), champion: sim.CHAMP_AT, big: BIG_BATTLE },
  surge: { first: field("SURGE_FIRST"), every: field("SURGE_EVERY"), dig: field("DIG_FOR"), drop: field("DIG_DROP"), window: field("FALL_WINDOW"), out: field("FALL_OUT"), lost: field("FALL_LOST") },
  mode: { hold: field("HOLD_FOR"), hill: field("HILL_EVERY"), holdout: field("HOLDOUT_TIME") / 60 },
  squad: { near: sim.COMMAND, last: sim.ORDER_FOR }, cache: sim.CACHE_BACK, nades: { start: sim.NADE_START, most: sim.NADE_MAX, back: sim.CRATE_BACK },
  duck: pc(sim.DUCKED_HIT), slide: sim.SLIDE_REACH,
  picks: { rounds: ROUNDS, hull: HULL_PER_SHIP, muster: BIG_MUSTER },
  fly: { minutes: SPACE_LIMIT / 60, wing: kept("battle/space.ts", "FIGHTERS_PER_SHIP"), hull: SPACE_STATS.cruiser.hp },
  handicap: pc(HUMAN_HANDICAP), key: DEFAULTS.keys, fov: DEFAULTS.fov,
};

/** What people call things here, after the word the entries use. */
export const same = [
  ["marines", "space marines", "humans", "armoured guys", "army guys"], ["wooka", "furball", "furry", "fluffy", "fuzzy", "teddy bear", "critter", "hairy", "bear"],
  ["gale", "sandstorm", "storm", "weather", "wind"], ["orbit", "sky", "above the planet"], ["ship", "warship", "starship", "spaceship", "vessel", "boat", "navy"],
  ["army", "troops", "soldier", "infantry", "ground force", "men"], ["sector", "territory", "square", "area"], ["world", "planet"],
  ["credits", "money", "cash", "coin", "gold"], ["energy", "card money"], ["ai", "computer", "bot", "cpu"], ["online", "internet", "over the web"],
  ["crystal field", "crystal", "ore", "mineral"], ["warren", "burrow", "den", "nest"], ["post", "flag", "checkpoint", "bunker", "control point", "capture point"],
  ["tickets", "reinforcement count", "respawn"], ["objective", "goal"], ["cutscene", "cinematic"], ["film", "movie", "trailer"], ["champion", "boss"],
  ["retreat", "run away", "pull out", "withdraw"], ["grenade", "bomb to throw"], ["gamepad", "controller", "joypad"], ["phone", "mobile", "touchscreen"],
  ["dice", "die roll", "luck", "random"], ["turret", "gun tower"], ["vehicle", "car"], ["campaign", "long game"], ["cover", "hide behind", "duck"], ["friend", "mate", "buddy", "pal"],
  ["bombard", "shell from orbit", "bomb from space"], ["fog", "hidden numbers"], ["mossback", "giant"], ["radio", "walkie talkie"], ["save", "saved game"],
].map((group) => group.map((w) => w.toLowerCase()));

// --- the war table ----------------------------------------------------------------------------------------------------

const MAP_CALLED: Record<GalaxyId, string[]> = {
  intro: ["first map", "tutorial map", "smallest map", "beginner", "learn"], short: ["one evening", "quick campaign", "small map"],
  full: ["several evenings", "long campaign", "big map"], horde: ["biggest map", "largest map", "sixty worlds", "outnumbered"],
};
const GALAXY_IDS = Object.keys(GALAXIES) as GalaxyId[];
const forces = (id: GalaxyId, who: "marines" | "wooka") => {
  let ships = 0, armies = 0;
  for (const d of GALAXIES[id].systems) { const s = GALAXIES[id].start[d.id]!; if (s.owner === who) { ships += s.fleets; armies += s.armies * d.sectors.length; } }
  return `${ships} ships and ${armies} armies`;
};
const maps = () => GALAXY_IDS.map((id) => {
  const g = GALAXIES[id], w = WARS[id];
  return written(`${g.name}: the map`, "place", say([
    `${g.systems.length} places${g.regions.length > 1 ? ` in ${g.regions.length} regions` : ""}: ${g.blurb.replace(/^\d+ \w+[,:]? ?(and )?/, "")}.`,
    `It ends after ${w.turns} turns, or when a side has ${w.target} points.`,
    `The Thunder Marines start with ${forces(id, "marines")}, the Wooka with ${forces(id, "wooka")}.`,
    `Its objectives come from: ${OBJECTIVES[id].map((o) => o.name.replace(/^Hold /, "hold ")).join("; ")}.`,
    g.pay && `A side is paid ${pc(g.pay)}% of what its sectors earn, so the war doesn't drown in armies.`,
    g.calm && "No storm and no yearly events here.",
  ]), { also: [...MAP_CALLED[id], "how long is a war", "how many turns", "points to win", "how many planets"], see: ["src/war/galaxy.ts#GALAXIES", "src/war/objectives.ts#WARS"] });
});

/** What each kind of ground does, by hand; what it pays is the code's. A new kind needs a line: the types say so. */
const GROUND: Record<Ground, { t: string; also: string[]; does: string }> = {
  capital: { t: "Capital", also: ["ruined city", "city", "main city", "where to raise troops", "main sector"], does: "You raise armies here, and ships too on a world with no spaceport. Supply runs out from capitals, and holding every one in a region pays its bonus. One energy a turn." },
  spaceport: { t: "Spaceport", also: ["space station", "shipyard", "where to build ships", "landing pad"], does: "You build ships here. Troops can land on it. Two energy a turn." },
  shield: { t: "Shield generator", also: ["protect my troops from bombs", "generator", "dome"], does: "Halves bombardment of its holder's armies on that world and cuts the enemy's strikes to one. Shelters its armies from the storm." },
  cannon: { t: "Shore cannon", also: ["anti-ship cannon", "big gun", "shoot ships from the ground", "break a blockade"], does: `Knocks ${some(war("CANNON_HITS"), "enemy ship")} a turn out of the orbit above it, unless the storm is on it.` },
  canyon: { t: "Crystal field", also: ["dust sea", "what is the war over", "richest", "best income", "resource"], does: `Worth ${POINTS.field} points every Frost and pays more than a capital. Nothing can land on it and nothing shelters it: take the warren or spaceport next to it and push over.` },
  jungle: { t: "Glow jungle", also: ["trees", "easy to defend", "woods"], does: "Whoever holds it defends with cover: +1 on the best die." },
  warren: { t: "Warren", also: ["wooka home", "hidden landing place", "burrow", "tunnels"], does: "Troops can land on it, whoever holds it, and it shelters its armies from the storm. A battle for it is fought on the jungle's field." },
};
const sectors = () => (Object.keys(GROUND) as Ground[]).map((k) =>
  written(GROUND[k].t, "mechanic", `${GROUND[k].does} Pays ${some(SECTOR_INCOME[k], "credit")} a turn.`, { also: [...GROUND[k].also, "what does it do", "kind of sector"], see: ["src/war/galaxy.ts#SECTOR_INCOME", "src/war/rules.ts"] }));

/** One entry for each region's name, whichever maps it is on. */
function regions(): string[] {
  const names = [...new Set(GALAXY_IDS.flatMap((id) => (id === "intro" ? [] : GALAXIES[id].regions.map((r) => r.name))))];
  return names.map((name) => written(name.startsWith("The ") ? name : `${name} (region)`, "place", say(GALAXY_IDS.filter((id) => id !== "intro").map((id) => {
    const g = GALAXIES[id], r = g.regions.find((x) => x.name === name);
    if (!r) return "";
    const mine = g.systems.filter((d) => d.region === r.id), owners = new Set(mine.map((d) => g.start[d.id]!.owner));
    return `${g.name}: ${and(mine.map((d) => d.name))}; worth ${r.bonus} credits a turn to whoever holds every capital in it. ${owners.size > 1 ? "Both sides start there." : `The ${owners.has("marines") ? "Thunder Marines" : "Wooka"} start with it.`}`;
  })), { also: ["region", "bonus"], see: ["src/war/galaxy.ts"] }));
}

const GROUND_SHORT: Record<Ground, string> = { capital: "capital", spaceport: "spaceport", shield: "shield generator", cannon: "cannon", canyon: "crystal field", jungle: "jungle", warren: "warren" };
/** The worlds of the three smaller maps with more than one capital on them somewhere, or on the short map: the ones a player asks about by name. */
function worlds(): string[] {
  const small = GALAXY_IDS.filter((id) => id !== "horde"), names = new Map<string, string[]>();
  for (const id of small) for (const d of GALAXIES[id].systems) {
    const twin = small.some((o) => GALAXIES[o].systems.some((x) => x.id === d.id && x.sectors.length > 1));
    if (!twin && id === "full") continue;
    const g = GALAXIES[id], start = g.start[d.id]!, near = g.neighbours(d.id).map((n) => g.system(n).name);
    const line = d.sectors.length
      ? `${g.name}: ${d.sectors.length > 1 ? `${d.sectors.length} sectors, ${and(d.sectors.map((k) => GROUND_SHORT[k]))}` : "one capital"}, the ${start.owner === "marines" ? "Thunder Marines'" : "Wooka's"} at the start. Next to ${and(near)}.`
      : `${g.name}: open space, no ground to hold, nobody's at the start. Next to ${and(near)}. It is where you learn to fight with ships.`;
    names.set(d.name, [...(names.get(d.name) ?? []), line]);
  }
  return [...names].map(([name, lines]) => written(name, "place", lines.join(" "), { also: ["world", "planet"], see: ["src/war/galaxy.ts"] }));
}

/** What a card does, by hand, in a player's words; its price, deck and pay are the code's. */
const CARD: Record<rules.Card, { does: string; also: string[] }> = {
  trap: { does: "Set it on an orbit or sector you hold for the turn: half of whatever attacks blows up, and everyone of yours there with it. Use it where you have one army or ship.", also: ["bomb", "ambush", "booby trap", "blow up attackers"] },
  runner: { does: "Your landings on a world under their fleet get down as if the sky were open.", also: ["land past their fleet", "sneak troops down"] },
  pinpoint: { does: "One bombardment kills two armies a ship and goes through a shield at full.", also: ["beat a shield", "stronger bombing"] },
  escort: { does: `Each transport leaving an orbit of yours carries ${rules.ESCORT_CARRY} armies, not ${rules.CARRY}, this turn.`, also: ["carry more troops"] },
  flank: { does: "Your fleet gets +1 on its best die in one space battle.", also: ["win a space battle", "better dice in space"] },
  skylord: { does: "Pays if you hold the orbit over every world of one region when the war ends.", also: ["scored card"] },
  guns: { does: "Arms a sector for good: every die its holder rolls defending it is a d8, and a hero battle there gets an extra turret, until it is taken.", also: ["fortify", "better defence"] },
  troops: { does: `Raises free armies on a world: one for every two you have there, at least ${rules.MUSTER_MIN}, at most ${rules.MUSTER_MAX}.`, also: ["free troops", "free soldiers"] },
  dugin: { does: "Gives your side cover in every ground fight across one region this turn.", also: ["defend a region", "trenches"] },
  raid: { does: "Played on an enemy warren or spaceport beside a sector of yours: it loses an army, and they can't land there this turn.", also: ["stop them landing"] },
  sappers: { does: "This turn your armies can move between your sectors on one world that don't touch.", also: ["dig a tunnel", "cross the ring"] },
  baron: { does: "Pays if you hold two crystal fields when the war ends.", also: ["scored card"] },
  weather: { does: "Lifts the fog off one world, this turn and the next.", also: ["see their numbers", "spy", "scout"] },
  forecast: { does: "Shows the one sector the storm blows to next on a world, this turn and the next.", also: ["where will the storm go"] },
  steer: { does: "Pushes the storm onto a sector next to it before it takes its share.", also: ["move the storm onto the enemy"] },
  shelter: { does: "Your armies on one sector are safe from the storm this turn.", also: ["protect from the storm"] },
  still: { does: "The storm stays where it is on one world this turn.", also: ["stop the storm moving"] },
  eye: { does: "Pays if you have more armies under the storm than they do when the war ends.", also: ["scored card"] },
};
const cards = () => rules.CARDS.map((c) => {
  const deck = rules.DECK_IDS.find((d) => rules.DECKS[d].includes(c))!, pays = rules.SCORED[c];
  return written(`${rules.CARD_NAMES[c]} card`, "mechanic", say([CARD[c].does, `${cap(deck)} deck, ${rules.CARD_COST[c]} energy.`, pays && `Worth ${pays} points at the end; you never play it, you keep it.`]), { also: [...CARD[c].also, "command card"], see: ["src/war/rules.ts#CARDS"] });
});

const EVENT: Record<EventKind, string> = {
  flare: "The fleets in one region can't move.", lanes: "One hyperlane is closed.", bloom: "Crystal fields pay double and give their holder a point each.",
  dust: `The Gale blows ${DUST_STEP} sectors further on every world.`, clear: "The fog lifts: both sides see every number.", quiet: `Both sides get ${QUIET_ENERGY} energy.`,
};

// --- the battles ------------------------------------------------------------------------------------------------------

/** What each field looks like, from src/battle/worlds.ts and README.md, in a player's words. */
const FIELD: Record<SectorKind, { also: string[]; looks: string }> = {
  shield: { also: ["forest", "redwoods", "trees", "Doren", "default fight", "hold the line"], looks: "Doren's redwood forest: trunks up into the haze, sun in shafts, ferns, huts up the trees and rope bridges." },
  capital: { also: ["city", "ruins", "streets", "ash"], looks: "A bombed city: ash falling from a grey sky, a dim orange sun, broken streets and towers." },
  spaceport: { also: ["station", "deck", "indoors", "stars", "space"], looks: "A deck in deep space: stars and a planet outside, cold light on hull plates, long bulkheads with doorways." },
  cannon: { also: ["beach", "shore", "sea", "sand", "palms"], looks: "A bright beach: dunes, rock and driftwood for cover, palms, and shallows along one side." },
  canyon: { also: ["desert", "two suns", "bones", "dunes", "dust sea"], looks: "A desert under two suns: sandstone cliffs among dunes, giant bones, ruined farms and wrecked haulers." },
  jungle: { also: ["night", "glowing", "temple", "mushrooms", "two moons", "alien plants"], looks: "Night under two moons: thin glowing trees and coloured plants round a sunken shrine, spores drifting, low mist." },
};
const fields = () => (Object.keys(FIELD) as SectorKind[]).map((k) => {
  const l = sim.LAYOUTS[k], big = sim.bigMapsFor(k).map((id) => sim.BIG_MAPS[id]!)[0];
  return written(`${l.name} (battlefield)`, "place", say([
    FIELD[k].looks, `${l.posts.length} posts: ${and(l.posts.map((p) => p.name))}; the last is the defender's keep.`,
    big && `With ${BIG_BATTLE} or more armies in the fight it is ${big.name} instead: ${big.half * 2} m across, posts ${and(big.posts.map((p) => p.name))}.`,
  ]), { also: [...FIELD[k].also, "ground battle map", "level", "what does it look like"], see: ["src/battle/sim.ts#LAYOUTS", "src/battle/worlds.ts#WORLDS"] });
});

const MODE: Record<MatchMode, { also: string[]; how: string }> = {
  conquest: { also: ["normal mode", "default mode"], how: "Every post is in play at once. The side holding fewer loses tickets; at zero you lose." },
  assault: { also: ["one post at a time", "push forward"], how: `One post is live at a time, in order. Take it, hold it ${field("HOLD_FOR")} seconds while they counter-attack, and the next comes live. Take the keep before the clock runs out.` },
  hill: { also: ["one moving post", "stand in the circle"], how: `One live post in the middle of the field, moving on every ${field("HILL_EVERY")} seconds. Whoever stands on it drains the other side.` },
  holdout: { also: ["survival", "waves", "endless waves", "last stand"], how: `The defender has turrets on every post and ${field("HOLDOUT_TIME") / 60} minutes of growing waves to live through.` },
  escort: { also: ["protect the champion", "walk with the champion", "payload"], how: "The attacker's champion is on the field from the start and must reach the keep. An AI champion walks only with a friend close by. Lose them and you lose." },
};
const modes = () => MATCH_MODES.map((m) => written(`${MODE_INFO[m].name} mode`, "mechanic", MODE[m].how, { also: [...MODE[m].also, "match mode", "kind of battle", "rules of the fight"], see: ["src/battle/sim.ts#MatchMode", "src/ui/vote.ts#MODE_INFO"] }));

const ORDER: Record<SpaceOrder, { t: string; also: string[]; how: string }> = {
  broadside: { t: "Broadside", also: ["fire the guns", "shoot"], how: "The gun line fires." },
  screen: { t: "Fighter screen", also: ["fighters", "protect my fleet"], how: "Fighters go out front. Your cannons and shields on the world below add to it." },
  board: { t: "Boarding", also: ["capture a ship", "steal ships", "prize"], how: `Troops from the world below cross over and take ships as prizes. You need an army down there; ${BIG_MUSTER} or more board harder.` },
  bombard: { t: "Bombard order", also: ["bomb the ground during a space battle"], how: "The guns turn on the world: armies below die, but every hit on you lands and you give none back." },
  withdraw: { t: "Pull back", also: ["defend", "rest", "back off in space"], how: "You take half the fire, give none, and hit harder next round." },
};
const orders = () => SPACE_ORDERS.map((o) => {
  const beats = SPACE_ORDERS.filter((x) => clash(o, x) === "win"), loses = SPACE_ORDERS.filter((x) => clash(o, x) === "lose"), names = (xs: SpaceOrder[]) => and(xs.map((x) => ORDER[x].t.toLowerCase()));
  return written(ORDER[o].t, "mechanic", say([ORDER[o].how, beats.length > 0 && `Beats ${names(beats)}.`, loses.length > 0 && `Loses to ${names(loses)}.`, "You can't pick it twice running."]), { also: [...ORDER[o].also, "space battle order", "what beats what"], see: ["src/battle/space-picks.ts"] });
});

type Stat = (typeof sim.STATS)["hero"];
const stat = (s: Stat) => `Health ${s.hp}, speed ${s.speed} m a second, reach ${s.range} m${s.dmg ? `, ${s.dmg} damage a hit` : ""}.`;
const KIN: Record<sim.WookaRole, { t: string; also: string[]; is: string }> = {
  fodder: { t: "Fodder", also: ["basic wooka", "small ones", "common enemy", "clubs"], is: "The front line: small, fast, only dangerous up close, and at least they are devout." },
  chub: { t: "Chub", also: ["big ones", "brute", "fat wooka", "throws others"], is: "A big tribal brute with a big club that leads the charge. In a war council it throws a little one for joy; at home it carefully does not." },
  sticky: { t: "Sticky", also: ["spear thrower", "ranged wooka"], is: "Throws a spear, then falls back. A spear that lands by a trunk pins you to it." },
  boomie: { t: "Boomie", also: ["exploding", "suicide bomber", "keg", "blows itself up"], is: "Runs at the thickest knot of the enemy with a lit keg on its back and goes off. It hurts its own a little too, and Boomies set each other off." },
  shanti: { t: "Shanti", also: ["witch doctor", "healer", "wizard", "heals the others", "patches up the others", "mends", "medic", "elder"], is: `Stays behind the line, mends each Wooka near it by ${field("HEAL")} health a second and throws hexes. At home the Shanti is the elder with the stories.` },
  mossback: { t: "Mossback", also: ["huge", "monster", "biggest wooka", "giant enemy", "how do I kill the big one"], is: `A Wooka that kept growing: mangy, mossy, long in the arm. It comes rarely, out of a late surge. Light fire does ${pc(sim.MOSS_LIGHT)}% of its harm and it mends ${sim.MOSS_HEAL} health a second, unless something heavy (a rocket, a strike, a shell, a Boomie) hit it in the last ${sim.MOSS_WOUND} seconds.` },
};
const kin = () => sim.ROLES.map((r) => written(KIN[r].t, "creature", say([KIN[r].is, sim.ROLE_MIX[r] > 0 && `${pc(sim.ROLE_MIX[r])}% of a wave.`, stat(sim.ROLE_STATS[r])]), { also: [...KIN[r].also, "enemy", "kind of wooka"], see: ["src/battle/sim.ts#ROLE_STATS", "docs/LORE.md"] }));

const CLASS: Record<sim.Trooper, { also: string[]; is: string }> = {
  assault: { also: ["basic marine", "rifle"], is: "The plain rifle trooper." }, heavy: { also: ["rocket", "anti-tank", "beat a tank"], is: `Rockets, ${field("ARMOUR_BANE")} times as hard on armour.` },
  sniper: { also: ["long range", "sharpshooter"], is: "Slow to fire and hits from far off." }, engineer: { also: ["repair", "mechanic", "fix vehicles"], is: `Mends vehicles and turrets, ${field("REPAIR")} health a second.` },
};
const classes = () => sim.TROOPERS.map((k) => written(`${cap(k)} trooper`, "mechanic", say([CLASS[k].is, `${pc(sim.CLASS_MIX[k])}% of a wave of Thunder Marines.`, stat(sim.STATS[k])]), { also: [...CLASS[k].also, "thunder marine", "class"], see: ["src/battle/sim.ts#CLASS_MIX"] }));

const RIDE: Record<VehicleKind, { also: string[]; is: string }> = {
  tank: { also: ["armour"], is: "Comes with any army." }, speeder: { also: ["fast bike", "quickest"], is: "Fast and thin. Comes with any army." },
  gunship: { also: ["fly", "aircraft", "helicopter"], is: "Flies over everything but can't take a post. Only when your side holds the orbit, and never in the storm." },
  walker: { also: ["legs", "mech", "biggest vehicle"], is: "Slow and heavy. Only when your side holds the world's capital." },
};
const rides = () => (Object.keys(RIDE) as VehicleKind[]).map((k) => written(cap(k), "mechanic", `${RIDE[k].is} ${stat(sim.STATS[k])}`, { also: [...RIDE[k].also, "vehicle"], see: ["src/war/rules.ts#vehiclePool", "src/battle/sim.ts#STATS"] }));

const HEAVY_IS: Record<sim.Heavy, { also: string[]; is: string }> = {
  lance: { also: ["laser", "shoots through"], is: "goes through everyone on its line" }, mortar: { also: ["lob", "shell"], is: "lobs a shell where you aim" }, repeater: { also: ["machine gun", "minigun"], is: "hoses heavy rounds" },
};
const heavies = () => sim.HEAVIES.map((h) => {
  const w = sim.HEAVY[h];
  return written(cap(w.name.marines), "mechanic", `A heavy weapon you find on the field: it ${HEAVY_IS[h].is}. The Wooka's is a ${w.name.wooka}. ${w.dmg} damage, reach ${w.range} m, ${w.ammo} shots.`, { also: [...HEAVY_IS[h].also, w.name.wooka, "pick up weapon"], see: ["src/battle/sim.ts#HEAVY"] });
});

/** The stories told on the ride down, one entry each: the game's own words, never re-told. */
const stories = () => Object.entries(STORIES.stories).map(([id, s]) => written(`${s.who}'s story: ${id.replaceAll("-", " ")}`, "story", `${s.lines.join(" ")} The bench: ${s.back} ${s.tag}`, { also: [`${s.kind} story`, "ride down", "dropship seat"], see: ["content/dialogStories.json"] }));

const FILM = CUTSCENES.opening;
const film = () => written("What is said in the opening film", "story", [
  `${FILM.who1}: ${FILM.line1}`, `${FILM.who2}: ${FILM.line2}`, `${FILM.who3}: ${FILM.line3}`, `${FILM.title4}. ${FILM.who4}: ${FILM.line4}`, `${FILM.who5}: ${FILM.line5}`, `${FILM.who6}: ${FILM.line6}`, `${FILM.who7}: ${FILM.line7}`, `${FILM.who8}: ${FILM.line8}`,
].join(" "), { also: ["script", "words", "lines", "eight scenes"], see: ["content/cutscenes.json#opening"] });

export function pages(): string {
  return [
    "# From the game's data", ...maps(), ...sectors(), ...regions(), ...worlds(), ...cards(), ...fields(), ...modes(), ...orders(), ...kin(), ...classes(), ...rides(), ...heavies(), ...stories(), film(),
    written("The Horde's worlds", "place", `Sixty, from Brill in the west to Doren in the east. The ones with more than a capital: ${and(GALAXIES.horde.systems.filter((d) => d.sectors.length > 1).map((d) => d.name))}. ${and(GALAXIES.horde.systems.filter((d) => d.sectors.length > 3).map((d) => d.name))} are whole planet boards.`, { also: ["names of worlds", "largest map", "planets"], see: ["src/war/galaxy.ts#HORDE_NAMES"] }),
    written("The year's events", "mechanic", `One a year from year 2, on its first turn, announced the turn before. ${EVENTS.map((e) => `${EVENT_NAMES[e]}: ${EVENT[e]}`).join(" ")} The intro map has none.`, { also: ["random event", "solar flare", "ore bloom", "why can't my fleet move", "clear skies"], see: ["src/war/gale.ts#EVENTS"] }),
    ...PRESET_IDS.map((id) => written(`${PRESETS[id].name} fleet`, "mechanic", PRESETS[id].blurb, { also: ["starting fleet", "opening", "preset", "which fleet to pick"], see: ["src/war/fleet.ts#PRESETS"] })),
    written("What the Thunder Marines' champion carries", "mechanic", `Gumpert swaps kit with the vehicle key (${DEFAULTS.keys.use.toUpperCase()}). ${sim.KITS.map((k) => `${cap(k === "baton" ? "stun baton" : k)}: ${stat(sim.CHAMP_STATS[k]).toLowerCase()}`).join(" ")}`, { also: ["Gumpert", "rocket launcher", "jetpack", "stun baton", "fly over"], see: ["src/battle/sim.ts#KITS"] }),
  ].join("\n\n");
}
