// The levels: short battles, each built round one idea the player learns: the starter six first, then the rest. Each is data on the seeded
// sim (who is where, what the clock means) plus `plan`, the intended play as a brain: the test runs it and wins, runs
// nothing and loses, so every level is proven winnable and proven to need its idea's move. The page shows `teaches`
// before a level starts. DESIGN.md "Levels" has the list and why each is there.
import * as dm from "@rustybuns/util/dmath";
import type { Role, ShipKind } from "../names.ts";
import { brains } from "./ai.ts";
import { moveLine, playById, runPlay, runRoute, wingsOf, type PlayId } from "./plays.ts";
import { Defense, defenseOf } from "./shape.ts";
import { newField, sensors, theaterBrains } from "./theater.ts";
import { BIG, CRAFT, HULL, ON_DECK, SMALL, addShip, craftSpeed, addWing, alive, emptyWorld, flagship, nextCall, say, spool, type Brain, type Scale, type Ship, type World } from "./world.ts";

export interface Level {
  id: string; name: string;
  /** One line, shown before the level starts: the idea, and the key that plays it. */
  teaches: string;
  /** 1 to 5: how hard it is, for the list. The first six are the starter run, then the rest, each part easiest first. */
  stars: number;
  build: (seed: number) => World;
  /** The intended play, run once a tick before the sim's own brains. */
  plan: Brain;
}

/** The brains a level's sim runs (a level in the fog adds the theater's sensors, mines and strongpoints). */
export const levelBrains = (w: World) => (w.field ? theaterBrains : brains);

// ---------------------------------------------------------------- building blocks
// Every position a level gives is on its chart: the builders lay it out `w.scale.spread` times further (#6823).
const far = (w: World, n: number) => n * w.scale.spread;

/** Your destroyer and its wings, at the west edge facing east. */
function navy(w: World, wings: Role[], at = { x: -1300, z: 0 }, hull = 1): Ship {
  const fl = addShip(w, "navy", "destroyer", "Relentless", far(w, at.x), far(w, at.z), 0, false);
  fl.hull = fl.hullMax * hull;
  w.flagship = fl.id;
  wings.forEach((r, i) => {
    const g = addWing(w, fl, r, nextCall(w, "navy"), r === "scout" ? 3 : r === "bomber" ? 5 : r === "escort" ? 5 : 6, 1 + i * 1.5);
    if (r === "scout") g.formation = "loose";
  });
  return fl;
}

/** A Lumidian hull. `auto: false` sits where it is put and leaves its wings on their orders (a target to learn on);
 *  with `post` it is an ambusher that waits there in the fog. */
function rim(w: World, kind: ShipKind, name: string, x: number, z: number, o: { wings?: Role[]; auto?: boolean; reserve?: number; post?: boolean } = {}): Ship {
  const s = addShip(w, "rim", kind, name, far(w, x), far(w, z), Math.PI, o.auto ?? true);
  s.reserve = o.reserve ?? 0;
  if (o.post) s.post = { x: s.x, z: s.z };
  (o.wings ?? []).forEach((r, i) => addWing(w, s, r, nextCall(w, "rim"), r === "bomber" ? 4 : 5, 3 + i * 2));
  return s;
}

/** A level's world: a planet far off (its base is not the point unless the level says so) and its clock. The levels
 *  in a field keep the small map (`SMALL`): their wells and rifts are already a sector across. */
function level(seed: number, limit: number, onTime: "win" | "loss", why: string, planet = { name: "Thessaly", x: 3200, z: 0, r: 420, base: 9000 }, scale: Scale = BIG): World {
  const w = emptyWorld(seed);
  w.scale = scale;
  w.rimTemper = "cagey";
  w.limit = limit;
  w.planet = { ...planet, x: far(w, planet.x), z: far(w, planet.z), baseMax: planet.base };
  w.lane = { x: far(w, planet.x - 800), z: far(w, 1600) };
  w.goal = { onTime, why };
  return w;
}

/** A Lumidian flight off `from`'s deck at `at` seconds, sent at your destroyer. */
function raid(w: World, from: Ship, role: Role, size: number, at: number) {
  const g = addWing(w, from, role, nextCall(w, "rim"), size, at);
  g.order = { k: "attack", target: w.flagship, targetIs: "ship" };
  g.push = "allin";
  return g;
}

