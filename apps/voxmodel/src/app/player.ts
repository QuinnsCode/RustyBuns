// Where playback is, for the playheads. One small store outside React state, so a playhead moving 60 times a second
// redraws only the strips (useSyncExternalStore), not the whole editor.

/** Which segment and take is sounding, whether it's the audio or the pause after it, and how far through (0..1). */
export type Pos = { seg: number; take: number; phase: "audio" | "pause"; frac: number } | null;

let pos: Pos = null;
const subs = new Set<() => void>();

export const player = {
  get: (): Pos => pos,
  set(p: Pos) { pos = p; for (const f of subs) f(); },
  sub(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};

/** A take's shape for drawing: peak loudness in `bins` slices, and its length in seconds. */
export async function analyse(blob: Blob, bins = 160): Promise<{ peaks: number[]; dur: number }> {
  try {
    const ctx = new OfflineAudioContext(1, 1, 44100);
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const ch = buf.getChannelData(0);
    const step = Math.max(1, Math.floor(ch.length / bins));
    const peaks: number[] = [];
    for (let b = 0; b < bins; b++) {
      let m = 0;
      for (let k = b * step, end = Math.min(ch.length, k + step); k < end; k++) m = Math.max(m, Math.abs(ch[k]!));
      peaks.push(m);
    }
    const top = Math.max(0.01, ...peaks);
    return { peaks: peaks.map((p) => p / top), dur: buf.duration };
  } catch {
    return { peaks: [], dur: 0 };
  }
}
