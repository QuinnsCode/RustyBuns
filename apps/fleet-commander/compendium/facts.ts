// What the compendium takes from the game itself, so none of it can go stale: `facts`, the numbers the .md files here
// name in braces, and `pages()`, the entries written from the game's data (ships, craft, plays, levels, systems, scenes
// and people). Ask it with `bun run compendium fleet-commander "..."`.
import { readdirSync, readFileSync } from "node:fs";
import { fit, rows, written } from "@rustybuns/util/compendium";
import { shotList } from "@rustybuns/util/lab/shotlist";
import design from "../DESIGN.md" with { type: "text" };
import readme from "../README.md" with { type: "text" };
import { CHAIN, CONVOY_CUT, MISSION_AFTER, PRIZE_HULL, WAIT_MAX } from "../src/chase/campaign.ts";
import { COVER, TIMES } from "../src/chase/core.ts";
import { PATCH_EVERY, REINFORCE, SPOOL, STRANGE } from "../src/chase/phases.ts";
import { CAREER, CRAFT_NAME, RIVAL_CAPTAIN, SHIP_NAME, SIDE_NAME, type Role, type ShipKind, type Side } from "../src/names.ts";
import { STRIKE, TEMPER_LAUNCH } from "../src/sim/ai.ts";
import { ALKATRA } from "../src/sim/alkatra.ts";
import { ANOMALIES, ANOMALY, FLARE, SALVAGE } from "../src/sim/anomalies.ts";
import { EARNS, openedBy, STARTER } from "../src/sim/earned.ts";
import { BELT } from "../src/sim/ground.ts";
import { LEVELS } from "../src/sim/levels.ts";
import { CARD_LAG, HAND_KEYS, HAND_SIZE } from "../src/sim/playbook.ts";
import { playById, PLAYS } from "../src/sim/plays.ts";
import { SAPPER } from "../src/sim/sappers.ts";
import { JUMP } from "../src/sim/scenarios.ts";
import { HOLD, MINE, PING, SENSORS_COST, theater } from "../src/sim/theater.ts";
import { BIG, BOARD, COMMS_LAG, CRAFT, EXPOSE, FOCUS, HULL, LAYER, PRESS, PUSH, QUEUE_MAX, REACH, START_SUPPLY, TAKEDOWN, TENDER, TORP, WARDEN, WING_SIZE, YARD } from "../src/sim/world.ts";
import wardrobe from "../src/story/wardrobe.json";
import { SHEETS } from "../src/view/sheets.ts";

const pc = (x: number) => Math.round(x * 100);
const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
/** On every entry about how a battle or the campaign plays: the owner said on 2026-12-30 that they are starting it over. */
const TODAY = "(How it plays today. The owner is rethinking the battle.)";