/** The ship you're hunting: it jumps in `seconds`, and keeps `flights` below for when its engines go. */
function quarry(s: Ship, seconds: number, flights = 3) {
  spool(s, seconds);
  s.core!.surge = Array.from({ length: flights }, (_, i) => (i % 2 ? "bomber" : "interceptor"));
}

/** A destroyer caught hurt: `hull` of its hull left, its shields down to `shield` of full. */
function weaken(fl: Ship, hull: number, shield: number) {
  fl.hull = fl.hullMax * hull;
  fl.shield = fl.shieldMax = fl.shieldMax * shield;
}
/** Lumidian carriers with nothing aboard but what a level sends off them. */
const carriers = (w: World, at: [name: string, x: number, z: number][]) => at.map(([name, x, z]) => rim(w, "carrier", name, x, z, { auto: false }));
/** Waves of raids: at each time, a flight off each of the carriers numbered. */
function raids(w: World, from: Ship[], role: Role, size: number, waves: [at: number, ...decks: number[]][]) {
  for (const [at, ...decks] of waves) for (const d of decks) raid(w, from[d]!, role, size, at);
}

const rimShips = (w: World) => w.ships.filter((s) => s.side === "rim" && !s.dead);
const myWings = (w: World) => { const fl = flagship(w); return fl ? wingsOf(w, fl.id) : []; };
/** Whether the bombers are home or loafing, so a new strike can go (the same test autoCommander uses). */
const bombersFree = (w: World) => myWings(w).filter((g) => g.role === "bomber" && alive(g).length).every((g) => !g.later && (g.state !== "out" || g.order.k !== "attack"));
/** Every five seconds, a play on `pick` once the bombers are free. */
function strike(w: World, play: PlayId, pick: Ship | undefined) {
  if (pick && w.t > 6 && bombersFree(w) && Math.round(w.t * 10) % 50 === 0) runPlay(w, play, myWings(w), pick.id);
}
const rimAir = (w: World) => w.wings.some((g) => g.side === "rim" && g.state === "out" && alive(g).length);

/** The hunt's rules (#6901): your deck holds until you launch, and a wave crossing open space is shot thin on the way. */
function holdDeck(w: World): World {
  w.hunt = true;
  for (const g of w.wings) if (g.side === "navy" && g.state === "launching") g.launchAt = ON_DECK;
  return w;
}
/** Where a destroyer stops to launch: inside this of its target the crossing is short, and still outside a carrier's
 *  guns. Chart units, as `far` takes them. */
const LAUNCH_AT = 1000;
/** Hold the Deck's move, and the strike lessons' after it: close on `t` with the deck held, to `range` (chart
 *  units). True once there. */
export function closeOn(w: World, t: Ship | undefined, range = LAUNCH_AT): t is Ship {
  const fl = flagship(w);
  if (!t || !fl) return false;
  const stop = far(w, range), d = dm.hypot(t.x - fl.x, t.z - fl.z);
  if (d <= stop) return true;
  // Aimed a little inside the range, so the destroyer stops in it.
  const k = (stop * 0.9) / d;
  if (fl.order.k !== "move" && fl.order.k !== "engage") fl.order = { k: "move", x: t.x + (fl.x - t.x) * k, z: t.z + (fl.z - t.z) * k };
  return false;
}

// ---------------------------------------------------------------- the levels

/** Slingshot's gate: where the destroyer has to be before the clock runs out. */
const GATE = { x: 2600, z: 300, r: 200 };

