// Where things are in Fleet Commander's story scenes (scenes/*.json), with no DOM and no three.js, so `bun run scene
// check` and the tests ask the same questions the page does. Metres, y up. Each set sits near the origin: a scene
// only builds the assets it lists. A moving anchor starts from a cue, so the scene file owns the timing.
//
// A new anchor or cue is a line here; a new asset id is a line in assets.json.
import type { Place, SceneStage } from "@rustybuns/util/lab/shotlist";
import { smoothstep } from "@rustybuns/util";
import ASSETS from "./assets.json";
import { clipsOf } from "./clips.ts";
import { faults, wardrobe } from "./wardrobe.ts";
import { filmFor } from "../cinema/films/index.ts";
import { launched } from "../cinema/launch.ts";
import { along, poseOf } from "../cinema/staging.ts";

const at = (x: number, y: number, z: number) => ({ x, y, z });
/** From `a` to `b` over `seconds` of the world, once `cue` fires. */
const move = (cue: string, seconds: number, a: [number, number, number], b: [number, number, number], ease = smoothstep): Place => (_t, since) => {
  const k = ease(since(cue) / seconds);
  return at(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
};

export const ANCHORS: { [name: string]: Place } = {
  "war.origin": at(0, 0, 0),
  // The bridge: the door at +z, the holo table and the Commander behind it at -z.
  "bridge.floor": at(0, 0, 0),
  "bridge.door": at(0, 1.7, 11),
  "bridge.table": at(0, 0, -6),
  "bridge.commander": at(0, 0, -7.4),
  "bridge.hands": (_t, since) => {
    const s = since("hands.move");
    return at(0.35 * Math.sin(s * 1.9), 1.12, -6.6 + 0.12 * Math.sin(s * 3.1));
  },
  // The hail: the ring on the deck, the captain standing in it.
  "hail.ring": at(0, 0, -2.6),
  "hail.captain": at(0, 0.1, -2.6),
  // The bridge at its orders: an officer in each pit down the sides, a console in front of each, the Commander behind
  // the table. Tactical and sensors nearest the table, helm and comms toward the door.
  "pit.tactical": at(-3.2, 0, -3),
  "pit.sensors": at(3.2, 0, -3),
  "pit.helm": at(-3.2, 0, 2),
  "pit.comms": at(3.2, 0, 2),
  "pit.tactical.screen": at(-3.2, 0, -4.1),
  "pit.sensors.screen": at(3.2, 0, -4.1),
  "pit.helm.screen": at(-3.2, 0, 0.9),
  "pit.comms.screen": at(3.2, 0, 0.9),
  // The story by system: the flag captain at the Commander's right hand by the table, and you at the table's other side
  // while Fleet Admiral Brann has the Commander's place.
  "bridge.flag": at(1.5, 0, -5.2),
  "bridge.aside": at(-1.5, 0, -5.2),
  // The same two places, turned to whoever stands behind the table.
  "bridge.flag.turned": at(1.5, 0, -5.2),
  "bridge.aside.turned": at(-1.5, 0, -5.2),

  // The Director's audience on the flag bridge: the dais at the far end.
  "audience.floor": at(0, 0, -6),
  "audience.director": at(0, 1, -22),
  "audience.commander": move("walk.go", 7, [0, 0, -4], [0, 0, -14]),

  // Your career (CAREER in src/names.ts). The drill lesson in the hangar: the Chief at the deck's middle, you facing her.
  "drill.floor": at(0, 0, -20),
  "drill.instructor": at(0, 0, -8),
  "drill.recruit": at(0, 0, -5.6),
  // A fighter parked on the deck, nose to the doors (a scene that lists "prop.fighter" moves it with a clip).
  "hangar.pad": at(6.6, 0, -26),
  // (A walk covers no more than 1.4 m a second on average, or whoever it is breaks into a run.)
  // The leapfrog on the bridge: you walk in from the door, and your old drill instructor waits by the table.
  "leap.you": move("walk.go", 5, [0, 0, 4.4], [0, 0, -2.4]),
  "leap.instructor": at(1.3, 0, -4),
  // Blackwing on the flag bridge: the admiral on the dais, you one step below.
  "wing.admiral": at(0, 1, -22),
  "wing.you": at(0, 0, -18.6),

  // The Core: the Director on the flag bridge, and you.
  "arrival.director": at(0, 1, -22),
  "arrival.commander": at(0, 0, -11),
};

/** Which way whoever stands at an anchor faces, radians round from +z (0, toward the door, when it isn't here). */
export const FACING: { [anchor: string]: number } = {
  "pit.tactical": Math.PI, "pit.sensors": Math.PI, "pit.helm": Math.PI, "pit.comms": Math.PI,
  "drill.recruit": Math.PI, "wing.you": Math.PI, "arrival.commander": Math.PI, "audience.commander": Math.PI,
  "bridge.flag": -0.6, "bridge.aside": 0.6, "bridge.flag.turned": -2.54, "bridge.aside.turned": 2.54, "leap.instructor": -0.2,
};

export const CUES = ["hands.move", "hail.open", "ghost.replay", "walk.go"] as const;

/** `war.<film>.<actor or flight>`: where a staged film's ship or wing is (src/cinema/films). */
function filmed(name: string): Place | undefined {
  const [, film = "", who] = /^war\.([a-z0-9-]+)\.([a-z0-9-]+)$/.exec(name) ?? [], s = filmFor(film);
  const actor = s?.actors.find((a) => a.id === who), flight = s?.flights?.find((f) => f.id === who);
  if (actor) return (t) => { const p = poseOf(actor, t); return at(p.x, p.y, p.z); };
  if (flight) return (t) => at(...along(flight.path, t));
  const launch = s?.launches?.find((l) => l.id === who), ship = s?.actors.find((a) => a.id === launch?.from);
  // A launch is where its first craft is.
  if (launch && ship) return (t) => at(...(launched(launch, ship, 0, t)?.at ?? [ship.at[0], ship.at[1], ship.at[2]]));
  const pod = s?.pods?.find((p) => p.id === who);
  if (pod) return (t) => at(pod.at[0] + pod.vel[0] * t, pod.at[1] + pod.vel[1] * t, pod.at[2] + pod.vel[2] * t);
  return undefined;
}

export const STORY: SceneStage = {
  resolve: (name) => (Object.hasOwn(ANCHORS, name) ? ANCHORS[name] : filmed(name)),
  assets: Object.keys(ASSETS),
  cues: CUES,
  clips: clipsOf,
  faults: () => faults(wardrobe),
};