export const facts = {
  today: TODAY,
  levels: LEVELS.length,
  radio: COMMS_LAG, card: CARD_LAG, hand: HAND_SIZE, handKeys: HAND_KEYS.join(" "),
  jump: { battle: JUMP.battle, armada: JUMP.armada, alkatra: ALKATRA.jump },
  push: { probe: PUSH.probe.len, probeLoss: pc(PUSH.probe.loss), steady: PUSH.steady.len, steadyLoss: pc(PUSH.steady.loss) },
  focus: { foresight: FOCUS.foresight, trance: FOCUS.trance, voice: FOCUS.voice, foresightS: FOCUS.foresightS, tranceS: FOCUS.tranceS, voiceS: FOCUS.voiceS },
  yard: {
    dart: YARD.interceptor.cost, maul: YARD.bomber.cost, warden: YARD.escort.cost, scob: YARD.scout.cost, queue: QUEUE_MAX, start: START_SUPPLY,
    dartS: YARD.interceptor.time, maulS: YARD.bomber.time, wardenS: YARD.escort.time, scobS: YARD.scout.time,
  },
  tender: { lead: TENDER.lead, load: TENDER.load },
  layer: { shift: LAYER.shift, belly: pc(LAYER.belly), sees: pc(LAYER.sees - 1) },
  expose: { dmg: EXPOSE.dmg, back: EXPOSE.back },
  launch: { zealot: TEMPER_LAUNCH.zealot, pragmatist: TEMPER_LAUNCH.pragmatist, cagey: TEMPER_LAUNCH.cagey, book: STRIKE },
  takedown: { drive: pc(TAKEDOWN.drive), engine: pc(TAKEDOWN.engine), warn: TAKEDOWN.warn },
  board: { shuttles: BOARD.shuttles, clock: BOARD.clock, hull: pc(PRIZE_HULL) },
  torp: { dmg: TORP.dmg, bypass: pc(TORP.bypass) },
  warden: { tear: pc(WARDEN.tear), stun: WARDEN.stun },
  reach: { step: pc(REACH.step), top: REACH.top },
  belt: { share: pc(BELT.share), gap: BELT.gap },
  press: PRESS.len,
  sapper: { after: SAPPER.after, fuse: SAPPER.fuse, share: pc(SAPPER.share) },
  alkatra: { counter: ALKATRA.counter, read: ALKATRA.read },
  theater: { pay: HOLD.pay, take: HOLD.take, win: HOLD.win, sensors: SENSORS_COST, mine: MINE.dmg, pingEvery: PING.every, pingLasts: PING.lasts, pingLoud: PING.loud },
  chase: { patch: PATCH_EVERY, first: REINFORCE.first, every: REINFORCE.every, spool: SPOOL.time, warned: SPOOL.warned, wait: WAIT_MAX, missionAfter: MISSION_AFTER, convoy: CONVOY_CUT, systems: CHAIN.length, ask: TIMES.ask, pass: TIMES.pass, held: COVER.held },
  big: { spread: BIG.spread, craft: BIG.craft },
  salvage: { takes: SALVAGE.takes, supply: SALVAGE.supply },
};

/** What players call things here, after the word the entries use. */
export const same = [
  ["Duskwing", "navy", "our side", "good guys", "empire"], ["Liberation", "rebel", "resistance", "Lumidian", "bad guys"],
  ["ship", "vessel", "spaceship"], ["craft", "fighter plane", "small ship"], ["wing", "squadron", "squad"], ["torpedo", "torp"],
  ["supply", "money", "resource", "currency", "minerals"], ["build", "produce", "buy", "make new"], ["jump", "hyperspace", "warp", "get away", "escape"],
  ["shield", "deflector"], ["film", "cutscene", "movie", "cinematic", "trailer"], ["battle", "fight", "fighting", "match", "combat"], ["enemy", "enemies", "opponent", "foe"],
  ["campaign", "chase"], ["system", "star system"], ["level", "lesson", "tutorial"], ["key", "button", "hotkey", "shortcut"], ["Commander", "admiral", "main character"],
].map((group) => group.map((w) => w.toLowerCase()));

// --- entries ----------------------------------------------------------------------------------------------------------

const today = (text: string) => `${text} ${TODAY}`;
/** What a doc's table says about a thing, by its first cells: `cell` counts from there. */
const table = (doc: string, find: (row: string[]) => boolean, cell: number) => rows(doc).find(find)?.[cell] ?? "";

