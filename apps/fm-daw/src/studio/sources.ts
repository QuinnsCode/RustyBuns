// Every sound source in a studio, one list (#6664): the spot it is in the 3D room, the 2D app that sets it up, and the
// channels it has on the master console. The builder places them, source-apps.ts opens them, and the sidebar, Cmd+K
// and WebMCP all read this list. Pure: no DOM, no three.
import { playerId } from "../desk.ts";
import { guitarTrack } from "../guitar.ts";
import { trackId } from "../mixer.ts";
import type { Project } from "../project.ts";
import { webPlugins } from "../stack.ts";
import { trackFor } from "./jam.ts";
import type { Spot, SpotKind } from "./room.ts";

export const SOURCE_IDS = ["vocal", "synth", "piano", "guitar", "drums", "aux", "plugins", "console"] as const;
export type SourceId = (typeof SOURCE_IDS)[number];

export interface Source {
  id: SourceId;
  name: string;
  /** A lucide icon's name (src/amp/icons.ts). */
  icon: string;
  /** The spots that are this source in the room; the builder adds the first. */
  spots: readonly [SpotKind, ...SpotKind[]];
  /** Its 2D app: your live input's setup, the track's lane, the pedal rack, the plugin rack, or the master console. */
  app: "input" | "lane" | "pedals" | "plugins" | "desk";
}

export const SOURCES: readonly Source[] = [
  { id: "vocal", name: "Vocal", icon: "mic", spots: ["booth"], app: "input" },
  { id: "synth", name: "Synth", icon: "audio-waveform", spots: ["keys", "bass"], app: "lane" },
  { id: "piano", name: "Piano", icon: "keyboard-music", spots: ["piano"], app: "lane" },
  { id: "guitar", name: "Guitar", icon: "guitar", spots: ["guitar"], app: "pedals" },
  { id: "drums", name: "Drums", icon: "circle-dot", spots: ["drums"], app: "lane" },
  { id: "aux", name: "Aux in", icon: "download", spots: ["aux"], app: "input" },
  { id: "plugins", name: "Plugins", icon: "cpu", spots: ["rack"], app: "plugins" },
  { id: "console", name: "Master console", icon: "sliders-horizontal", spots: ["desk"], app: "desk" },
];

export const sourceOf = (id: SourceId): Source => SOURCES.find((s) => s.id === id)!;
/** The source a spot is, or null (a couch, the DJ table, which has its own app). */
export const sourceAt = (kind: SpotKind | null | undefined): Source | null => (kind ? SOURCES.find((s) => s.spots.includes(kind)) ?? null : null);

/** The track a played source's app edits: the spot you opened it from, else the room's own, else the one such a spot would play. */
export function sourceTrack(id: SourceId, p: Project, spots: readonly Spot[], from?: string | null): number {
  if (id === "drums") return p.tracks.findIndex((t) => t.kind === "drum");
  const s = sourceOf(id), spot = spots.find((x) => x.id === from && s.spots.includes(x.kind)) ?? spots.find((x) => s.spots.includes(x.kind));
  const kind = s.spots[0];
  return trackFor(spot ?? { id: kind, kind, label: "", at: [0, 0], yaw: 0, thing: { w: 0, d: 0, h: 0, ahead: 0, color: "" }, track: id === "piano" ? "piano" : "keys" }, p);
}

/** A source's channels on the desk, by id. Your live inputs share your one channel; the console is the master, not a channel. */
export function sourceChannels(id: SourceId, p: Project, spots: readonly Spot[], me: string | null): string[] {
  const mine = me ? [playerId(me)] : [];
  const tracks = (ix: number[]) => [...new Set(ix.filter((i) => i >= 0))].map(trackId);
  const every = (keep: (t: Project["tracks"][number]) => boolean) => p.tracks.flatMap((t, i) => (keep(t) ? [i] : []));
  switch (id) {
    case "vocal": case "aux": return mine;
    // a guitar goes into a track's amp when one has it (src/guitar.ts), else straight in on your channel
    case "guitar": { const t = guitarTrack(p, -1); return t >= 0 ? [trackId(t)] : mine; }
    case "synth": {
      const own = spots.filter((s) => sourceOf("synth").spots.includes(s.kind));
      return tracks(own.length ? own.map((s) => trackFor(s, p)) : [sourceTrack("synth", p, spots)]);
    }
    case "piano": return tracks([sourceTrack("piano", p, spots)]);
    case "drums": return tracks(every((t) => t.kind === "drum"));
    case "plugins": return tracks(every((t) => webPlugins(t).length > 0));
    case "console": return [];
  }
}