export const LEVELS: Level[] = [
  {
    id: "torpedo-run", name: "Torpedo Run", stars: 1,
    teaches: "Call a play: your Mauls are bombers, and bombers break ships. The carrier is marked: call a torpedo run (Z).",
    build: (seed) => {
      const w = level(seed, 600, "loss", "The carrier spools its drive and slips away.");
      navy(w, ["bomber", "bomber", "bomber"]);
      quarry(rim(w, "carrier", "Hearthfire", 900, 200, { auto: false }), 240, 4);
      say(w, "navy", "Tactical", "A lone carrier, spooling its drive. Break it, or kill the drive, before the bar fills.");
      return w;
    },
    plan: (w) => strike(w, "torpedo-run", rimShips(w)[0]),
  },
  {
    id: "the-screen", name: "The Screen", stars: 1,
    teaches: "Escorts beat fighters. Their Hornets eat your Mauls: pick the Wardens and hunt (T), then send the Mauls (Z).",
    build: (seed) => {
      const w = level(seed, 600, "loss", "The carrier's screen held. It jumps out.");
      navy(w, ["escort", "escort", "bomber", "bomber"]);
      quarry(rim(w, "carrier", "Open Hand", 900, -150, { auto: false, wings: ["interceptor", "interceptor"] }), 300, 4);
      say(w, "navy", "Tactical", "Two Hornet flights round that carrier. Mauls alone won't get through them.");
      return w;
    },
    plan: (w) => {
      // The Wardens hunt the Hornets; once the screen is down to a flight or less, the Mauls go.
      const screen = w.wings.filter((g) => g.side === "rim" && g.state === "out").reduce((n, g) => n + alive(g).length, 0);
      if (screen > 5) { if (w.t > 6 && Math.round(w.t * 10) % 50 === 0) runPlay(w, "hunt", myWings(w).filter((g) => g.role === "escort")); return; }
      const c = rimShips(w)[0], fl = flagship(w);
      strike(w, "torpedo-run", c);
      // Her engines gone, she can't run: the destroyer closes to finish her.
      if (c?.core && c.core.engine <= 0 && fl && fl.order.k !== "engage") fl.order = { k: "engage", target: c.id, broadside: true };
    },
  },
  {
    id: "incoming", name: "Incoming", stars: 2,
    teaches: "Interceptors beat bombers. Their Lancers are coming for your destroyer: send the Darts to hunt (T) them.",
    build: (seed) => {
      const w = level(seed, 125, "win", "Their racks are spent. The destroyer is still here.");
      weaken(navy(w, ["interceptor", "interceptor", "escort"]), 0.1, 0.2);
      const c = carriers(w, [["Hearthfire", 1100, 900], ["Last Harvest", 1100, -900]]);
      // Two flights at a time, one side then the other.
      raids(w, c, "bomber", 6, [[4, 0, 0], [34, 1, 1], [64, 0, 0], [94, 1, 1]]);
      say(w, "navy", "Sensors", "Lancers off both carriers, all of them for us. Hold two minutes.");
      return w;
    },
    plan: (w) => { if (Math.round(w.t * 10) % 30 === 0 && rimAir(w)) runPlay(w, "hunt", myWings(w)); },
  },
  {
    id: "draw-it", name: "Draw It", stars: 2,
    teaches: "Draw your first play. Pick wings 1 and 3 and right-drag a route round one side onto the carrier; pick 2 and 4 and Shift+right-drag round the other. Both arms strike together and split its shields.",
    build: (seed) => {
      const w = level(seed, 600, "loss", "The carrier's shields held. It jumps out.");
      navy(w, ["bomber", "bomber", "escort", "escort"]);
      const c = rim(w, "carrier", "Open Hand", 900, 0, { auto: false, wings: ["escort"] });
      // Refitted for the fight: more hull and far deeper shields than any one run can chew through.
      c.hull = c.hullMax = 3000; c.shield = c.shieldMax = 3500;
      quarry(c, 175);
      say(w, "navy", "Tactical", "Shrikes round the carrier, its shields turned our way. Come at it from both sides.");
      return w;
    },
    plan: (w) => {
      const t = rimShips(w)[0];
      if (!t || w.t < 6 || Math.round(w.t * 10) % 50 !== 0 || !bombersFree(w)) return;
      const ws = myWings(w), group = ++w.groupN;
      // Two arms drawn wide, one past each flank.
      [-750, 750].forEach((z, arm) => runRoute(w, ws.filter((_, i) => i % 2 === arm), [{ x: t.x - 500 * w.scale.craft, z: t.z + z * w.scale.craft }, { x: t.x, z: t.z + z * w.scale.craft }], { k: "attack", target: t.id, targetIs: "ship" }, group));
    },
  },
  {
    id: "hold-the-zone", name: "Hold the Zone", stars: 3,
    teaches: "Zone defense: each fighter wing covers a field of space and picks up what flies into it. Waves are coming from all round: call Zone (U) and hold.",
    build: (seed) => {
      const w = level(seed, 74, "win", "No more waves. The zones held.");
      weaken(navy(w, ["interceptor", "interceptor", "escort"]), 0.35, 1);
      // A carrier on each side of you: north, south, astern and ahead.
      const c = carriers(w, [["Hearthfire", -1300, 1500], ["Open Hand", -1300, -1500], ["Last Harvest", -2800, 0], ["Unbowed", 200, 0]]);
      raids(w, c, "bomber", 5, [[6, 3], [4, 0, 0, 2], [16, 3, 0, 0], [14, 1], [24, 0, 0, 3, 2], [34, 3], [36, 0], [34, 0], [36, 2]]);
      say(w, "navy", "Sensors", "Carriers on every side, Lancers by turns. Hold until their decks are empty.");
      return w;
    },
    plan: (w) => { if (w.t > 2 && !myWings(w).some((g) => g.order.k === "zone")) runPlay(w, "zone", myWings(w)); },
  },
  {
    id: "shadow", name: "Shadow", stars: 3,
    teaches: "Man defense: each fighter wing follows one enemy wing anywhere. A few fast strikes are coming: call Man (I) as each one shows.",
    build: (seed) => {
      const w = level(seed, 82, "win", "Their last strike is gone. Nothing got through.");
      const fl = navy(w, ["interceptor", "interceptor", "escort"]);
      weaken(fl, 0.11, 0.2);
      const c = carriers(w, [["Hearthfire", -550, 1305], ["Last Harvest", -550, -1305], ["Open Hand", 200, 0]]);
      // Three quick strikes, a carrier each: two full Lancer flights, the Hornets just behind.
      c.forEach((deck, i) => {
        const at = 4 + i * 16;
        raid(w, deck, "bomber", 10, at); raid(w, deck, "bomber", 10, at);
        // The Hornets go up later, as much later as they'd outrun the Lancers across the map, and come in just behind.
        const d = dm.hypot(deck.x - fl.x, deck.z - fl.z), lag = d / craftSpeed(w, "bomber") - d / craftSpeed(w, "interceptor");
        raid(w, deck, "interceptor", 5, at + 4 + lag);
      });
      say(w, "navy", "Sensors", "Fast strikes coming, Hornets riding with the Lancers.");
      return w;
    },
    plan: (w) => { if (Math.round(w.t * 10) % 30 === 0 && rimAir(w)) runPlay(w, "man", myWings(w)); },
  },
  {
    id: "drive-first", name: "Drive First", stars: 3,
    teaches: "The drive sits at the stern. Her shields outlast the bar from ahead: hammer and anvil (C) puts the Mauls in astern, then break her.",
    build: (seed) => {
      const w = level(seed, 300, "loss", "The cruiser spools its drive and jumps clear.");
      navy(w, ["bomber", "bomber", "escort"]);
      const c = rim(w, "cruiser", "Stonebreak", 900, 0, { auto: false, wings: ["escort"] });
      // Shields deep enough that nothing from ahead breaks them before the bar fills.
      c.shield = c.shieldMax = 4000;
      quarry(c, 75, 0);
      // A drive one full hammer breaks, not one and a bit: the trip round is long on this map.
      c.core!.drive = c.core!.driveMax = 380;
      say(w, "navy", "Tactical", "A cruiser, shields to us, spooling. Its drive sits at the stern.");
      return w;
    },
    plan: (w) => {
      const c = rimShips(w)[0], fl = flagship(w);
      strike(w, "hammer-anvil", c);
      // The drive gone, she can't run: the destroyer closes and breaks her.
      if (c?.core && c.core.drive <= 0 && fl && fl.order.k !== "engage") fl.order = { k: "engage", target: c.id, broadside: true };
    },
  },
  {
    id: "cornered-cat", name: "Cornered Cat", stars: 3,
    teaches: "Kill a carrier's engines and she throws her whole deck at you. When Tactical warns, call Zone (U) and hold until she breaks.",
    build: (seed) => {
      const w = level(seed, 300, "loss", "The carrier spools its drive and slips away.");
      weaken(navy(w, ["bomber", "bomber", "interceptor", "interceptor"]), 0.15, 0.2);
      const c = rim(w, "carrier", "Last Harvest", 900, 0, { auto: false });
      quarry(c, 240);
      // Nothing flying, and a deck of Lancers kept back for the end: four flights, the first to ram.
      c.core!.surge = ["bomber", "bomber", "bomber", "bomber"];
      say(w, "navy", "Tactical", "A carrier, nothing flying. Break her engines and her whole deck comes for us.");
      return w;
    },
    plan: (w) => {
      const c = rimShips(w).find((s) => s.kind === "carrier");
      // The Mauls alone on the carrier, the Darts home; once Tactical warns, the Darts into the zones.
      if (c && w.t > 6 && bombersFree(w) && Math.round(w.t * 10) % 50 === 0) runPlay(w, "torpedo-run", myWings(w).filter((g) => g.role === "bomber"), c.id);
      const fighters = myWings(w).filter((g) => g.role !== "bomber");
      if (c?.core && (c.core.diesAt || c.core.engine <= 0) && !fighters.some((g) => g.order.k === "zone")) runPlay(w, "zone", fighters);
    },
  },
  {
    id: "the-press", name: "The Press", stars: 4,
    teaches: "Catch the flood high: at the Table set a shape (F) and the bomber press (4), call Zone (U) on a high line (=). When Lancers get through, drop the line deep (-).",
    build: (seed) => {
      const w = level(seed, 110, "win", "The flood is spent. The destroyer is still here.");
      weaken(navy(w, ["escort", "interceptor", "interceptor"]), 0.4, 0.2);
      const c = carriers(w, [["Hearthfire", 1700, 1200], ["Open Hand", 2100, 0], ["Last Harvest", 1700, -1200]]);
      // Four floods sixteen seconds apart, two Lancer flights off every deck each time.
      raids(w, c, "bomber", 5, [6, 22, 38, 54].map((at) => [at, 0, 1, 2, 0, 1, 2]));
      say(w, "navy", "Sensors", "Three carriers ahead, their decks full of Lancers. They'll come in a flood.");
      return w;
    },
    plan: (w) => {
      const fighters = myWings(w);
      // The shape set at the Table, put out on a high line.
      if (w.t > 2 && !fighters.some((g) => g.order.k === "zone" || g.order.k === "man")) {
        w.defense = { ...w.defense, navy: Defense({ shape: "1-1-1", line: "high", press: ["bomber"] }) };
        runPlay(w, "zone", fighters);
      }
      // Lancers inside the back band: drop the line, a step a second, until it is deep.
      const fl = flagship(w)!;
      const through = w.wings.some((g) => g.side === "rim" && g.role === "bomber" && g.state === "out" && alive(g).length && dm.hypot(g.x - fl.x, g.z - fl.z) < 700 * w.scale.craft);
      if (through && defenseOf(w, "navy").line !== "deep" && Math.round(w.t * 10) % 10 === 0) moveLine(w, -1);
    },
  },
  {
    // After The Press (#6901): the hunt's loop is their wave, our line, our counter. By here every play and every line
    // has its lesson; what is left is when the counter goes. Any earlier, the hunt's open-space fire wears their waves
    // down on the way in, and Shadow's and The Press's wrong defenses win.
    id: "hold-the-deck", name: "Hold the Deck", stars: 2,
    teaches: `Your Mauls wait on deck until you send them, and open space thins a wave. Move in first (right-click), then torpedo run (${playById("torpedo-run").key}).`,
    build: (seed) => {
      const w = level(seed, 600, "loss", "The carrier spools its drive and slips away.");
      navy(w, ["bomber", "bomber", "bomber"]);
      quarry(rim(w, "carrier", "Last Harvest", 2400, 0, { auto: false }), 240, 0);
      say(w, "navy", "Tactical", "A carrier, far off and spooling. From here the Mauls would fly a long way under her guns.");
      return holdDeck(w);
    },
    plan: (w) => {
      // Close with the deck held; in launch range, send the Mauls.
      const c = rimShips(w)[0];
      if (closeOn(w, c)) strike(w, "torpedo-run", c);
    },
  },
  {
    id: "split-shields", name: "Split Shields", stars: 2,
    teaches: "Shields hold best ahead. Strike a bulwark from both flanks at once with a pincer (X) and its shields split.",
    build: (seed) => {
      const w = level(seed, 330, "loss", "The bulwark's shields never broke. It withdraws.");
      navy(w, ["bomber", "bomber", "escort", "escort", "interceptor", "interceptor"]);
      rim(w, "bulwark", "Tidewall", 800, 0, { auto: false, wings: ["escort"] });
      say(w, "navy", "Tactical", "A Tidewall bulwark, shields facing us. Straight at its bow, they soak everything.");
      return w;
    },
    // Launched just outside its guns (800): from further out, the arms cross too much open space to split the shields.
    plan: (w) => { const t = rimShips(w)[0]; if (closeOn(w, t, 850)) strike(w, "pincer", t); },
  },
  {
    id: "escort-run", name: "Escort Run", stars: 2,
    teaches: "The Argus has to reach the relay alive. Put your fighters on it (pick them, right-click the Argus) and hunt (T) the bombers.",
    build: (seed) => {
      const w = level(seed, 300, "loss", "The Argus never made the relay.");
      navy(w, ["interceptor", "interceptor", "escort", "bomber"], { x: -1500, z: 300 });
      const argus = addShip(w, "navy", "sensor", "Argus", far(w, -1400), far(w, -100), 0, false);
      const relay = { x: far(w, 1800), z: far(w, -100) };
      argus.order = { k: "move", x: relay.x, z: relay.z };
      // Towing its array: as slow against the bombers as it always was.
      argus.most = HULL.sensor.speed * w.scale.craft;
      w.goal!.escort = { ship: argus.id, x: relay.x, z: relay.z, r: 260 * w.scale.spread, why: "The Argus is at the relay. Its ping lights the whole sector." };
      // Two carriers off the route, their bombers sent at the Argus in waves.
      const a = rim(w, "carrier", "Hearthfire", 200, 700, { auto: false }), b = rim(w, "carrier", "Last Harvest", 900, -700, { auto: false });
      [[a, 4], [b, 12], [a, 30], [b, 45], [a, 65], [b, 85]].forEach(([c, at]) => {
        const g = addWing(w, c as Ship, "bomber", nextCall(w, "rim"), 5, at as number);
        g.order = { k: "attack", target: argus.id, targetIs: "ship" };
      });
      say(w, "navy", "Argus", "Making for the relay. Bombers on the scope, both sides. We have no guns to speak of.");
      return w;
    },
    plan: (w) => {
      const argus = w.ships.find((s) => s.kind === "sensor" && !s.dead);
      if (!argus) return;
      const fl = flagship(w)!;
      if (fl.order.k !== "guard") fl.order = { k: "guard", target: argus.id };
      if (Math.round(w.t * 10) % 30 !== 0) return;
      if (rimAir(w)) runPlay(w, "hunt", myWings(w));
      else for (const g of myWings(w)) if (g.role !== "bomber") g.order = { k: "escort", target: argus.id, targetIs: "ship" };
    },
  },
  {
    id: "slingshot", name: "Slingshot", stars: 2,
    teaches: "A well is a drive. Draw your destroyer (F) a route low round the planet's rim (right-drag, or the pen): straight there is too slow.",
    build: (seed) => {
      const w = level(seed, 290, "loss", "The gate closed with us outside it.", { name: "Thessaly", x: 9000, z: 0, r: 420, base: 9000 }, SMALL);
      const f = (w.field = newField(4500, 3000));
      f.wells.push({ kind: "planet", name: "Byrne", x: 0, z: 0, core: 420, r: 1800, pull: 14 });
      const fl = navy(w, [], { x: -2600, z: 300 });
      w.goal!.escort = { ship: fl.id, ...GATE, why: "Through the gate with it closing behind us." };
      // A picket far off the route: with no Lumidian hull left on the board, the battle would be won at once.
      rim(w, "corvette", "Free Wind", 3600, -2800, { auto: false });
      sensors(w);
      say(w, "navy", "Helm", "The gate past Byrne closes in under five minutes. We have no wings aboard, only the drive.");
      return w;
    },
    plan: (w) => {
      const fl = flagship(w)!;
      if (fl.order.k === "move") return;
      const via = [150, 120, 90, 60, 30].map((a) => ({ x: dm.cos((a * Math.PI) / 180) * 700, z: dm.sin((a * Math.PI) / 180) * 700 }));
      fl.order = { k: "move", x: GATE.x, z: GATE.z, via };
    },
  },
  {
    id: "into-the-rift", name: "Into the Rift", stars: 3,
    teaches: "Rifts hide hulls from everything but Scobs, your scouts. They wait at the start: send them in (1) before you send the guns.",
    build: (seed) => {
      const w = level(seed, 360, "loss", "The relay never came to us.", undefined, SMALL);
      const f = (w.field = newField(4500, 3000));
      f.wells.push({ kind: "rift", name: "The Drowned Eye", x: 800, z: 0, core: 0, r: 1100, pull: 5 });
      f.veils.push({ kind: "rift", x: 800, z: 0, r: 900, depth: 1 });
      f.points.push({ id: w.nextId++, name: "Drowned Relay", x: 800, z: 0, r: 500, owner: "rim", hold: -1 });
      navy(w, ["scout", "bomber", "bomber", "escort", "interceptor"], { x: -2600, z: 0 });
      // The scouts hold at the start until sent: riding along, they would see into the rift without being asked.
      for (const g of myWings(w)) if (g.role === "scout") g.order = { k: "patrol", x: -2600, z: 0 };
      // An ambush posted round the relay, far enough off that it fires from the dark: each waits at its post.
      rim(w, "cruiser", "Ember Tithe", 650, 600, { post: true });
      rim(w, "bulwark", "Deepwell", 1050, -550, { post: true });
      rim(w, "cruiser", "Unbowed", 1350, 250, { post: true });
      // Mines across the rift's mouth: only what sees into the rift can shoot them down.
      for (let i = 0; i < 9; i++) { const a = Math.PI * (0.6 + (i / 8) * 0.8); f.mines.push({ id: w.nextId++, side: "rim", x: 800 + dm.cos(a) * 650, z: dm.sin(a) * 650, dead: false }); }
      sensors(w);
      say(w, "navy", "Sensors", "The relay sits in a rift. If anything waits there, we can't see it from here.");
      return w;
    },
    plan: (w) => {
      const f = w.field!, fl = flagship(w)!;
      // The scouts ride ahead into the rift; the guns follow and go for whatever the scouts light up.
      const scouts = myWings(w).find((g) => g.role === "scout");
      if (scouts && (scouts.order.k !== "patrol" || scouts.order.x !== 650)) scouts.order = { k: "patrol", x: 650, z: 0 };
      const seen = rimShips(w).find((s) => f.sees.navy.has(s.id));
      if (seen) { strike(w, "torpedo-run", seen); if (fl.order.k !== "engage" || fl.order.target !== seen.id) fl.order = { k: "engage", target: seen.id, broadside: true }; }
      else if (w.t > 12 && fl.order.k !== "move") fl.order = { k: "move", x: 800, z: 0 };
    },
  },
  {
    id: "hold-the-lane", name: "Hold the Lane", stars: 4,
    teaches: "Their help comes through the lane. Park the Anchor interdictor on it (Shift+G) and it drops out dazed, shields down.",
    build: (seed) => {
      const w = level(seed, 360, "loss", "The Liberation holds the system. We pull back.");
      navy(w, ["interceptor", "bomber", "bomber", "escort"], undefined, 0.5);
      const fr = addShip(w, "navy", "frigate", "Anchor", far(w, -1250), far(w, 320), 0, false);
      fr.order = { k: "hold" };
      w.lane = { x: far(w, -100), z: far(w, 1250) };
      rim(w, "corvette", "Free Wind", 700, -200, { wings: ["interceptor"] });
      w.waves = [
        { at: 45, done: false, ships: [{ kind: "cruiser", wings: ["bomber"] }, { kind: "cruiser", wings: ["escort"] }, { kind: "cruiser", wings: ["bomber"] }] },
        { at: 110, done: false, ships: [{ kind: "carrier", wings: ["bomber", "interceptor"] }, { kind: "cruiser", wings: ["bomber"] }, { kind: "cruiser", wings: ["bomber"] }] },
      ];
      say(w, "navy", "Sensors", "The lane to the south is warm. Two waves inbound, the first in forty-five seconds.");
      return w;
    },
    plan: (w) => {
      const fr = w.ships.find((s) => s.kind === "frigate" && !s.dead);
      if (fr && fr.order.k !== "lane") fr.order = { k: "lane" };
      const fl = flagship(w)!;
      // The guns on the nearest; the bombers on whatever the interdictor has dragged out dazed, shields down.
      const byNear = rimShips(w).sort((a, b) => dm.hypot(a.x - fl.x, a.z - fl.z) - dm.hypot(b.x - fl.x, b.z - fl.z));
      const near = byNear[0];
      if (near && fl.order.k !== "engage") fl.order = { k: "engage", target: near.id, broadside: true };
      const dazed = rimShips(w).find((s) => s.stunUntil > w.t);
      if (dazed && bombersFree(w)) runPlay(w, "torpedo-run", myWings(w), dazed.id);
      else strike(w, "torpedo-run", near);
    },
  },
  {
    id: "guns-or-land", name: "Guns or Land", stars: 4,
    teaches: "Guns on the land are guns not on ships. You can't sink them all in time: rake the base (V) and burn it.",
    build: (seed) => {
      const w = level(seed, 200, "loss", "The lane opens and the base is reinforced. Too late.", { name: "Corvel", x: 1400, z: 0, r: 420, base: 1700 });
      w.rimTemper = "pragmatist";
      navy(w, ["escort", "escort", "interceptor"]);
      rim(w, "bulwark", "Tidewall", 900, -700, { auto: false, wings: ["escort"] });
      rim(w, "bulwark", "Deepwell", 1000, 800, { auto: false });
      rim(w, "cruiser", "Stonebreak", 1900, 300, { auto: false });
      say(w, "navy", "Tactical", "Two bulwarks and a cruiser. Their shields would outlast our clock. The base under them would not.");
      return w;
    },
    plan: (w) => {
      const fl = flagship(w)!;
      if (fl.order.k !== "rake") fl.order = { k: "rake" };
      if (Math.round(w.t * 10) % 50 === 0) runPlay(w, rimAir(w) ? "hunt" : "screen", myWings(w));
    },
  },
  {
    id: "last-stand", name: "Last Stand", stars: 5,
    teaches: "No way out: break their gun line before it breaks you. Broadside (B) the nearest cruiser and torpedo-run (Z) it, one at a time.",
    build: (seed) => {
      const w = level(seed, 180, "win", "The relief fleet is out of hyperspace. You held.");
      navy(w, ["escort", "escort", "bomber", "bomber"], undefined, 0.7);
      const a = rim(w, "carrier", "Hearthfire", 1300, 500, { auto: false, reserve: 8 }), b = rim(w, "carrier", "Open Hand", 1300, -500, { auto: false, reserve: 8 });
      // Bomber waves at the flagship, two flights at a time, and two cruisers closing to gun range.
      [5, 35, 65, 95, 125].forEach((at, i) => [a, b].forEach((c, j) => {
        const g = addWing(w, c, "bomber", nextCall(w, "rim"), 5, at + j * 3 + i);
        g.order = { k: "attack", target: w.flagship, targetIs: "ship" };
        g.push = "allin";
      }));
      rim(w, "cruiser", "Unbowed", 1100, 350);
      rim(w, "cruiser", "Kindred", 1150, -350);
      rim(w, "cruiser", "Stonebreak", 1300, 0);
      say(w, "navy", "Helm", "Drive's gone. Relief is three minutes out. Everything they have is coming at us.");
      return w;
    },
    plan: (w) => {
      const fl = flagship(w)!;
      // The nearest cruiser, side-on; when it breaks, the next.
      const guns = rimShips(w).filter((s) => s.kind === "cruiser").sort((a, b) => dm.hypot(a.x - fl.x, a.z - fl.z) - dm.hypot(b.x - fl.x, b.z - fl.z))[0];
      if (guns && (fl.order.k !== "engage" || fl.order.target !== guns.id)) fl.order = { k: "engage", target: guns.id, broadside: true };
      strike(w, "torpedo-run", guns);
    },
  },
];