/** What each ship is for, and what people call it. */
const SHIP: Record<ShipKind, [does: string, ...also: string[]]> = {
  dreadnought: ["The Director's ship at the Core, and yours in the Armada, where three destroyers fly under it. The biggest hull in the game.", "Sovereign", "biggest ship", "command carrier"],
  destroyer: ["Your own ship: the Relentless. It carries six wings, two boarding shuttles and the long guns.", "Lance", "Relentless", "your ship", "flagship", "player ship"],
  frigate: ["Sits on the enemy's lane and pulls what comes through out of hyperspace early, hurt and dazed. It never carries wings.", "Anchor", "interdictor", "stop reinforcements"],
  sensor: ["Sees furthest, into rifts and the glare and heat of the star, and can ping. Almost no guns.", "Argus", "see into the sun", "radar ship", "eyes", "scout ship"],
  corvette: ["The Liberation's small, quick ship. It screens the bigger ones and carries a wing at most.", "smallest ship", "small rebel ship"],
  cruiser: ["The Liberation's gun ship: a welded girder spine behind a ram bow.", "Bastion", "gun ship", "rebel warship"],
  carrier: ["The Liberation's carrier. It launches their wings and is the one that spools a jump: stop it and you win the hunt.", "Hive", "quarry", "rebel carrier", "mothership"],
  station: ["A Liberation fort in orbit over their base. It can't move. While it stands, its shield lets only a quarter of a rake through.", "bastion", "space station", "fort", "base defence", "command center"],
  bulwark: ["The Liberation's answer to your guns: a round hull with the deepest shields they have and a thick point-defence screen. Split its shields with a pincer.", "Tidewall", "tank", "shield ship"],
  minelayer: ["Lays mines round what the Liberation holds, and keeps laying them.", "Sower", "mines"],
  tender: ["A supply ship either side calls in through the lane. It has no guns, a thick point-defence screen and a soft hull.", "Provender", "supply ship", "resupply"],
};
function ships(): string[] {
  return (Object.keys(SHIP) as ShipKind[]).map((k) => {
    const h = HULL[k], [does, ...also] = SHIP[k], s = SHEETS[k], both = k === "tender";
    return written(SHIP_NAME[k], "mechanic", today(`${does} Hull ${h.hull}, shields ${h.shield}, ${h.guns ? `guns ${h.guns} damage a second out to ${h.range}` : "no guns"}, point defence ${h.pd}, speed ${h.speed}. Drawn ${s.length} metres long. Flown by ${both ? "both sides" : SIDE_NAME[s.side]}.`),
      { also: [...also, ...(both ? [] : [`${s.side === "navy" ? "Duskwing" : "Liberation"} ship`])], see: ["src/sim/world.ts#HULL", "src/view/sheets.ts"] });
  });
}

const JOB: Record<Role, [does: string, ...also: string[]]> = {
  interceptor: ["Hunts bombers: it does its best damage to them, and loses to escorts.", "interceptor", "fighter", "bomber killer"],
  bomber: ["Kills big ships: each craft carries torpedoes. Weak against every fighter, so send it with company.", "bomber", "torpedo craft", "ship killer"],
  escort: ["Beats fighters and guards bombers. Slower than an interceptor and tougher.", "escort", "heavy fighter", "bodyguard"],
  scout: ["Fast and unarmed. It sees into rifts and nebulas, reads anomalies and finds the way through mines. Run from fighters.", "scout", "recon", "eyes"],
};
function craft(): string[] {
  return (["navy", "rim"] as const).flatMap((side: Side) => (Object.keys(JOB) as Role[]).map((r) => {
    const c = CRAFT[r], [does, ...also] = JOB[r], other = side === "navy" ? "rim" : "navy", y = YARD[r];
    const beats = (Object.keys(c.vs) as Role[]).filter((v) => c.vs[v] > 1).map((v) => CRAFT_NAME[other][v]);
    return written(CRAFT_NAME[side][r], "mechanic", today(`${side === "navy" ? "The Duskwing" : "The Liberation"}'s ${r}${side === "navy" && r === "scout" ? ", short for scout observation" : ""}. ${does} ${beats.length ? `Good against the ${and(beats)}. ` : ""}Speed ${c.speed}, ${c.hp} hit points, ${c.dps} damage a second${c.torps ? `, ${c.torps} torpedoes each` : ""}. A new wing is ${WING_SIZE[r]} craft, ${y.cost} supply and ${y.time} seconds. The ${CRAFT_NAME[other][r]} is the other side's.`),
      { also: [...also, `${side === "navy" ? "Duskwing" : "Liberation"} ${r}`, "wingcraft"], see: ["src/sim/world.ts#CRAFT", "src/names.ts#CRAFT_NAME"] });
  }));
}

/** What else people call each play. */
const PLAY: Record<(typeof PLAYS)[number]["id"], string[]> = {
  "torpedo-run": ["bombing run", "straight attack"], pincer: ["attack from both sides", "split shields", "flank"], "hammer-anvil": ["hit from behind", "stern attack", "kill the drive"],
  screen: ["protect the flagship", "defend me"], hunt: ["kill their fighters", "chase bombers"], feint: ["trick", "decoy", "fake attack"],
  zone: ["zone defense", "cover an area", "guard space"], man: ["man defense", "man to man", "follow one", "shadow"], recall: ["come home", "retreat", "rearm", "reload"],
};
function plays(): string[] {
  return PLAYS.map((p) => {
    const by = openedBy({ k: "play", id: p.id }), level = LEVELS.find((l) => l.id === by);
    return written(p.name, "mechanic", today(`Key ${p.key}. ${p.blurb} ${p.steps} ${STARTER.includes(p.id) ? "You have it from the start." : level ? `Win the level ${level.name} to open it.` : ""}`), { also: ["play", ...PLAY[p.id]], see: ["src/sim/plays.ts#PLAYS"] });
  });
}

