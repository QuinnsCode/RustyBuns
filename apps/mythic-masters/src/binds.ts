// Every key the game reads, as rebindable actions. The game asks for actions by id ("light", "jump"), never for a
// key: `actionOf` turns the key (or mouse button) really pressed into the id of the action it is bound to.
//
// The shipped layout is a laptop's: no mouse needed. The left hand moves (W and S walk, A and D turn, Q and E sidestep, Space jump, Shift dash) and the
// right hand fights from the home row, the way a platform fighter plays on a keyboard: J attack, K strong, L special,
// ; guard, with U ultimate and I big above (the heavy ranged move: hold it to charge, or to keep a stream on). Direction does the rest (jump held + strong is the launcher, guard
// in the air drops). A click and a right click are attack and strong too, so a mouse works without a preset.
import { type Action, type Bindings, keyName, loadBindings, parseBindings, parseBook } from "@rustybuns/game-controls";

export const KEY = "mythic-masters.controls";

// In the order the Settings dialog lists them, under a heading per group: moving (the fight and the world alike),
// fighting, and the open world.
const MOVE = "Moving", FIGHT = "Fighting", WORLD = "Open world";
export const ACTIONS: Action[] = [
  { id: "forward", label: "Move forward", keys: ["KeyW", "ArrowUp"] }, { id: "back", label: "Move back", keys: ["KeyS", "ArrowDown"] },
  { id: "turnLeft", label: "Turn left (fight: move left)", keys: ["KeyA", "ArrowLeft"] }, { id: "turnRight", label: "Turn right (fight: move right)", keys: ["KeyD", "ArrowRight"] },
  { id: "left", label: "Sidestep left", keys: ["KeyQ"] }, { id: "right", label: "Sidestep right", keys: ["KeyE"] },
  { id: "jump", label: "Jump / fly up (tap: short hop)", keys: ["Space"] },
  { id: "dash", label: "Dash (world: run)", keys: ["ShiftLeft", "ShiftRight"] },
  { id: "light", label: "Attack", keys: ["KeyJ", "MouseLeft"], group: FIGHT },
  { id: "heavy", label: "Strong (hold: a bigger slam; jump held: launcher)", keys: ["KeyK", "MouseRight"], group: FIGHT },
  { id: "special", label: "Special", keys: ["KeyL"], group: FIGHT },
  { id: "guard", label: "Guard (in the air: drop, or dive)", keys: ["Semicolon"], group: FIGHT },
  { id: "ultimate", label: "Ultimate", keys: ["KeyU"], group: FIGHT },
  { id: "big", label: "Big (hold: charge it, or keep a stream on)", keys: ["KeyI"], group: FIGHT },
  { id: "bind", label: "Bind a worn-down wild one", keys: ["KeyB"], group: FIGHT },
  { id: "lookBack", label: "Look behind you (hold)", keys: ["KeyG"], group: WORLD },
  { id: "map", label: "World map", keys: ["KeyM"], group: WORLD },
  { id: "journal", label: "The Compendium", keys: ["Tab"], group: WORLD },
].map((a) => ({ group: MOVE, ...a }));

/** Turning and stepping swapped keys: these four are what they shipped on before. */
const BEFORE: Bindings = { left: ["KeyA"], right: ["KeyD"], turnLeft: ["KeyQ", "ArrowLeft"], turnRight: ["KeyE", "ArrowRight"] };
/** Keys saved before the swap. A player who had moved any of the four, or put something else on their keys, keeps the
 *  layout they made, whole; anyone else gets the new one. */
