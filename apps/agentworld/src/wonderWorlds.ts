// The twelve wonders' worlds (wonders.ts says where each stands): kit worlds like any land, carried by the page and
// loaded only with the galaxy or a wonder's view link (`/v/wonder-<slug>`, view.ts).
import type { Page } from "./page.ts";
import { CLOCKWORK_CARNIVAL, GIANTS_KITCHEN, MOON_GARDEN } from "./wonders/play.ts";
import { CLOUD_RAILWAY, DRAGON_ROOST, SPACE_VORTEX } from "./wonders/sky.ts";
import { CRYSTAL_CAVERNS, SANDWORM_DUNES, VOLCANO_FORGE } from "./wonders/stone.ts";
import { AURORA_RINK, SPLASH_PARK, UPSIDE_DOWN_SEA } from "./wonders/water.ts";
import { wonderById } from "./wonders.ts";

export const WONDER_FILES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "space-vortex": SPACE_VORTEX, "dragon-roost": DRAGON_ROOST, "splash-park": SPLASH_PARK, "clockwork-carnival": CLOCKWORK_CARNIVAL,
  "upside-down-sea": UPSIDE_DOWN_SEA, "giants-kitchen": GIANTS_KITCHEN, "volcano-forge": VOLCANO_FORGE, "crystal-caverns": CRYSTAL_CAVERNS,
  "sandworm-dunes": SANDWORM_DUNES, "moon-garden": MOON_GARDEN, "cloud-railway": CLOUD_RAILWAY, "aurora-rink": AURORA_RINK,
};

/** The world of the wonder with this plot id (`w-<slug>`), or null. */
export const wonderPage = (id: string): Page | null => {
  const w = wonderById(id), files = w ? WONDER_FILES[w.slug] : undefined;
  return files ? { files: { ...files } } : null;
};