function levels(): string[] {
  return LEVELS.map((l, i) => {
    const what = table(design, (r) => r[1] === l.name, 4), opens = (EARNS[l.id] ?? []).map((e) => (e.k === "play" ? playById(e.id).name : e.k === "shape" ? `the ${e.id} shape` : `the ${e.id} press trigger`));
    return written(`Level ${i + 1}: ${l.name}`, "mechanic", today(`${"★".repeat(l.stars)} ${l.teaches} ${what} ${opens.length ? `Winning it opens ${and(opens)}.` : ""}`), { also: ["level", "lesson", ...(i === 0 ? ["first level"] : i === LEVELS.length - 1 ? ["hardest level", "last level"] : [])], see: ["src/sim/levels.ts#LEVELS", "DESIGN.md"] });
  });
}

const HAZARD: Record<(typeof ANOMALIES)[number], string[]> = {
  nebula: ["gas cloud", "hide"], storm: ["lightning", "strips shields"], wreck: ["debris", "junk", "cover"], thermal: ["heat layer", "hide from sensors"], hole: ["gravity", "no escape"], flare: ["solar flare", "sun", "blind"],
};
function anomalies(): string[] {
  return ANOMALIES.map((k) => {
    const a = ANOMALY[k], row = rows(design).find((r) => r[0] === a.name) ?? [], clean = (s = "") => s.replace(/\s*\([A-Z]+\)/g, "");
    return written(a.name, "mechanic", today(`${a.does} For you: ${clean(row[1])}. Against you: ${clean(row[2])}. ${k === "flare" ? `One every ${FLARE.every} seconds. ` : ""}It works the same for both sides.`), { also: ["anomaly", "hazard", "space weather", ...HAZARD[k]], see: ["src/sim/anomalies.ts", "DESIGN.md"] });
  });
}

/** The story's names for the campaign's systems: the owner's, of 2026-12-02. The campaign screen still shows `CHAIN`. */
const STORY = ["Alkatra", "Byrne", "Corvanth", "Datrino", "Evercore"];
const NTH = ["first", "second", "third", "fourth", "fifth and last"];
function systems(): string[] {
  if (CHAIN.length !== STORY.length) throw new Error(`the chase has ${CHAIN.length} systems and STORY in facts.ts names ${STORY.length}`);
  const board = theater(1), f = board.field!;
  return [
    ...CHAIN.map((name, i) => written(`${STORY[i]}, the ${NTH[i]} system`, "place", `Stop ${i + 1} of ${CHAIN.length} on the chase. ${name === STORY[i] ? "" : `The story calls it ${STORY[i]}; the campaign screen still says ${name}. `}${RIVAL_CAPTAIN[i]} holds it for the Liberation. Its hazard is ${ANOMALY[STRANGE[i]!].name.toLowerCase().replace(/^(?=[aeiou])/, "an ").replace(/^(?!an )/, "a ")}.${i === CHAIN.length - 1 ? " The Speaker's flagship is here, and the Director arrives in the Sovereign." : ""}`,
      { also: [name, `system ${i + 1}`, ...(i === CHAIN.length - 1 ? ["last system", "final battle", "end of the campaign"] : [])], see: ["src/chase/campaign.ts#CHAIN", "src/names.ts#SYSTEM_FILM"] })),
    written("The five systems in order", "place", `${STORY.join(", then ")}. A catch cuts one out of the chase. The campaign screen still shows the old names: ${CHAIN.join(", ")}.`, { also: ["star systems", "route", "order I visit", "map of the chase"], see: ["src/chase/campaign.ts#CHAIN"] }),
    written("The Pyre system, the Theater's map", "place", today(`One star system, ${f.wide * 2} by ${f.deep * 2}, dark until your sensors have been there. ${and(f.wells.map((w) => `${w.name} (${w.kind})`))}. The strongpoints: ${and(f.points.map((p) => `${p.name}${p.owner === "rim" ? " (theirs at the start)" : ""}`))}. The Liberation's base is on ${board.planet.name}, at the east edge.`), { also: ["Theater map", "Hollow", "strongpoint names", "planets"], see: ["src/sim/theater.ts#theater"] }),
  ];
}

