// Tools of the road (#8425; content/story.json "tools"): what someone on the road hands you, and the one thing each does.
// Wren's lamp, after her First Lamp: after dark it lights the ground round you, the wild ones come less close, and off
// the lit paths it shows the Lamplighters' marks, which point back to them. The canoe, after the Portage: deep water you
// walk into you paddle over. Neither has a key: the lamp lights at dusk, the canoe is under you in deep water. Which you
// have been handed is the save's (`journey.tools`). No three.js, no DOM: tools-view.ts draws them.
import { arr, obj, oneOf, str } from "@rustybuns/util/guard";
import { TOOLS, type Journey, type Tool } from "../journey.ts";
import { eveningOf, over } from "./evenings.ts";
import { MEET_R, NIGHT_MEET_R } from "./world.ts";
import raw from "../../content/tools.json";

export const TOOLBOX = obj({
  /** `won` is what you say as it is handed to you: its first sentence out loud, all of it in the Journal. */
  tools: arr(obj({ id: oneOf(TOOLS), icon: str(24), name: str(40), won: str(300) }), 8, { min: TOOLS.length }),
  /** The first marks you see by the lamp. */ marks: str(300),
})(raw);

/** What the journey has done to be handed each one. */
const EARNED: Record<Tool, (j: Journey) => boolean> = {
  lamp: (j) => !!j.factions?.done.includes("lamplighters.1"),
  canoe: (j) => { const e = eveningOf("portage"); return !!e && over(j, e); },
};
export const has = (j: Pick<Journey, "tools"> | null, t: Tool) => !!j?.tools?.includes(t);
/** The next tool you have earned and not been handed yet (a save from before the tools gets its own here too), now yours. */
export function handed(j: Journey) {
  const t = TOOLBOX.tools.find((q) => !has(j, q.id) && EARNED[q.id](j));
  if (t) j.tools = [...(j.tools ?? []), t.id];
  return t;
}

/** How near a wild one comes at you after dark by lamplight: they keep back a little, never as far as by day. */
export const LAMP_MEET_R = (MEET_R + NIGHT_MEET_R) / 2;
/** How far the lamp shows a mark, and how far apart they are (metres). */
export const LAMP_R = 15, MARK_STEP = 2.6;
export interface Mark { x: number; z: number; /** The way it points: 0 is +x. */ yaw: number }
/** The marks near you on the straight line from the nearest lit ground `to`, each a whole number of steps from it, so they stay put as you walk along it. */
export function marksTo(me: { x: number; z: number }, to: { x: number; z: number }): Mark[] {
  const dx = me.x - to.x, dz = me.z - to.z, d = Math.hypot(dx, dz), out: Mark[] = [];
  if (d < MARK_STEP) return out;
  for (let k = Math.max(1, Math.ceil((d - LAMP_R * 1.5) / MARK_STEP)); k * MARK_STEP < d + LAMP_R; k++) out.push({ x: to.x + (dx / d) * k * MARK_STEP, z: to.z + (dz / d) * k * MARK_STEP, yaw: Math.atan2(-dz, -dx) });
  return out;
}

/** Whether the canoe is under you: water deep enough to float it (a little less once you are in it), and slow: `fall` is how much its level changes over the next two metres. */
export const floats = (afloat: boolean, depth: number, fall: number) => depth > (afloat ? 0.2 : 0.35) && fall < 0.3;
