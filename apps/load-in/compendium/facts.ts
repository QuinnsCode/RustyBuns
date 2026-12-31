// What the compendium takes from the game itself, so none of it can go stale: `facts`, the numbers the .md files here
// name in braces, and `pages()`, the entries written from the game's data (gear, cables, speaker families, venues, the
// dial, the shop, ink). Ask it with `bun run compendium load-in "..."`.
import { GEAR, SYSTEMS, type Gear } from "@rustybuns/gear";
import { written } from "@rustybuns/util/compendium";
import { DIAL_NAMES, DIALS, RULES } from "../src/assists.ts";
import { DEAD_AIR_S } from "../src/audio/set-mood.ts";
import { PITCH_RANGE, TRACKS } from "../src/audio/decks.ts";
import { NEAR_M, STRETCH_M } from "../src/cables/alongside.ts";
import { UNTANGLE_S } from "../src/cables/cables.ts";
import { CABLE, FEEDER_M, type CableKind } from "../src/cables/roll.ts";
import { MOOD_PER_MIN, PAY_PER_MIN, VENUES } from "../src/clock.ts";
import { MAX_CREW } from "../src/crew/room.ts";
import { TOO_LOUD } from "../src/crowd/crowd.ts";
import { MAX_LIFT, SAND, TEAM_KG } from "../src/sim.ts";
import { crowd, FIRST_FOLLOWING, GROW, HOUSE, kit, LADDER, newTour, PRICES, RENT, RIGS, SHRINK, TRUCK_RENT, TRUCKS } from "../src/tour.ts";
import * as amphitheatre from "../src/venues/amphitheatre.ts";
import * as arena from "../src/venues/arena.ts";
import { INPUTS } from "../src/venues/band-night.ts";
import { TABLE } from "../src/venues/dj-booth.ts";
import * as desert from "../src/venues/desert.ts";
import * as bar from "../src/venues/dive-bar.ts";
import * as festival from "../src/venues/festival.ts";
import * as park from "../src/venues/park.ts";
import { CUES, CUE_TEXT, MIX_WINDOW, NOTCHES, SET_LIST, SOLO_PUSH } from "../src/venues/show.ts";
import * as small from "../src/venues/small-arena.ts";
import { FLASH } from "../src/you/ink.ts";
import { SHOE_COLOURS } from "../src/you/shoes.ts";