/** Every scene by the name people use, and what else they call it. A new scene in scenes/ needs a line here. */
const SCENE: Record<string, [title: string, ...also: string[]]> = {
  "aftermath-costly": ["After a costly win", "won but lost a ship"], "aftermath-lost": ["After a lost battle", "defeat scene"], "aftermath-won": ["After a clean win", "victory scene"],
  alkatra: ["The Alkatra film", "first film", "searchlight", "opening hunt"], blackwing: ["Blackwing", "black wing pinned on you", "promotion"], "bridge-establish": ["The bridge, first look", "opening shot"],
  "byrne-book": ["Brann's book loses a ship", "Calder"], byrne: ["The Byrne film", "ice ring", "sniper", "Anselm"], "core-arrival": ["The Director orders the pass", "close pass"],
  "cornered-cat": ["The cornered cat scene", "carrier empties her hangar"], "corvanth-question": ["Captain Marrow's first question", "what are you seeing"], corvanth: ["The Corvanth film", "forty bats", "sea world"],
  "datrino-broadcast": ["The Vox speaks to every ship", "speech", "broadcast"], "datrino-right-call": ["Marrow calls it first", "right call"], datrino: ["The Datrino film", "count us", "lamps out", "lights"],
  "dead-water": ["The Dead Water film", "graveyard", "black hole", "scouts", "five go in"], "debrief-lost": ["Debrief after a loss"], "debrief-won": ["Debrief after a win"],
  "director-audience": ["An audience with the Director", "you let a fleet leave"], "drill-lesson": ["Your first lesson", "Chief Dane", "you fly the plan"], "drive-kill": ["Killing the drive", "bombers on her stern"],
  "film-study": ["Film study", "ghost lines", "replaying battles"], hail: ["The hail", "enemy captain calls"], "jump-out": ["They jump away"],
  "last-breath-1": ["The Last Breath, chapter one: the Morrow", "waving", "Tam", "eleven years ago"], "last-breath-2": ["The Last Breath, chapter two: the cat in the corner", "grandmother", "barn cats"],
  "last-breath-3": ["The Last Breath, chapter three: a white flag", "shuttle", "false surrender", "Patient Hand"], "last-breath-4": ["The Last Breath, chapter four: everything", "Resolute", "Adeyemi", "Harrow"],
  "last-breath-5": ["The Last Breath, chapter five: the old ending", "one lamp", "one pod", "children aboard"], "last-order": ["The last order", "write down what it cost"], "last-stand": ["Last ship standing"],
  "launch-duskwing": ["How the Duskwing launches", "tubes", "bats", "fall out"], "launch-liberation": ["How the Liberation launches", "open racks", "scramble"], "launch-reveal": ["Both sides launch"],
  leapfrog: ["You outrank your old instructor", "salute"], "lines-meet": ["The lines meet"], "orders-hurt": ["Orders: our hull at half"], "orders-line": ["Orders: their line forms"], "orders-open": ["Orders: battle stations"],
  "orders-shields": ["Orders: their shields fall"], "orders-wing-lost": ["Orders: our first wing lost"], "our-end": ["How we lose", "bad ending", "bridge blows up", "leave it open"], "sovereign-arrives": ["The Sovereign arrives"],
  "the-armada": ["How we win", "good ending", "four hundred and six", "Operation Sunset"], "the-long-run": ["The long run", "final chase", "asteroid", "shield or drives"], "the-pass": ["The Sovereign is lost", "Director dies"],
  "their-last": ["Their last ship"], "their-wave": ["Their wave arrives", "reinforcements"],
};
const SCENES = new URL("../scenes/", import.meta.url);
const shots = readdirSync(SCENES).filter((f) => f.endsWith(".json")).sort().map((f) => {
  const s = shotList(JSON.parse(readFileSync(new URL(f, SCENES), "utf8")));
  if (!s) throw new Error(`scenes/${f} isn't a shot list`);
  return { id: s.id, about: s.about ?? "", who: [...new Set((s.events ?? []).flatMap((e) => ("line" in e && e.line?.who ? [e.line.who] : [])))] };
});
/** What the game's own list of scenes says about when each plays. */
const when = (id: string) => rows(readme).find((r) => r.length === 2 && (r[0] === id || r[0]!.split(/,\s*|\s*then\s*/).some((x) => x === id || (x.startsWith("-") && id === `last-breath${x}`))))?.[1] ?? "";
function scenes(): string[] {
  return shots.map(({ id, about, who }) => {
    const [title, ...also] = SCENE[id] ?? [];
    if (!title) throw new Error(`scenes/${id}.json has no name in SCENE (compendium/facts.ts)`);
    const at = when(id);
    return written(title, "story", `${about}${at ? ` It plays: ${at}.` : ""}${who.length ? ` You hear ${and(who)}.` : ""}`, { also: ["film", "scene", id.replaceAll("-", " "), ...also], see: [`scenes/${id}.json`] });
  });
}

