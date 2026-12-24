// Gamepad reading and rebindable buttons, pure where it can be so a test reaches it without a page. A game lists its
// button actions with the standard-layout button each ships on, calls `poll` once a frame, and reads sticks and
// held/pressed actions off the result. Sticks have a radial dead zone; buttons rebind in the Controls dialog.
import { fieldsOf } from "./settings.ts";

export interface PadAction {
  id: string;
  label: string;
  /** Standard-layout button index it ships on (0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start, 10 L3, 11 R3, 12-15 d-pad). */
  button: number;
  /** The heading it sits under in the Controls dialog, as on a key `Action`. */
  group?: string;
}

/** Action id to the button it is bound to now; an action missing from it keeps its shipped button. */
export type PadBindings = Record<string, number>;

/** The makes of pad that keep a layout of their own: the same button number is printed differently on each, and sits differently in the hand. */
export const PAD_KINDS = ["xbox", "playstation", "switch", "other"] as const;
export type PadKind = (typeof PAD_KINDS)[number];
export const PAD_KIND_NAMES: Record<PadKind, string> = { xbox: "Xbox", playstation: "PlayStation", switch: "Switch", other: "Other" };
/** Which make a pad is, from the id the browser gives it (its name, or its maker's USB number). */
export function padKind(id = ""): PadKind {
  return /playstation|dualsense|dualshock|054c|^wireless controller/i.test(id) ? "playstation"
    : /nintendo|joy-?con|pro controller|057e/i.test(id) ? "switch"
    : /xbox|xinput|045e/i.test(id) ? "xbox" : "other";
}

const DPAD_NAMES = ["D-pad up", "D-pad down", "D-pad left", "D-pad right", "Home"];
const XBOX_NAMES = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "Back", "Start", "L3", "R3", ...DPAD_NAMES];
const BUTTON_NAMES: Record<PadKind, string[]> = {
  xbox: XBOX_NAMES, other: XBOX_NAMES,
  playstation: ["Cross", "Circle", "Square", "Triangle", "L1", "R1", "L2", "R2", "Create", "Options", "L3", "R3", ...DPAD_NAMES],
  switch: ["B", "A", "Y", "X", "L", "R", "ZL", "ZR", "Minus", "Plus", "Left stick", "Right stick", ...DPAD_NAMES],
};
export const buttonName = (i: number, kind: PadKind = "xbox"): string => BUTTON_NAMES[kind][i] ?? `Button ${i}`;

/** Each make's own layout. */
export type PadLayouts = Partial<Record<PadKind, PadBindings>>;
/** Whatever was stored (unknown) as layouts by make. One saved before makes had their own is every make's. */
export function parsePadLayouts(raw: unknown): PadLayouts {
  const whole = (v: unknown): PadBindings => Object.fromEntries([...fieldsOf(v)].filter((e): e is [string, number] => typeof e[1] === "number" && Number.isInteger(e[1])));
  const old = whole(raw), o = fieldsOf(raw), out: PadLayouts = {};
  for (const k of PAD_KINDS) {
    const own = Object.keys(old).length ? old : whole(o.get(k));
    if (Object.keys(own).length) out[k] = { ...own };
  }
  return out;
}

/** Stick position with a radial dead zone: inside it is 0, past it the reach rescales so the edge still hits 1. */
export function deadZone(x: number, y: number, zone = 0.15): { x: number; y: number } {
  const m = Math.hypot(x, y);
  if (!Number.isFinite(m) || m <= zone) return { x: 0, y: 0 };
  const k = Math.min(1, (m - zone) / (1 - zone)) / m;
  return { x: x * k, y: y * k };
}

/** Whatever was stored (unknown) down to bindings for known actions with no button twice; anything off is dropped. */
export function parsePadBindings(raw: unknown, actions: PadAction[]): PadBindings {
  const o = fieldsOf(raw);
  const out: PadBindings = {};
  for (const a of actions) {
    const v = o.get(a.id);
    if (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 32) out[a.id] = v;
  }
  // A stored clash: the later action goes back to its shipped button rather than share one.
  const taken = new Set<number>();
  for (const a of actions) {
    if (taken.has(out[a.id] ?? a.button)) delete out[a.id];
    taken.add(out[a.id] ?? a.button);
  }
  return out;
}

