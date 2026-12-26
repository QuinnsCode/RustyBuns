// The page's side of the Blood sim (blood/sim.blood, built to src/sim.wasm). All the rules are over there: this makes a
// World in the module's memory, ticks it, and reads it back by offset, in the order `World` declares its fields.

export const SIZE = 120, HZ = 60, DAWN = 5400, REACH = 5.5;
export const PHASES = ["playing", "won", "dawn", "dark"] as const;
export const KNOCK = 1, LIT = 2, BELL = 4, OVER = 8;

/** What the player asks of one tick: nothing, a direction, or a place to head for. */
export type Input = { how: "none" } | { how: "way" | "to"; x: number; y: number };
export interface Night {
  tick: number; phase: (typeof PHASES)[number]; lit: number; knocks: number; events: number; bell: number;
  x: number; y: number; vx: number; vy: number; hx: number; hy: number; safe: number; sight: number;
  rocks: { x: number; y: number; r: number }[];
  buoys: { x: number; y: number; glow: number }[];
}
export interface Sim {
  start(seed: number): void;
  tick(input: Input): void;
  read(): Night;
  /** The World's raw bytes, for comparing two runs. */
  bytes(): Uint8Array;
}

const WORDS = 8, FLOATS = 10, ROCKS = 16, BUOYS = 5;
const BYTES = WORDS * 4 + (FLOATS + (ROCKS + BUOYS) * 3) * 8;
const HOW = { none: 0, way: 1, to: 2 } as const;

export async function loadSim(wasm: BufferSource): Promise<Sim> {
  const instance = await WebAssembly.instantiate(await WebAssembly.compile(wasm));
  const memory = instance.exports.memory;
  if (!(memory instanceof WebAssembly.Memory)) throw new Error("sim.wasm: no memory");
  const call = (name: string, ...args: number[]): unknown => {
    const f = instance.exports[name];
    if (typeof f !== "function") throw new Error(`sim.wasm: no ${name}`);
    return f(...args);
  };
  call("__wasm_call_ctors");
  const at = Number(call("blood_alloc", BYTES, 16)) >>> 0;
  if (!at) throw new Error("sim.wasm: out of memory");
  return {
    start: (seed) => { call("buoys_new", at, 1, seed); },
    tick: (i) => { call("buoys_tick", at, 1, HOW[i.how], i.how === "none" ? 0 : i.x, i.how === "none" ? 0 : i.y); },
    bytes: () => new Uint8Array(memory.buffer, at, BYTES).slice(),
    read() {
      const u = new Uint32Array(memory.buffer, at, WORDS), f = new Float64Array(memory.buffer, at + WORDS * 4, FLOATS + (ROCKS + BUOYS) * 3);
      const three = (i: number) => [f[FLOATS + i * 3]!, f[FLOATS + i * 3 + 1]!, f[FLOATS + i * 3 + 2]!] as const;
      return {
        tick: u[1]!, phase: PHASES[u[2]!]!, lit: u[3]!, knocks: u[4]!, events: u[5]!, bell: u[6]!,
        x: f[0]!, y: f[1]!, vx: f[2]!, vy: f[3]!, hx: f[4]!, hy: f[5]!, safe: f[6]!, sight: f[7]!,
        rocks: Array.from({ length: u[7]! }, (_, i) => { const [x, y, r] = three(i); return { x, y, r }; }),
        buoys: Array.from({ length: BUOYS }, (_, i) => { const [x, y, glow] = three(ROCKS + i); return { x, y, glow }; }),
      };
    },
  };
}