/** What else people call someone in the wardrobe. The three pages of Sen Arvale are one person: story.md has them. */
const NAMED: Record<string, string[]> = {
  "cast.director": ["Director", "leader of the Duskwing", "boss"], "cast.admiral": ["Brann", "by the book", "old commander"], "cast.flagcaptain": ["Marrow", "Ilse", "second in command"], "cast.instructor": ["Dane", "drill instructor", "teacher"],
  "cast.speaker": ["Vox of Lumaria", "leader of the Liberation", "rebel leader", "villain"], "cast.zealot": ["zealot"], "cast.pragmatist": ["pragmatist", "trader"], "cast.cagey": ["cagey", "monocle"],
};
function people(): string[] {
  const heard = (name: string) => shots.filter((s) => s.who.some((w) => w.includes(name))).map((s) => SCENE[s.id]![0]);
  const ranks = wardrobe.uniforms.map((u) => `${u.rank}: ${u.text.replace(/^[^:]+: /, "")}.`);
  const kit = (side: string) => ranks.filter((_, i) => wardrobe.uniforms[i]!.side === side);
  return [
    ...wardrobe.people.filter((p) => !["cast.recruit", "cast.engineer", "cast.strategist"].includes(p.id)).map((p) => {
      const title = p.name.split(",")[0]!.replace(/^Captain · (.+)$/, "The $1 captain").replace("The Speaker", "The Speaker, the Vox of Lumaria"), last = /Brann|Marrow|Dane|Director|Vox/.exec(title)?.[0], in_ = last ? heard(last) : [];
      return written(title, "person", `${p.side === "navy" ? "Of the Duskwing Fleet" : "Of the Lumidian Liberation"}: ${p.look}.${in_.length ? ` Heard in: ${in_.slice(0, 8).join("; ")}.` : ""}`, { also: [...(NAMED[p.id] ?? []), "looks like"], see: ["src/story/wardrobe.json"] });
    }),
    ...(["navy", "rim"] as const).flatMap((side) => fit(kit(side), 95).map((some, i) => written(`${side === "navy" ? "Duskwing" : "Liberation"} uniforms${i ? ` (part ${i + 1})` : ""}`, "lore", some.join(" "), { also: ["clothes", "rank", "outfit", "what they wear"], see: ["src/story/wardrobe.json"] }))),
    written("Your ranks in the chase", "story", `${CAREER.map((c) => `${c.rank} from ${STORY[c.from]}`).join(", ")}. Each has its own uniform, and a scene when you reach it. The owner's longer ladder of 2026-12-02 (Recruit, Strategist, Officer, Leader, Commander) isn't in the game yet.`, { also: ["career", "promotion", "rank up", "progress"], see: ["src/names.ts#CAREER"] }),
  ];
}

export const pages = () => [...ships(), ...craft(), ...plays(), ...levels(), ...anomalies(), ...systems(), ...scenes(), ...people()].join("\n");
