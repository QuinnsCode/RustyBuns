// Every staged film, by the story scene that plays it (scenes/<id>.json lists the asset `set.war`).
import type { Staging } from "../staging.ts";
import { alkatra } from "./alkatra.ts";
import { armada } from "./armada.ts";
import { breath } from "./breath.ts";
import { byrne } from "./byrne.ts";
import { corvanth } from "./corvanth.ts";
import { crossfire } from "./crossfire.ts";
import { datrino } from "./datrino.ts";
import { deadWater } from "./dead-water.ts";
import { everything } from "./everything.ts";
import { flag } from "./flag.ts";
import * as chase from "./chase.ts";
import { drill, scramble } from "./launches.ts";
import { lost } from "./lost.ts";
import { longRun } from "./long-run.ts";
import { corner, morrow } from "./morrow.ts";

/** The set piece on now, by its id: one at a time (src/cinema/setpiece.ts makes them mid-battle). */
let live: { id: string; staging: Staging } | null = null;
export const putLive = (id: string, staging: Staging) => { live = { id, staging }; };
/** The staging a scene plays: a film, or the set piece on now. */
export const filmFor = (id: string): Staging | undefined => (live?.id === id ? live.staging : FILMS[id]);

export const FILMS: { readonly [scene: string]: Staging } = {
  "last-breath-1": morrow,
  "last-breath-2": corner,
  "last-breath-3": flag,
  "last-breath-4": everything,
  "last-breath-5": breath,
  "the-long-run": longRun,
  alkatra, byrne, corvanth, datrino,
  "dead-water": deadWater,
  "the-crossfire": crossfire,
  "our-end": lost,
  "the-armada": armada,
  "launch-duskwing": drill,
  "launch-liberation": scramble,
  "sovereign-arrives": chase.arrival,
  "lines-meet": chase.linesMeet,
  "their-wave": chase.theirWave,
  "launch-reveal": chase.launch,
  "drive-kill": chase.driveKill,
  "cornered-cat": chase.corneredCat,
  "jump-out": chase.jumpOut,
  "the-pass": chase.pass,
  "last-stand": chase.lastStand,
  "their-last": chase.theirLast,
  "aftermath-won": chase.won,
  "aftermath-costly": chase.costly,
  "aftermath-lost": chase.lost,
};
