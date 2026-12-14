// Rails between the sequoias of the Mariposa Grove, down the grove's own hillside: bars threaded through
// two pairs of giants, a funbox in a clearing, and a fallen giant to jump. Everything follows the slope.
import { type ParkSpec, type Tree } from "./park.ts";
import { visitorArea } from "./visitor.ts";
import { boardwalk, bowl, fallenLog, flatBar, funbox, gap, handrail, kicker, quarterPipe, rollers, skyRail } from "./pieces.ts";

const E = Math.PI / 2;

// Sequoias at the scale of the giant board: wide enough that the bar between a pair reads as a needle.
const pair = (name: string, x: number, z: number): Tree[] => [-8, 8].map((dx) => ({ x: x + dx, z, r: 4.5, tall: 80, name }));

const giant = gap({ x: 50, z: 30 }, { name: "Fallen Giant", span: 30, h: 2.4, w: 8, landH: 1.8, landLen: 14, reach: 75, bonus: 800 });

const v = visitorArea({ x: 130, z: -50, yaw: 0 }, { center: "Grove Welcome Center", gap: "Welcome Center Gap", trail: "Grove Trail" });

export const mariposaGrove: ParkSpec = {
  id: "mariposa-grove",
  weather: "mist",
  name: "Mariposa Grove",
  blurb: "Skate the needle between the Faithful Couple and the Clothespin, and jump the fallen giant.",
  earthworks: { hillMin: 0.08 }, // little hill here, so even a gentle rise gets a cut
  zone: "mariposa-grove",
  fill: { lines: 8 },
  sites: [
    ...v.sites,
    { parts: [fallenLog({ x: 0, z: 60 }, { len: 18, r: 0.35 }), fallenLog({ x: 10, z: 100, yaw: Math.PI / 2 }, { len: 14, r: 0.35 })] },
    { parts: [rollers({ x: -40, z: 90 }, { w: 8, n: 5, period: 7, h: 0.8 })] },
    { parts: [handrail({ x: -80, z: 0 }, { len: 40, y: 0.3 })] },
    { parts: [funbox({ x: -80, z: 60 }, { w: 10, d: 24, h: 1.2, ramp: 7 })] },
    { parts: [handrail({ x: 50, z: -50 }, { len: 40, y: 0.3 }), flatBar({ x: 50, z: -5 }, { len: 14 })] },
    { parts: [giant.launch, giant.landing, fallenLog({ x: 50, z: 48, yaw: E }, { len: 28 / 1.5, r: 1.9, name: "fallen giant" })] },
    { parts: [quarterPipe({ x: 50, z: 100 }, { w: 14, d: 7, h: 3.6 }), kicker({ x: -80, z: 110 }, { w: 8, d: 8, h: 1.6 })] },
    { parts: [bowl({ x: -10, z: -60 }, { w: 30, d: 22, h: 2.4, deck: 3, name: "grove bowl" })] },
    // the grove's boardwalk between the named trees
    { parts: [boardwalk({ x: -40, z: 40, yaw: E }, { len: 36, rail: "both", name: "grove boardwalk" })] },
    // not possible: a bar on stilts that climbs away from the ground
    { parts: [skyRail({ x: -50, z: 140, yaw: E }, { len: 120, y: 1.6, y2: 18 })] },
  ],
  trees: [...pair("Faithful Couple", -80, 0), ...pair("Clothespin", 50, -50)],
  spawns: [
    { name: "grove road", x: -80, z: -60, yaw: 0 },
    { name: "clearing", x: 50, z: -90, yaw: 0 },
    { name: "sky rail", x: -125, z: 140, yaw: E },
    ...v.spawns,
  ],
  goals: [
    { kind: "score", target: 2500 },
    { kind: "gap", name: "Fallen Giant" },
    ...v.goals,
  ],
  pickups: [{ x: -80, z: -10, lift: 1.8 }, { x: -80, z: 12, lift: 1.8 }, { x: 50, z: -60, lift: 1.8 }, { x: 50, z: -40, lift: 1.8 }, { x: -80, z: 60, lift: 2 }],
};
