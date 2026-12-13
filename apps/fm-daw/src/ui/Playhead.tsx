import { useTick } from "./store.ts";

/** A line across the grid at the loop position (along it, turned). Lives in its own component so ticks only redraw this. */
export function Playhead({ loopBeats, from = 0, vertical = false }: { loopBeats: number; from?: number; vertical?: boolean }) {
  const pos = useTick((t) => (t.playing ? t.pos - from : -1));
  if (pos < 0 || pos >= loopBeats) return null;
  const at = `${(pos / loopBeats) * 100}%`;
  return <div className={vertical ? "playhead turned" : "playhead"} style={vertical ? { top: at } : { left: at }} aria-hidden />;
}
