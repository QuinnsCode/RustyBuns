// The page's side of the Blood physics (blood/sim.blood, built to src/sim.wasm): one Muck in the module's memory, its
// fields written and read by offset, in the order the struct declares them.
export const MOST = 192;
/** How wide a soft square is beside its height (`r` is half the height). The same number as in sim.blood. */
export const WIDE = 2.7;
const HEAD = 2 * 4, FLOATS = 4, EACH = 10, BYTES = HEAD + (FLOATS + MOST * EACH) * 8;

export interface Sim {
  size(w: number, top: number, floor: number, stir: number): void;
  birth(slot: number, x: number, y: number): void;
  /** Where card `slot` wants to be, and how big. */
  want(slot: number, x: number, y: number, r: number): void;
  gone(slot: number): void;
  /** Carries it along, whatever else it is doing. */
  carry(slot: number, dx: number): void;
  /** Throws it, in pixels a second. */
  kick(slot: number, vx: number, vy: number): void;
  step(): void;
  at(slot: number): { x: number; y: number; r: number };
}

export async function loadSim(wasm: BufferSource): Promise<Sim> {
  const { exports } = await WebAssembly.instantiate(await WebAssembly.compile(wasm));
  const memory = exports.memory;
  if (!(memory instanceof WebAssembly.Memory)) throw new Error("sim.wasm: no memory");
  const call = (name: string, ...args: number[]): unknown => {
    const f = exports[name];
    if (typeof f !== "function") throw new Error(`sim.wasm: no ${name}`);
    return f(...args);
  };
  call("__wasm_call_ctors");
  const at = Number(call("blood_alloc", BYTES, 16)) >>> 0;
  if (!at) throw new Error("sim.wasm: out of memory");
  call("muck_new", at, 1);
  const f = () => new Float64Array(memory.buffer, at + HEAD, FLOATS + MOST * EACH), o = (slot: number) => FLOATS + slot * EACH;
  return {
    size: (w, top, floor, stir) => f().set([w, top, floor, stir]),
    birth: (slot, x, y) => { call("muck_birth", at, 1, slot, x, y); },
    want: (slot, x, y, r) => f().set([x, y, r], o(slot) + 5),
    gone: (slot) => { f()[o(slot) + 4] = 0; },
    carry: (slot, dx) => { f()[o(slot)]! += dx; },
    kick: (slot, vx, vy) => { const m = f(), i = o(slot); m[i + 2]! += vx; m[i + 3]! += vy; },
    step: () => { call("muck_step", at, 1); },
    at: (slot) => { const m = f(), i = o(slot); return { x: m[i]!, y: m[i + 1]!, r: m[i + 4]! }; },
  };
}
