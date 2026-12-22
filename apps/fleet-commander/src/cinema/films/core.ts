// The sky over Evercore: the Core's old red star, close, and dust the colour of rust. Every film set there stands
// under it.
import type { Sky, Staging } from "../staging.ts";

export const CORE_SKY: Sky = { deep: "#030509", dust: "#2a1810", glow: "#1c0a08", sun: [0.35, 0.5, 0.62], sunTint: "#ffd2a0", sunSize: 2.4, fill: 0.3 };
export const CORE_GRADE: NonNullable<Staging["grade"]> = { exposure: 1, dark: "#1c4a66", light: "#fff0dc", bleach: 0.16 };
export const PI = Math.PI;