export const levelById = (id: string) => LEVELS.find((l) => l.id === id);

/** The lessons after Hold the Deck run on the hunt's rules (#6901); the ones before it launch at the start. */
const HELD_FROM = LEVELS.findIndex((l) => l.id === "hold-the-deck");

/** A level's world, with its lesson said on the comms as it starts. */
export function startLevel(l: Level, seed: number): World {
  const built = l.build(seed);
  const w = waitForCrossing(LEVELS.indexOf(l) > HELD_FROM ? holdDeck(built) : built);
  say(w, "navy", "Lesson", l.teaches);
  return w;
}

/** On the big map a crossing takes longer: every clock a level sets (its limit, a jump spool, a wave) waits the extra
 *  seconds a bomber needs to cross from your destroyer to the farthest Lumidian hull. A hunt (something spooling)
 *  waits for three crossings, so a strike, the trip home to rearm and a second strike fit as they did. Each wave
 *  after the first (they come at ships, which keep their timing) waits for one more trip there and back. So each lesson keeps the timing it was built round, after
 *  the trips. */
function waitForCrossing(w: World): World {
  const fl = flagship(w);
  if (!fl || w.scale === SMALL) return w;
  const d = Math.max(0, ...rimShips(w).map((s) => dm.hypot(s.x - fl.x, s.z - fl.z)));
  const late = Math.round((d / CRAFT.bomber.speed) * (1 / w.scale.craft - 1 / w.scale.spread));
  const trips = Math.max(w.ships.some((s) => s.core?.spool) ? 3 : 1, w.waves.length * 2 - 1);
  w.limit += late * trips;
  for (const s of w.ships) if (s.core?.spool) s.core.spool += late * trips;
  w.waves.forEach((v, i) => (v.at += late * 2 * i));
  return w;
}

