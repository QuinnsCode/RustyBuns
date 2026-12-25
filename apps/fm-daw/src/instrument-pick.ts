// Adding a track and changing what plays it. A sesh has a fixed set of tracks, so "add" takes the next one holding
// nothing. An instrument is a name and a patch, whichever shelf it came off: the bank (sounds.ts), your own, or what the
// others in the sesh have on their tracks. Putting one on a track never touches its notes. Pure: ui/AddTrack.tsx shows it.
import type { PluginChoice, TrackPlugin } from "./plugin-track.ts";
import type { Project, TrackDoc } from "./project.ts";
import type { Shared } from "./shared-instruments.ts";
import { loadSound, SOUNDS } from "./sounds.ts";
import { clipsOf } from "./take.ts";

/** `plugin`: it plays through one, the recorded grand among them, and the patch waits behind it. `who`: the person who shared it with the sesh. */
export interface Pick { name: string; group: string; params?: number[]; plugin?: TrackPlugin; who?: string }

/** What a new MIDI track plays until you choose: the bank's nearest thing to a piano. */
export const PIANO: Pick = { ...(SOUNDS.find((s) => s.name === "Tine piano") ?? SOUNDS[0]), name: "Piano" };

const empty = (t: TrackDoc) => t.kind === "synth" && !t.notes.length && !clipsOf(t).length && !t.plugin;

/** The next track holding nothing. `taken`: ones already added in this visit and not played yet, so two adds are two tracks. Null when every one is in use. */
export function nextTrack(p: Project, taken: ReadonlySet<number> = new Set()): number | null {
  const free = p.tracks.flatMap((t, i) => (empty(t) ? [i] : []));
  return free.find((i) => !taken.has(i)) ?? null;
}

/** The bank by family, in the order they first appear: a family added to sounds.ts shows up here by itself. */
export const bank = (): Pick[] => SOUNDS;

/** The plugin instruments this player has: the studio's own recorded ones, then theirs. */
export const pluginPicks = (choices: readonly PluginChoice[]): Pick[] => choices.map((c) => ({
  name: c.name, group: c.path.startsWith("builtin:") ? "Recorded" : "Plugins",
  plugin: { path: c.path, index: c.index, ...(c.id ? { id: c.id } : {}), name: c.name, ...(c.web ? { web: true } : {}), values: [] },
}));

/** What people shared with this sesh (src/shared-instruments.ts): there whatever song is on. */
export const sharedPicks = (list: readonly Shared[]): Pick[] => list.map((s) => ({ name: s.name, group: "Shared here", params: s.params, who: s.who }));

/** The instruments on the sesh's other tracks, one of each name: what the group is playing. */
export function seshPicks(p: Project, except: number): Pick[] {
  const seen = new Set<string>();
  return p.tracks.flatMap((t, i) => {
    if (i === except || t.kind !== "synth" || t.voiceless || seen.has(t.name)) return [];
    seen.add(t.name);
    return [{ name: t.name, group: "On the tracks", params: t.params, ...(t.plugin ? { plugin: t.plugin } : {}) }];
  });
}

/** `pick` on a track, its notes, takes, pan and sidechain kept. An empty track also moves its keys to where the sound sits. */
export function withPick(p: Project, track: number, pick: Pick): Project {
  return { ...p, tracks: p.tracks.map((t, i) => {
    if (i !== track) return t;
    const { voiceless: _, plugin: __, ...rest } = t;
    const params = pick.params ? loadSound(t.params, { name: pick.name, group: "Lead", params: pick.params }) : t.params;
    return { ...rest, name: pick.name.slice(0, 24), params, ...(pick.plugin ? { plugin: pick.plugin } : {}), root: !t.notes.length ? (pick.group === "Bass" ? 36 : 60) : t.root };
  }) };
}

/** The picks whose name or family has every word typed, by family. */
export function shelves(picks: readonly Pick[], find: string): { group: string; picks: Pick[] }[] {
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = picks.filter((x) => words.every((w) => `${x.name} ${x.group}`.toLowerCase().includes(w)));
  return [...new Set(hit.map((x) => x.group))].map((group) => ({ group, picks: hit.filter((x) => x.group === group) }));
}
