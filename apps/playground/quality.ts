// How hard the walk-in store (store.ts) works a device: one tier per kind of screen, picked once at load. A phone gets flat
// shading, half-size covers, no MSAA and a short view; a desktop gets the full look. PLATFORMS.md carries the table this file
// writes (`bun run platforms`, scripts/platforms.ts) beside what works and what doesn't on each platform; the test fails when the two drift.

export type Tier = "low" | "mid" | "high";
export interface Quality {
  tier: Tier;
  /** Who gets it, in words, for PLATFORMS.md. */
  who: string;
  /** Most device pixels per CSS pixel the store draws at (iPhones report 3). */
  pixels: number;
  /** MSAA. Costly on the tile GPUs in phones, and hardly seen at 2x and up. */
  antialias: boolean;
  /** Cover, sign and room textures drawn at this share of their full size. */
  textures: number;
  anisotropy: number;
  /** Pictures: the full shots, or the small copies in shots/sm/ (longest side 280 px, about 10 KB each). */
  shots: "full" | "small";
  /** lambert: diffuse only, the cheapest lit look. standard: PBR. physical: PBR plus clearcoat on the tape cases. */
  shading: "lambert" | "standard" | "physical";
  /** Metres the camera sees; the haze ends just short of it, so nothing past it would show anyway. */
  far: number;
  /** Below this many frames a second while moving, the store steps its pixels down (to 1 at the least). */
  floorFps: number;
}

export const TIERS: Record<Tier, Quality> = {
  low: { tier: "low", who: "Phones (touch, short side under 600 px), or ?quality=low", pixels: 1.5, antialias: false, textures: 0.5, anisotropy: 2, shots: "small", shading: "lambert", far: 16, floorFps: 40 },
  mid: { tier: "mid", who: "Tablets, small laptops (4 cores or 4 GB or fewer), or ?quality=mid", pixels: 1.75, antialias: false, textures: 0.75, anisotropy: 4, shots: "full", shading: "standard", far: 19, floorFps: 45 },
  high: { tier: "high", who: "Desktops and laptops, or ?quality=high", pixels: 2, antialias: true, textures: 1, anisotropy: 8, shots: "full", shading: "physical", far: 22, floorFps: 50 },
};

export interface Device {
  /** `?quality=` from the address, if any. */
  ask?: string | null;
  coarse: boolean;
  /** The screen's short side in CSS pixels. */
  short: number;
  cores?: number;
  /** GB, where the browser tells (Chrome does, Safari doesn't). */
  memory?: number;
}

/** The tier for a device: an asked-for one first, then a phone low, a tablet or a small machine mid, the rest high. */
export function pick(d: Device): Quality {
  if (d.ask === "low" || d.ask === "mid" || d.ask === "high") return TIERS[d.ask];
  if (d.coarse && d.short < 600) return TIERS.low;
  if (d.coarse || (d.cores ?? 8) <= 4 || (d.memory ?? 8) <= 4) return TIERS.mid;
  return TIERS.high;
}

/** The tiers as the markdown table in PLATFORMS.md. */
export function table(): string {
  const rows = Object.values(TIERS).map((q) =>
    `| ${q.tier} | ${q.who} | ${q.pixels} | ${q.antialias ? "on" : "off"} | ${q.textures * 100}% | ${q.anisotropy}x | ${q.shots} | ${q.shading} | ${q.far} m | ${q.floorFps} |`);
  return ["| Tier | Who | Max pixel ratio | MSAA | Textures | Anisotropy | Pictures | Shading | View | Steps down under (fps) |", "|---|---|---|---|---|---|---|---|---|---|", ...rows].join("\n");
}

