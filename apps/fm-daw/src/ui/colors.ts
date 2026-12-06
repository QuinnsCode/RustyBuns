// Every track colour lives here, from the person's colour scheme (src/scheme.ts). Read a track's through trackColor(i),
// never a hex; wearScheme (src/scheme-client.ts) swaps the list and tells whoever listens.
import { FRESH_SCHEME, trackShades } from "../scheme.ts";

let colors: string[] = trackShades(FRESH_SCHEME);
const told = new Set<() => void>();

/** Track i's colour. */
export const trackColor = (i: number): string => colors[((i % colors.length) + colors.length) % colors.length]!;
/** Every track colour as it stands (a new list each time it changes, so React sees the change). */
export const trackColors = (): string[] => colors;
/** Puts in a new list of track colours. */
export function setTrackColors(next: readonly string[]) {
  if (!next.length || next.join() === colors.join()) return;
  colors = [...next];
  for (const f of told) f();
}
/** Calls `f` after each change; the answer stops it. */
export function onTrackColors(f: () => void): () => void {
  told.add(f);
  return () => { told.delete(f); };
}
