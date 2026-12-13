// The house colour tokens (brand.css, a person's scheme on top: src/scheme-client.ts) for what can't say var(): a canvas,
// WebGL, an SVG attribute. Always a #rrggbb, so a drawing can add an alpha. Kept until <html>'s style changes (a scheme
// put on), so a per-frame draw reads a cached string. Off a page (a test, the Worker) it answers the Golden starberry defaults.
import { ACCENT, FRESH_SCHEME, GRAPHITE, mainOf, onColor, shade } from "./scheme.ts";

const AT_START = {
  "--qs-bg": GRAPHITE, "--qs-panel": "#191c1f", "--qs-line": "#2a2f33", "--qs-text": "#eef1f2", "--qs-soft": "#99a2a7",
  "--qs-main": mainOf(FRESH_SCHEME), "--qs-on-main": onColor(mainOf(FRESH_SCHEME)), "--qs-accent": ACCENT, "--qs-on-accent": onColor(ACCENT),
} as const;
export type Token = keyof typeof AT_START;

const kept = new Map<Token, string>();
let watching = false;

/** The token's colour on this page now. */
export function token(name: Token): string {
  const had = kept.get(name);
  if (had) return had;
  if (typeof document === "undefined") return AT_START[name];
  if (!watching) {
    watching = true;
    new MutationObserver(() => kept.clear()).observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-theme", "class"] });
  }
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim().toLowerCase();
  const c = /^#[0-9a-f]{6}$/.test(v) ? v : AT_START[name];
  kept.set(name, c);
  return c;
}

/** A token moved toward white (t > 0) or graphite (t < 0): a lighter or darker step of the same colour. */
export const tokenShade = (name: Token, t: number): string => shade(token(name), t);
