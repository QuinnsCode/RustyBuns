// One Tone knob over a track's two filters (#8018): 0 at twelve o'clock, left darkens (closes the hi-cut), right thins
// (opens the lo-cut). The two stay the track's own params, so a project saved with both set sounds as it did: the
// knob then points at the difference, and a turn takes the far side back before it adds to its own, with no jump.
export interface Tone { hicut: number; locut: number }

/** Where the knob points: -1 all dark, 0 the middle, 1 all thin. */
export const toneAt = (t: Tone) => t.locut - t.hicut;

/** The filters with the knob turned to `x`; null, a double click: both open. */
export function turnTone(t: Tone, x: number | null): Tone {
  if (x === null) return { hicut: 0, locut: 0 };
  const by = Math.min(Math.max(x, -1), 1) - toneAt(t);
  const back = Math.min(Math.abs(by), by < 0 ? t.locut : t.hicut), on = Math.abs(by) - back;
  return by < 0 ? { hicut: t.hicut + on, locut: t.locut - back } : { hicut: t.hicut - back, locut: t.locut + on };
}

const hz = (x: number) => { const f = 20 * 2 ** (10 * x); return f >= 1000 ? `${(f / 1000).toFixed(f >= 10_000 ? 0 : 1)}k` : `${Math.round(f)}`; };
/** What the knob reads: which side it is on and that filter's corner; both filters set, the two corners. */
export function toneSays(t: Tone): string {
  const dark = t.hicut >= 0.005, thin = t.locut >= 0.005;
  if (dark && thin) return `${hz(t.locut)}–${hz(1 - t.hicut)}`;
  return dark ? `dark ${hz(1 - t.hicut)}` : thin ? `thin ${hz(t.locut)}` : "flat";
}
