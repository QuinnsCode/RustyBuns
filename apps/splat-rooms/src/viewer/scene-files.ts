// The shapes of an InteriorGS scene folder's files. They're downloaded data, so each is read through its guard, and
// a row in the wrong shape is left out. The desktop action (src/actions/scenes.ts) and the scripts share these.
import { arr, check, num, obj, opt, str, type Of } from "@rustybuns/util/guard";

const n = num(-1e6, 1e6);
const point = arr(n, 4, { min: 2 });
const Corner = obj({ x: n, y: n, z: n });
export type Corner = Of<typeof Corner>;
const SceneObject = obj({ ins_id: str(200), label: str(200, { min: 0 }), bounding_box: opt(arr(Corner, 64)) });
export type SceneObject = Of<typeof SceneObject>;
/** labels.json: its rows that fit, or null when it isn't a list. */
export const sceneObjects = (v: unknown): SceneObject[] | null => (Array.isArray(v) ? arr(SceneObject, 100_000, { drop: true })(v) : null);

/** occupancy.json: world <-> pixel mapping, metres. */
const Occupancy = obj({ scale: n, min: arr(n, 3, { min: 2 }), max: arr(n, 3, { min: 2 }), center: opt(arr(n, 3, { min: 2 })) });
export type Occupancy = Of<typeof Occupancy>;
export const sceneOccupancy = (v: unknown): Occupancy | null => check(Occupancy, v);

const Wall = obj({ thickness: opt(n), height: opt(n), location: arr(point, 64, { min: 2 }) });
const Room = obj({ profile: arr(point, 10_000), room_type: opt(str(200, { min: 0 })) });
const Structure = obj({ rooms: opt(arr(Room, 1000, { drop: true })), walls: opt(arr(Wall, 10_000, { drop: true })) });
export type Structure = Of<typeof Structure>;
/** structure.json, or null when it isn't one. */
export const sceneStructure = (v: unknown): Structure | null => check(Structure, v);

/** A scene folder's name: one plain segment, never "." or "..", so a read never leaves the scenes folder. */
export const isSceneId = (id: unknown): id is string => typeof id === "string" && /^(?!\.{1,2}$)[\w.-]{1,200}$/.test(id);