/** `reserved`: buttons the game reads for itself (Start for a menu, the d-pad for walking) that no action may take. */
export function createPadBindings(actions: PadAction[], stored: unknown = null, reserved: readonly number[] = []) {
  const load = (raw: unknown): Record<PadKind, PadBindings> => {
    const by = parsePadLayouts(raw), one = (k: PadKind) => {
      const now = parsePadBindings(by[k], actions);
      for (const [id, b] of Object.entries(now)) if (reserved.includes(b)) delete now[id];
      return now;
    };
    return { xbox: one("xbox"), playstation: one("playstation"), switch: one("switch"), other: one("other") };
  };
  let all = load(stored), kind: PadKind = "other";
  const get = (id: string, on: PadKind = kind): number => all[on][id] ?? actions.find((a) => a.id === id)?.button ?? -1;
  return {
    actions,
    /** The make being played on now; `createPad` sets it from the pad it reads. Everything below is about it unless told another. */
    kind: () => kind,
    use(k: PadKind) { kind = k; },
    get,
    isDefault: (id: string, on: PadKind = kind) => !(id in all[on]),
    /** Bind the action to this button; one another action holds is refused (the label of the holder comes back), and a reserved one with `with: ""`. */
    set(id: string, button: number, on: PadKind = kind): { ok: true } | { ok: false; with: string } {
      if (reserved.includes(button)) return { ok: false, with: "" };
      const other = actions.find((a) => a.id !== id && get(a.id, on) === button);
      if (other) return { ok: false, with: other.label };
      all = { ...all, [on]: { ...all[on], [id]: button } };
      return { ok: true };
    },
    resetOne(id: string, on: PadKind = kind) { const { [id]: _, ...rest } = all[on]; all = { ...all, [on]: rest }; },
    /** Every make back to the shipped buttons. */
    resetAll() { all = load(null); },
    /** Every make's layout at once (a profile): parsed as a save would be. */
    apply(next: PadLayouts) { all = load(next); },
    toJSON: (): PadLayouts => Object.fromEntries(PAD_KINDS.filter((k) => Object.keys(all[k]).length).map((k) => [k, { ...all[k] }])),
  };
}
export type PadBindingSet = ReturnType<typeof createPadBindings>;

/** What a pad reads as this frame. */
export interface PadState {
  connected: boolean;
  /** Left and right sticks, dead-zoned, y positive when pushed down (as the browser reports it). */
  left: { x: number; y: number };
  right: { x: number; y: number };
  /** Actions held now, and those that went down this frame. */
  held: Set<string>;
  pressed: Set<string>;
  /** Buttons that went down this frame, whatever they are bound to (the rebind dialog listens here). */
  raw: number[];
}

/** The slice of a browser Gamepad this reads, so a test can hand in a plain object. */
export interface PadSnapshot {
  id?: string; connected: boolean; axes: readonly number[]; buttons: readonly { pressed: boolean; value?: number }[];
  vibrationActuator?: { playEffect?: (type: "dual-rumble", p: { duration: number; strongMagnitude: number; weakMagnitude: number }) => Promise<unknown> } | null;
}

const browserPads = (): ArrayLike<PadSnapshot | null> => (typeof navigator !== "undefined" ? navigator.getGamepads?.() ?? [] : []);
/** The first pad plugged in, or null. */
export function firstPad(list: ArrayLike<PadSnapshot | null> = browserPads()): PadSnapshot | null {
  for (let i = 0; i < list.length; i++) if (list[i]?.connected) return list[i]!;
  return null;
}
/** Shake the pad: `strong` is the low motor, `weak` the buzz, 0 to 1. A pad that can't is left alone. The game checks its own Rumble setting first. */
export function rumble(strong: number, weak: number, ms: number, pad = firstPad()): void {
  const run = pad?.vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak });
  run?.catch(() => {}); // unplugged mid-shake
}

const empty = (): PadState => ({ connected: false, left: { x: 0, y: 0 }, right: { x: 0, y: 0 }, held: new Set(), pressed: new Set(), raw: [] });

/** Read the first connected pad once a frame, or the one in slot `index` (a couch game gives each seat its own). `zone` is the stick dead zone. */
export function createPad(binds: PadBindingSet, zone = 0.15, read: () => ArrayLike<PadSnapshot | null> = browserPads, index?: number) {
  let prev = new Set<number>();
  const first = (): PadSnapshot | null => {
    const list = read();
    return index === undefined ? firstPad(list) : list[index]?.connected ? list[index] : null;
  };
  return {
    binds,
    /** Whether a pad is there to read. */
    connected: (): boolean => first() !== null,
    /** The make of the pad that's there, or null with none. */
    make: (): PadKind | null => { const p = first(); return p && padKind(p.id); },
    /** Every button down right now, without touching `poll`'s memory of the last frame (the Controls dialog listens with this). */
    down(): number[] {
      const out: number[] = [];
      first()?.buttons.forEach((b, i) => { if (b.pressed || (b.value ?? 0) > 0.5) out.push(i); });
      return out;
    },
    poll(): PadState {
      const pad = first();
      if (!pad) { prev = new Set(); return empty(); }
      binds.use(padKind(pad.id));
      const down = new Set<number>();
      pad.buttons.forEach((b, i) => { if (b.pressed || (b.value ?? 0) > 0.5) down.add(i); });
      const s = empty();
      s.connected = true;
      s.left = deadZone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, zone);
      s.right = deadZone(pad.axes[2] ?? 0, pad.axes[3] ?? 0, zone);
      s.raw = [...down].filter((i) => !prev.has(i));
      for (const a of binds.actions) {
        const b = binds.get(a.id);
        if (down.has(b)) { s.held.add(a.id); if (!prev.has(b)) s.pressed.add(a.id); }
      }
      prev = down;
      return s;
    },
  };
}
export type Pad = ReturnType<typeof createPad>;

/** The game's pad bindings, restored from what this browser saved under the same `key` the cog uses. */
export function loadPad(key: string, actions: PadAction[], zone?: number, reserved: readonly number[] = []): Pad {
  let stored: unknown = null;
  try { stored = JSON.parse(localStorage.getItem(`${key}.pad`) ?? "null"); } catch {}
  return createPad(createPadBindings(actions, stored, reserved), zone);
}
