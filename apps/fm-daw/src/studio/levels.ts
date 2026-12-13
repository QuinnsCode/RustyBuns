// How loud the room is for you: MUSIC (the band, the PA's sets, the room's YouTube decks, guitars, the sound wall)
// against CROWD (people's mics, the dancers and the night air, the generator), and each person on their own. All 0..1,
// for you alone. The two are kept with your own settings (you-keep.ts); a person's level lasts while they're in the
// room, as a mute does. The page multiplies what it already sets on each line by these.
import { loadYou, setYou } from "../you-keep.ts";

export interface Levels { music: number; crowd: number; peers: Map<number, number> }

const unit = (v: unknown, or: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : or);

/** Your music and crowd levels as you last set them. */
export function loadLevels(): Levels {
  const y = loadYou();
  return { music: y.music, crowd: y.crowd, peers: new Map() };
}
export function saveLevels(l: Levels) { setYou({ music: l.music, crowd: l.crowd }); }

/** One person's level for you (full until you move it). */
export const peerLevel = (l: Levels, peer: number) => l.peers.get(peer) ?? 1;
export function setPeer(l: Levels, peer: number, v: number) {
  const g = unit(v, 1);
  if (g === 1) l.peers.delete(peer); else l.peers.set(peer, g);
}

/**
 * What one of someone's lines plays at for you: `base` (0 when muted, else what the room already gives it), times
 * their level, times its side's (a mic is crowd, everything else they play is music).
 */
export const heard = (l: Levels, peer: number, base: number, crowd = false) => base * peerLevel(l, peer) * (crowd ? l.crowd : l.music);
