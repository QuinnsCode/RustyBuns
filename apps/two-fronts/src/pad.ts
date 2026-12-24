// The gamepad in a battle, and whether the game is paused. The menus and the map have their own reader
// (ui/pad-nav.ts, on @rustybuns/game-controls' createPadMenu); this one is the hero's hands.
import { buttonName, loadPad, rumble } from "@rustybuns/game-controls";
import { sharedLook } from "./settings.ts";

/** The pause menu holds a battle still while this is on: each battle loop checks it at the top of its frame. `handOver`: lets the AI finish the battle on screen. */
export const paused: { on: boolean; handOver: (() => void) | null } = { on: false, handOver: null };

export type PadMove = "fire" | "use" | "cover" | "strike" | "grenade" | "rewind" | "forward" | "back" | "hold" | "focus" | "boost" | "brake";
const START = 9;
/** One pad for both battles: the space fighter's boost and brake are the triggers' neighbours, never both on screen. */
export const battlePad = loadPad("two-fronts.controls", [
  { id: "fire", label: "Fire", button: 7 },
  { id: "use", label: "Vehicle or special", button: 0 },
  { id: "cover", label: "Take cover", button: 1 },
  { id: "strike", label: "Orbital strike", button: 3 },
  { id: "grenade", label: "Throw a grenade", button: 2 },
  { id: "rewind", label: "Rewind 3 s (practice)", button: 8 },
  { id: "forward", label: "Squad: forward", button: 12 },
  { id: "back", label: "Squad: fall back", button: 13 },
  { id: "hold", label: "Squad: hold", button: 14 },
  { id: "focus", label: "Squad: focus fire", button: 15 },
  { id: "boost", label: "Fighter: boost", button: 5 },
  { id: "brake", label: "Fighter: brake", button: 4 },
], undefined, [START]);

/** A button's name for the HUD: "RT", "A". */
export const padButton = (id: PadMove) => buttonName(battlePad.binds.get(id), battlePad.binds.kind());

/** Whether the pad was the last thing touched, so a hint names its buttons and not keys. */
export const onPad = () => "pad" in document.documentElement.dataset;

/** A shake of the pad, unless the Rumble setting is off. */
export function shake(strong: number, weak: number, ms: number) {
  const { rumble: on = true, rumbleLevel = 1 } = sharedLook().more;
  if (on !== false) rumble(strong * Number(rumbleLevel), weak * Number(rumbleLevel), ms);
}
/** A fight settled: a long low roll for a win, two short hard knocks for a loss. */
export function shakeResult(won: boolean) {
  if (won) return shake(0.5, 0.9, 320);
  shake(1, 0.2, 130);
  setTimeout(() => shake(1, 0.2, 130), 210);
}
