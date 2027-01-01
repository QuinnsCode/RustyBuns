// Moving what's been added to a room (addables.ts), as pure steps on the list everyone shares: where a thing may stand,
// a turn, a lift, and a copy beside it. arrange.ts is the hands (the pointer, the bar); main.ts sends the edit.
import { clamp } from "@rustybuns/util";
import { tooMuch, type Added } from "./addables.ts";
import { footWidth } from "./added-solids.ts";

/** The room a thing stays inside, metres, and how high it may be lifted. */
export interface Bounds { w: number; d: number; up: number }
/** Where a thing stands: its place on the floor, the way it faces and how far it's lifted. */
export interface Pose { at: [number, number]; yaw: number; y: number }

/** A thing's middle stays this far in from the outside walls, metres. */
const EDGE = 0.3;
const EIGHTH = Math.PI / 4;
const mm = (v: number) => Math.round(v * 1000) / 1000;

export const poseOf = (a: Added): Pose => ({ at: [a.at[0], a.at[1]], yaw: a.yaw, y: a.y ?? 0 });
export const samePose = (a: Pose, b: Pose) => a.at[0] === b.at[0] && a.at[1] === b.at[1] && a.yaw === b.yaw && a.y === b.y;

/** The nearest pose the room allows: off the outside walls, turned within half a turn either way (so turning for ever
 *  stays inside what the edit takes), and on the floor when it's all but there. */
export function settle(p: Pose, b: Bounds): Pose {
  const hw = Math.max(0, b.w / 2 - EDGE), hd = Math.max(0, b.d / 2 - EDGE), y = clamp(p.y, 0, b.up);
  return { at: [mm(clamp(p.at[0], -hw, hw)), mm(clamp(p.at[1], -hd, hd))], yaw: mm(Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw))), y: y < 0.05 ? 0 : mm(y) };
}

/** The next eighth of a turn round from here. */
export const nextTurn = (yaw: number) => (Math.floor(yaw / EIGHTH + 0.01) + 1) * EIGHTH;

/** The list with one thing stood as `p`; a thing on the floor carries no height. */
export const posed = (list: readonly Added[], key: string, p: Pose): Added[] => list.map((a) => {
  if (a.key !== key) return a;
  const { y: _, ...rest } = a;
  return { ...rest, at: p.at, yaw: p.yaw, ...(p.y ? { y: p.y } : {}) };
});

/** A copy of `key` beside it, facing the same way: the first clear place along its row that's in the room, or why not. */
export function copied(list: readonly Added[], key: string, fresh: string, b: Bounds): { list: Added[]; copy: Added } | { why: string } {
  const a = list.find((x) => x.key === key);
  if (!a) return { why: "That isn't in the room" };
  const full = tooMuch([...list, { ...a, key: fresh }]);
  if (full) return { why: full };
  const step = footWidth(a) + 0.1;
  const row = [1, -1, 2, -2, 3, -3, 4, -4].map((n): [number, number] => [a.at[0] + n * step * Math.cos(a.yaw), a.at[1] - n * step * Math.sin(a.yaw)]);
  const inRoom = ([x, z]: [number, number]) => Math.abs(x) <= b.w / 2 - EDGE && Math.abs(z) <= b.d / 2 - EDGE;
  const clear = ([x, z]: [number, number]) => list.every((o) => Math.hypot(o.at[0] - x, o.at[1] - z) > step * 0.7);
  const at = row.find((s) => inRoom(s) && clear(s)) ?? row.find(inRoom) ?? a.at;
  const copy: Added = { ...a, key: fresh, at: settle({ ...poseOf(a), at: [at[0]!, at[1]!] }, b).at };
  return { list: [...list, copy], copy };
}

/** One thing as one of your edits found it and left it: no `was`, you put it in; no `now`, you took it out. */
export interface Step { key: string; was?: Added; now?: Added }
/** An added thing in one spelling, whichever order its fields came in. */
const spelled = (a: Added | undefined) => (a ? JSON.stringify(Object.entries(a).filter(([, v]) => v !== undefined).sort(([x], [y]) => (x < y ? -1 : 1))) : "");
/** What an edit from `before` to `after` changed, thing by thing. */
export function stepsOf(before: readonly Added[], after: readonly Added[]): Step[] {
  const was = new Map(before.map((a) => [a.key, a])), now = new Map(after.map((a) => [a.key, a]));
  return [...new Set([...was.keys(), ...now.keys()])].flatMap((key) => (spelled(was.get(key)) === spelled(now.get(key)) ? [] : [{ key, was: was.get(key), now: now.get(key) }]));
}
/** The list with `steps` taken back. A thing someone has changed since stays as they left it; null: nothing left to take back. */
export function undone(list: readonly Added[], steps: readonly Step[]): Added[] | null {
  let out = [...list], any = false;
  for (const { key, was, now } of steps) {
    const here = out.find((a) => a.key === key);
    if (spelled(here) !== spelled(now)) continue;
    any = true;
    out = !was ? out.filter((a) => a.key !== key) : here ? out.map((a) => (a.key === key ? was : a)) : [...out, was];
  }
  return any ? out : null;
}