export function carry(raw: unknown): Bindings {
  const was = parseBindings(raw, ACTIONS.map((a) => ({ ...a, keys: BEFORE[a.id] ?? a.keys })));
  const own = Object.keys(was).some((id) => id in BEFORE) || Object.values(was).flat().some((c) => Object.values(BEFORE).flat().includes(c));
  return own ? { ...BEFORE, ...was } : was;
}
/** Once per browser: the keys in play and every profile's, carried over the swap. */
function carrySaved() {
  try {
    if (localStorage.getItem(`${KEY}.swapped`)) return;
    const keys = localStorage.getItem(`${KEY}.keys`), book = localStorage.getItem(`${KEY}.profiles`);
    if (keys) localStorage.setItem(`${KEY}.keys`, JSON.stringify(carry(JSON.parse(keys))));
    if (book) { const b = parseBook(JSON.parse(book)); localStorage.setItem(`${KEY}.profiles`, JSON.stringify({ ...b, slots: b.slots.map((p) => p && { ...p, keys: carry(p.keys) }) })); }
    localStorage.setItem(`${KEY}.swapped`, "1");
  } catch { /* no storage, or an unreadable save: loadBindings falls back to the shipped keys */ }
}
carrySaved();
export const keymap = loadBindings(KEY, ACTIONS);

/** A fight has no camera to turn, so there the turning keys walk sideways as the sidestep keys do. */
export function fightKeys(held: ReadonlySet<string>): Set<string> {
  const out = new Set(held);
  if (held.has("turnLeft")) out.add("left");
  if (held.has("turnRight")) out.add("right");
  return out;
}

/** The id of the action `code` is bound to now, or "" for a key the game doesn't use. */
export const actionOf = (code: string): string => ACTIONS.find((a) => keymap.get(a.id).includes(code))?.id ?? "";

/** Whole layouts, one click each in Settings. Only what differs from the shipped (laptop) layout is listed. */
export const PRESETS: { id: string; label: string; hint: string; keys: Bindings }[] = [
  { id: "laptop", label: "Laptop", hint: "W and S walk, A and D turn, Q and E sidestep, the right hand fights from J K L ;", keys: {} },
  {
    id: "mouse", label: "Mouse", hint: "W and S walk, A and D turn, Z and X sidestep, click attacks, right click is strong, the rest sits by the left hand",
    keys: { special: ["KeyE"], guard: ["KeyQ"], ultimate: ["KeyR"], big: ["KeyF"], light: ["MouseLeft"], heavy: ["MouseRight"], left: ["KeyZ"], right: ["KeyX"] },
  },
  {
    id: "arrows", label: "Arrows", hint: "the arrow keys walk and turn, Q and E sidestep, the left hand fights from Z X C V",
    keys: {
      forward: ["ArrowUp"], back: ["ArrowDown"], turnLeft: ["ArrowLeft"], turnRight: ["ArrowRight"],
      light: ["KeyZ", "MouseLeft"], heavy: ["KeyX", "MouseRight"], special: ["KeyC"], guard: ["KeyV"], ultimate: ["KeyS"], big: ["KeyD"],
    },
  },
];

/** The four keys under the left hand, as they're drawn together: what walks you in a fight. */
export const WALK = ["forward", "turnLeft", "back", "turnRight"];
/** The few keys the on-screen card shows where you are (moving only; every other key is in Settings), from the bindings as they are now. */
/** `hunt` is a world fight: the fight's keys plus the ink, since a beast you can bind is one you walked into. */
export function moveKeys(where: "fight" | "hunt" | "world", get: (id: string) => string[] = keymap.get): { keys: string; does: string }[] {
  const first = (id: string) => keyName(get(id)[0] ?? "") || "?";
  const walk = WALK.map(first).join("");
  const fight = [{ keys: walk, does: "Move" }, { keys: first("jump"), does: "Jump" }, { keys: first("dash"), does: "Dash" }];
  return where === "fight" ? fight
    : where === "hunt" ? [...fight, { keys: first("bind"), does: "Bind" }]
    : [["forward", "back", "Walk"], ["turnLeft", "turnRight", "Turn"], ["left", "right", "Sidestep"]].map(([a, b, does]) => ({ keys: `${first(a!)} ${first(b!)}`, does: does! })).concat({ keys: first("dash"), does: "Run" });
}
