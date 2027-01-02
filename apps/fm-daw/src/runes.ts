// Each app's rune, the mark cut into its black button in the Green Room's column (src/green-room.ts): sharp strokes in a
// 24-unit box, lit in the house colours (green-room.css). Our own marks, after the old carved letters: Lessons an arrow that grows,
// QDAW a jagged wave, Instruments a split diamond, Amps a bolt, Builder a diamond on two legs, Eurorack a case of modules, Speakers waves going
// out, the Planner a field's triangle, the Playground arms out to meet, Events a burst, your studio a roof and a door; and for the column's own sections, Favorites a star and
// Recent a hand coming round the clock.
import type { PathId } from "./paths.ts";

export type RuneId = PathId | "studio" | "favorites" | "recent";
export const RUNES: Record<RuneId, { d: string }> = {
  learn: { d: "M12 22V3M12 3 5 10M12 3l7 7M8 16h8" },
  daw: { d: "M2 12l3-5 3 10 4-14 4 14 3-10 3 5" },
  instruments: { d: "M12 2l8 10-8 10-8-10zM12 2v20M7 7l10 10" },
  amps: { d: "M14 2 7 13h5l-2 9 7-11h-5z" },
  builder: { d: "M12 3l6 6-6 6-6-6zM6 21l6-6 6 6" },
  eurorack: { d: "M4 3h16v18H4zM10 3v18M15 3v18M7 8v3M12 13v3M17 8v3" },
  speakers: { d: "M4 5v14M8 4l5 8-5 8M14 6l4 6-4 6" },
  planner: { d: "M2 21 12 3l10 18zM12 3v18M7 12h10" },
  playground: { d: "M5 3l14 18M19 3 5 21M3 12h4M17 12h4" },
  event: { d: "M12 2v20M4 7l16 10M20 7 4 17" },
  studio: { d: "M4 21V9l8-6 8 6v12M9 21v-6l3-3 3 3v6" },
  favorites: { d: "M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z" },
  recent: { d: "M21 12a9 9 0 1 1-3-6.7M21 3v6h-6M12 7v5l3 3" },
};

/** A rune as its button: the black squircle with the mark lit inside, `size` px across; `master`, a whole section's
 *  button in the column's icons mode (the main colour while its tab is open). */
export function runeButton(id: RuneId, size = 34, master = false): string {
  const r = RUNES[id];
  return `<span class="rune${master ? " master" : ""}" style="--size:${size}px"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${r.d}"/></svg></span>`;
}
