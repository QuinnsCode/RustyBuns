// Each app's rune, the mark cut into its black button in the Green Room's column (src/green-room.ts): sharp strokes in a
// 24-unit box, lit in the app's own colour. Our own marks, after the old carved letters: Lessons an arrow that grows,
// QDAW a jagged wave, Instruments a split diamond, Amps a bolt, Builder a diamond on two legs, Speakers waves going
// out, the Planner a field's triangle, the Playground arms out to meet, Events a burst, your studio a roof and a door; and for the column's own sections, Favorites a star and
// Recent a hand coming round the clock.
import type { PathId } from "./paths.ts";

export type RuneId = PathId | "studio" | "favorites" | "recent";
export const RUNES: Record<RuneId, { d: string; tone: string }> = {
  learn: { d: "M12 22V3M12 3 5 10M12 3l7 7M8 16h8", tone: "#5eead4" },
  daw: { d: "M2 12l3-5 3 10 4-14 4 14 3-10 3 5", tone: "#fdba74" },
  instruments: { d: "M12 2l8 10-8 10-8-10zM12 2v20M7 7l10 10", tone: "#f0abfc" },
  amps: { d: "M14 2 7 13h5l-2 9 7-11h-5z", tone: "#fca5a5" },
  builder: { d: "M12 3l6 6-6 6-6-6zM6 21l6-6 6 6", tone: "#86efac" },
  speakers: { d: "M4 5v14M8 4l5 8-5 8M14 6l4 6-4 6", tone: "#fde68a" },
  planner: { d: "M2 21 12 3l10 18zM12 3v18M7 12h10", tone: "#93c5fd" },
  playground: { d: "M5 3l14 18M19 3 5 21M3 12h4M17 12h4", tone: "#c4b5fd" },
  event: { d: "M12 2v20M4 7l16 10M20 7 4 17", tone: "#a5b4fc" },
  studio: { d: "M4 21V9l8-6 8 6v12M9 21v-6l3-3 3 3v6", tone: "#fb923c" },
  favorites: { d: "M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z", tone: "#fbbf24" },
  recent: { d: "M21 12a9 9 0 1 1-3-6.7M21 3v6h-6M12 7v5l3 3", tone: "#bfb3c4" },
};

/** A rune as its button: the black squircle with the mark lit inside, `size` px across; `master`, turned over: the
 *  button in the colour, the mark cut black (a whole section's button, in the column's icons mode). */
export function runeButton(id: RuneId, size = 34, master = false, tone = RUNES[id].tone): string {
  const r = RUNES[id];
  return `<span class="rune${master ? " master" : ""}" style="--tone:${tone};--size:${size}px"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${r.d}"/></svg></span>`;
}