const pc = (x: number) => Math.round(x * 100);
const and = (xs: readonly string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const say = (xs: readonly string[]) => xs.join(" ");
const mins = (s: number) => `${Math.round(s / 60)} minutes`;

export const facts = {
  rungs: LADDER.length,
  lift: { most: MAX_LIFT, team: TEAM_KG, sand: pc(SAND) },
  late: { pay: pc(PAY_PER_MIN), mood: MOOD_PER_MIN, grace: RULES.crew.grace / 60 },
  untangle: UNTANGLE_S, feeder: FEEDER_M,
  hum: { near: pc(NEAR_M), stretch: STRETCH_M },
  tooLoud: TOO_LOUD, crew: MAX_CREW,
  decks: { pitch: PITCH_RANGE, dead: DEAD_AIR_S, tracks: and(TRACKS.map((t) => `${t.name} (${t.bpm} BPM)`)), table: pc(TABLE.h) },
  tour: { first: FIRST_FOLLOWING, house: pc(HOUSE), grow: pc(GROW), shrink: pc(SHRINK), rent: pc(RENT), truckRent: pc(TRUCK_RENT), cash: newTour().cash },
  bar: { target: bar.TARGET, window: bar.WINDOW, gap: bar.BAR_GAP, low: bar.STAND_MIN, high: bar.STAND_MAX, pass: bar.PASS },
  park: { target: park.TARGET, limit: park.SPILL_LIMIT, hours: park.DAY_HOURS },
  desert: { target: desert.TARGET, bass: desert.BASS, camp: desert.CAMP_LIMIT, hours: desert.NIGHT_HOURS, dust: pc(desert.DUST_LOW), dustCost: desert.DUST_COST, dustMost: desert.DUST_MOST, gen: desert.GEN_DB_AT_7M, quiet: desert.GEN_QUIET },
  fest: { mix: festival.MIX_LIMIT, house: festival.HOUSE_LIMIT, fence: festival.FENCE_LIMIT, bleed: festival.BLEED_MARGIN, snake: festival.SNAKE, speaker: festival.SPEAKER_RUN },
  small: { most: small.MAX_BOXES, clear: small.CLEAR, frame: small.FRAME_KG, motor: small.MOTOR_SPEED * 60 },
  arena: { legs: arena.LEGS.length, amps: arena.LEG_AMPS, gap: arena.STAGE_GAP, lag: arena.LAG.max },
  amphi: { rows: amphitheatre.ROWS, high: amphitheatre.ALTITUDE, lead: amphitheatre.LEAD_MS, row: amphitheatre.TOWER_ROW, desk: amphitheatre.DESK_LIMIT, house: amphitheatre.HOUSE_LIMIT, horns: amphitheatre.HORNS.narrow },
  show: { notches: NOTCHES, window: MIX_WINDOW, solo: SOLO_PUSH, songs: SET_LIST.length },
  shoes: and(Object.keys(SHOE_COLOURS)),
};

/** What players call things here, after the word the entries use. */
export const same = [
  ["speaker", "loudspeaker"], ["sub", "subwoofer", "bass bin", "bass speaker"], ["wedge", "monitor", "floor monitor"], ["desk", "mixer", "mixing desk", "sound board", "console", "soundboard"],
  ["cable", "wire", "cord", "lead"], ["mic", "microphone"], ["gig", "show", "concert"], ["crowd", "audience", "punters", "fans"], ["truck", "van", "vehicle", "lorry"],
  ["pay", "money", "cash", "earn", "wage"], ["doors", "opening time"], ["curfew", "closing time"], ["feedback", "howl", "squeal", "screech", "whistling"], ["hum", "buzz", "humming", "buzzing"],
  ["breaker", "fuse", "blackout"], ["power", "electricity", "electric", "mains"], ["turntable", "record player", "vinyl"], ["bass", "low end", "low rumble"], ["generator", "genny"], ["ramp", "cable cover"], ["strike", "pack up", "tear down", "load out"], ["venue", "level", "map"], ["bar", "pub"], ["arena", "hall", "stadium"], ["sign in", "sign up", "register", "log in"],
  ["friend", "mate", "buddy", "multiplayer", "co-op"], ["ink", "tattoo"], ["heavy", "weight", "weigh"], ["loud", "volume", "noise"],
].map((group) => group.map((w) => w.toLowerCase()));

// --- entries ----------------------------------------------------------------------------------------------------------

/** What a crew calls a piece besides its catalogue name, and one line on what it is for, where the data has none. */
const CALLED: Record<string, { also?: string[]; for?: string }> = {
  "top-12-powered": { also: ["small PA speaker"], for: "Its own amp is inside, so it needs power and a signal, not an amp rack." },
  "top-15-passive": { also: ["bar speaker"], for: "No amp inside: it runs off a rack over speaker cable." },
  "sub-18": { for: "The bass. Its own amp is inside." },
  "wedge-12": { also: ["what the singer hears"], for: "Lies on stage and faces the player, so they hear themselves." },
  "wedge-12-passive": { for: "A stage monitor that needs a channel of an amp rack." },
  "amp-head": { also: ["guitar amplifier"], for: "Drives the guitar cabinet." },
  "cab-4x12": { also: ["guitar cab", "half stack"] },
  "qsc-pld4-5": { also: ["power amp"], for: "The amp bolted in both racks." },
  "amp-rack-4u": { also: ["rack", "amplifier"], for: "Feeds passive speakers. Stand it near them: speaker cable loses level, signal cable doesn't." },
  "amp-rack-12u": { also: ["big rack"], for: "One festival stage's amps." },
  "mixer-small": { also: ["sound board"], for: "Mics go in, the mix goes out to the amps and speakers." },
  "generator-7kva": { also: ["power outdoors"], for: "Power where there is no wall. Past its rating it trips and everything goes quiet." },
  "generator-100kva": { for: "The festival's power, in its own compound." },
  "distro-box": { also: ["power strip", "splitter", "distro"], for: "Splits one big feed into outlets, each on its own breaker." },
  "cable-ramp-2ch": { for: "Goes over a cable where people walk, so nobody trips." },
  "road-case-m": { also: ["cable case", "flight case"], for: "The one stencilled CABLES holds the cables." },
  "di-box": { also: ["DI", "ground lift"], for: "Turns a bass or keyboard into a signal the desk likes. Its lift (K) stops a ground hum." },
  "mic-condenser": { also: ["48 V", "phantom"], for: "Needs 48 V switched on at the desk, or it makes no sound." },
  "mic-dynamic": { for: "Needs no phantom power." },
  "mic-kick": { also: ["bass drum mic"], for: "Lies in the kick drum. Needs no phantom power." },
  "stage-box-12": { also: ["snake"], for: "The band's mics plug in here, and one snake carries them all to the desk." },
  "snake-fan-12": { for: "The desk end of the snake: twelve tails, into the channels in order." },
  "sand-cart": { for: "Carries the generator over sand." }, "sand-dolly": { also: ["shift a speaker tower", "push the stack", "move the wall"], for: "Carries a whole dance stack over the desert's sand. F on it pushes the lot, at a crawl." },
  "jerry-can-20l": { also: ["petrol", "gas", "fuel can", "refuel"], for: "F on the generator pours it in." },
  "bar-cooler": { also: ["fridge"], for: "The bigger bar's own, always on circuit 3. Trip it and the warm drinks cost you." },
  "line-array-box": { also: ["flown speaker", "hanging speaker"], for: "Hangs in a column from the roof. Two people or a crew carry it." },
  "line-array-10": { also: ["flown speaker", "hanging speaker"], for: "Hangs in a column from the roof." },
  "fill-8-powered": { also: ["front fill"], for: "Covers the front rows the arrays shoot over." },
  turntable: { also: ["drone"], for: "Goes into a phono input, with its ground wire on the mixer's post, or it hums." },
  "deck-media": { also: ["CD player"], for: "Goes into a line input. A phono input distorts it." },
  "mixer-dj": { also: ["DJ mixer"] },
  "horn-sub-21": { also: ["bass bin", "dance stack"], for: "Bins shoulder to shoulder add up over the whole floor." },
};

const JACK: Record<string, string> = {
  "power-in": "power in", "power-out": "power out", "speaker-in": "speaker in", "speaker-out": "speaker out", "xlr-in": "XLR in", "xlr-out": "XLR out", "line-in": "line in", "line-out": "line out",
  "inst-in": "instrument in", "rca-in": "RCA in", "rca-out": "RCA out", "phono-in": "phono in", "digital-out": "digital out", "ground-in": "ground post", "ground-out": "ground wire", "multi-in": "snake in", "multi-out": "snake out",
};
const inch = (s: string) => s.replaceAll('"', "-inch");

function gearEntry(g: Gear): string {
  const s = g.speaker, called = CALLED[g.id], price = PRICES[g.id], jacks = Object.entries(g.jacks).map(([k, n]) => (n === 1 ? JACK[k] ?? k : `${n} ${JACK[k] ?? k}`));
  const venues = LADDER.filter((r) => r.level.items.some((i) => i.gear === g.id)).map((r) => r.name);
  return written(cap(inch(g.what)), "mechanic", say([
    called?.for ?? "",
    `It weighs ${Math.round(g.kg * 10) / 10} kg${g.wheels ? " and rolls" : g.kg > MAX_LIFT ? ", too much for one person" : g.kg >= TEAM_KG ? ", quicker with two" : ""}.`,
    s ? `${s.coverage.h >= 360 ? "It plays all round" : `It covers ${s.coverage.h} by ${s.coverage.v} degrees`}, from ${s.lowCut} Hz${s.highCut < 5000 ? ` to ${s.highCut} Hz` : " up"}, ${s.maxSpl} dB at most at 1 m.` : "",
    s ? (s.ohms === null ? "Powered." : `Passive, ${Math.round(s.ohms * 10) / 10} ohms.`) : "",
    g.amp ? `${g.amp.channels} amp channel${g.amp.channels === 1 ? "" : "s"}, ${g.amp.watts[4]} W each into 4 ohms.` : "",
    g.draw && g.draw.loud > 0 ? `Pulls ${g.draw.loud} W at show level.` : "",
    g.generator ? `Its tank holds ${g.generator.tankL} litres and it makes ${Math.round(g.generator.kva * g.generator.powerFactor * 10) / 10} kW.` : "",
    jacks.length ? `Jacks: ${and(jacks)}.` : "",
    price ? `Costs $${price}, or $${Math.round(price * RENT * 10) / 10} a night to rent.` : "",
    venues.length && venues.length < 6 ? `At: ${and(venues)}.` : "",
  ].filter(Boolean)), { also: [...(called?.also ?? []), "gear"], see: [`packages/gear/src/catalog.ts#${g.id}`] });
}

const CABLE_ALSO: Record<CableKind, string[]> = {
  xlr: ["XLR", "signal cable"], instrument: ["guitar cable", "jack lead"], cord: ["extension cord", "mains"], speaker: ["NL4"], power: ["feeder", "thick cable"], multi: ["multicore", "snake"],
};
const CABLE_FOR: Record<CableKind, string> = {
  xlr: "Carries a mic or a mix. A long run loses nothing, so make this the long one. Keep it off the power cords or it hums.",
  instrument: "Guitar to amp. Keep it away from power.",
  cord: `Wall to gear, for power runs under ${FEEDER_M} m.`,
  speaker: "Amp to a passive speaker. A long run loses level and the amp's grip on the cone, so keep it short.",
  power: `A power run of ${FEEDER_M} m or more, such as generator to distro. So heavy it hardly rolls.`,
  multi: "Twelve mic lines in one cable, from the stage box to the desk.",
};

const about = (t: string, also: string[], job: string) => ({ t, also, job });
/** Each level's job in a crew's words. A new rung needs a line here: the check says which is missing. */
const JOB: Record<string, { t: string; also: string[]; job: string }> = {
  "first-gig": about("The first gig", ["first level", "tutorial", "start of a career", "where do I start", "singer", "wire a sound board"], "A small room and one singer. Rack by the stage, power to the rack and the desk, mic into the desk with 48 V on (V), desk to amp, amp to wedge. Desk on first, amp last. Enter is doors."),
  "band-night": about("Band night", ["three-piece", "input list", "second level", "instruments already set up"], "A three-piece in a bar. Their drums, bass amp and guitar combo are already set up, and the job is their inputs: each mic and the DI on its tape mark, into the stage box, the snake to the desk, then a line check (L) to find tonight's faults."),
  "dive-bar": about("The dive bar", ["small bar", "dive", "brick"], "A narrow brick room with neon. Put two tops on their stands, aim them at the crowd and keep the bar quiet enough for the staff to hear orders. H shows the heat map."),
  "bigger-bar": about("The bigger bar", ["club", "cooler", "circuits", "second bar", "larger bar"], "Passive tops off an amp rack, two powered subs and two wedges, on four wall circuits. The bar's cooler is always on circuit 3, so keep the rack off it. Reset a tripped breaker at the panel on the right wall with B."),
  park: about("The community event in the park", ["park", "outdoors", "neighbours", "Saturday"], "A tent on the grass with no wall power. Push the generator in, fuel it for the day, ramp the paths, add a third speaker for the back rows, and keep the houses across the road quiet."),
  desert: about("Desert Gathering", ["desert", "sand", "sunrise", "moon", "party all night"], "A full moon in the Mojave. Everything crosses 30 m of sand, and the wall is four horn stacks on dollies. The fuel has to last until sunrise, and the camp has to sleep."),
  festival: about("The local festival", ["two stages", "tent", "field"], "A field with two stages 120 m apart: a dance tent on horn stacks and an open stage on sculpted arrays. Share the power over three phases, run each snake, lift the tops, then turn the stages away from each other and the houses."),
  "small-arena": about("The small arena", ["hang speakers", "fly"], "The first room where speakers hang. Hang the boxes one by one, set the pins, check the weight, stand clear and run the motor. Then front fills on the stage lip and the desk out front."),
  arena: about("The arena", ["big arena", "hired hands", "biggest room"], "Sixteen boxes too heavy for one person, so hired hands carry what you send them. Fly the hangs, time the delay towers, pair the subs, and spread the load over three power legs."),
  amphitheatre: about("The red-rock amphitheatre", ["last level", "top venue", "grandest", "giant rocks", "canyon", "outdoor bowl", "final"], "An open bowl between two sandstone walls, seventy rows climbing 30 m. Pin the hangs for the rake, aim them off the rock, brighten the long throw in the thin dry air, time the towers, and keep the houses in the valley quiet."),
};
const levelNames = new Set(LADDER.map((r) => r.level.name));

function venues(): string[] {
  return LADDER.flatMap(({ level, name }, i) => {
    const j = JOB[level.name], v = VENUES[level.name], r = RIGS[level.name];
    if (!j || !v || !r) throw new Error(`${name}: a rung needs its line in JOB (compendium/facts.ts), its clock (clock.ts) and its rig (tour.ts)`);
    const see = [`src/venues/${level.name}.ts`, "src/tour.ts#LADDER"], owned = Object.keys(kit(level)).length, start = crowd(newTour(), level).heads;
    return [
      written(j.t, "place", `Rung ${i + 1} of ${LADDER.length}. ${j.job} Play it with \`?level=${level.name}\`.`, { also: j.also, see }),
      written(`${j.t}: pay, clock and rig`, "mechanic", say([
        `Holds ${r.people} people; about ${start} come on a new tour.`,
        `A full room pays $${v.fee}.`,
        `Doors open ${mins(v.window)} after you arrive on Sim, and curfew is ${v.curfew === null ? "none" : mins(v.curfew)} after the show, at $${v.fine} a minute late.`,
        `A real crew would bring ${and([r.tops ? `${r.tops} tops` : "", r.subs ? `${r.subs} subs` : "", `${r.wedges} wedge${r.wedges === 1 ? "" : "s"}`].filter(Boolean))}, ${r.amps} amp channel${r.amps === 1 ? "" : "s"} and ${r.kw} kW, on ${r.power}, with ${r.crew === 1 ? "one person" : `${r.crew} people`} on sound.`,
        `You bring ${owned} kinds of gear yourself.`,
      ]), { also: ["how much do I earn", "how long", "how many people", "capacity", "fee", "time limit", ...j.also.slice(0, 1)], see: ["src/clock.ts#VENUES", "src/tour.ts#RIGS"] }),
    ];
  });
}

function dial(): string[] {
  return DIALS.map((d) => {
    const r = RULES[d];
    return written(`${DIAL_NAMES[d]} mode`, "mechanic", say([
      r.weight === 1 ? "Gear has its real weight." : `Gear weighs ${pc(r.weight)}% of the real thing.`,
      r.clock ? `A clock runs to doors${r.doorsScale > 1 ? `, ${r.doorsScale} times the real window,` : ""} with ${r.grace ? `${r.grace / 60} minutes'` : "no"} grace.` : "No clock.",
      r.breakersTrip ? "Breakers trip." : "Breakers never trip.",
      r.autoCoil ? "Cables coil themselves." : "You coil cables by hand.",
      r.rampSnap ? "Ramps snap over a cable." : "Ramps go where you put them.",
      r.jackGlow ? "Jacks that fit light up." : "No jack lights up.",
      r.cableSlack ? `A cable reaches ${r.cableSlack} m past its length.` : "A short cable is short.",
      `At the show the band waits ${r.cueSeconds} seconds for you, and ${r.ringNamed ? "the desk names the note that rings" : "you find the ring by ear"}.`,
    ]), { also: ["difficulty", ...(d === "cozy" ? ["easy", "relaxed", "no timer"] : d === "crew" ? ["normal", "medium"] : ["hard", "realistic"])], see: ["src/assists.ts#RULES"] });
  });
}

export function pages(): string {
  const gear = Object.values(GEAR).filter((g) => g.id !== "sculpted-3way-lh").map(gearEntry);
  const cables = (Object.keys(CABLE) as CableKind[]).map((k) =>
    written(cap(CABLE[k].what), "mechanic", `${CABLE_FOR[k]} It weighs ${CABLE[k].kgPerM} kg a metre, so a 20 m roll is ${Math.round(CABLE[k].kgPerM * 200) / 10} kg.`, { also: CABLE_ALSO[k], see: ["src/cables/roll.ts#CABLE"] }));
  const families = Object.values(SYSTEMS).map((s) => written(`${s.name}: a family of speakers`, "mechanic", say([s.about, s.setup]), { also: ["wall of speakers", "sound system", "rig", "stack"], see: [`packages/gear/src/systems.ts#${s.id}`] }));
  const extra = Object.keys(JOB).filter((n) => !levelNames.has(n));
  if (extra.length) throw new Error(`JOB names ${extra.join(", ")}, which the ladder doesn't have`);
  return [
    "# From the game's data", ...gear, ...cables, ...families, ...venues(), ...dial(),
    written("The ladder, in order", "mechanic", `${LADDER.length} rungs: ${and(LADDER.map((r) => r.name))}. A show that passes books the next. The garage, the show and the DJ booth are off the ladder, opened with \`?level=\`.`, { also: ["list of levels", "how many venues", "what comes next", "order"], see: ["src/tour.ts#LADDER"] }),
    written("Trucks", "mechanic", `${and(TRUCKS.map((t) => `the ${t.name.toLowerCase()} carries ${t.kg} kg${t.price ? ` and costs $${t.price}` : " and is yours from the start"}`))}. When tonight's gear is too heavy for yours, you rent the next one up at ${pc(TRUCK_RENT)}% of its price.`.replace(/^./, (c) => c.toUpperCase()), { also: ["bigger truck", "buy a truck", "how much can I carry"], see: ["src/tour.ts#TRUCKS"] }),
    written("What gear costs", "mechanic", `${and(Object.entries(PRICES).map(([id, p]) => `${inch(GEAR[id]?.what ?? id)} $${p}`))}. Gear with no price belongs to the house.`.replace(/^./, (c) => c.toUpperCase()), { also: ["shop", "price list", "buy", "cheapest"], see: ["src/tour.ts#PRICES"] }),
    written("Tattoos you earn", "lore", `One for each rung you pass: ${and(LADDER.map((r) => `${FLASH[r.level.name]?.what} for ${r.name.replace(/^The /, "the ")}`))}.`, { also: ["ink", "arms", "reward", "unlock"], see: ["src/you/ink.ts#FLASH"] }),
    written("Band night's input list", "mechanic", `${and(INPUTS.map((l) => `${l.channel} ${l.what.toLowerCase()}`))}. Vocal 2 is a condenser, so it needs 48 V (V at the desk).`, { also: ["which channel", "where does each mic go", "stage plot"], see: ["src/venues/band-night.ts#INPUTS"] }),
    written("What goes wrong in the show", "mechanic", `${CUES.map((c) => `At ${c.at} seconds: ${CUE_TEXT[c.kind].seen.toLowerCase()}. Fix: ${CUE_TEXT[c.kind].fix}.`).join(" ")} The set is ${and(SET_LIST.map((s) => `"${s.name}"`))}.`, { also: ["broken string", "more me", "bass cuts out", "songs", "set list"], see: ["src/venues/show.ts#CUES"] }),
  ].join("\n\n");
}
