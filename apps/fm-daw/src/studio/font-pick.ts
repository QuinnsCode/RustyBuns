// This viewer's pick of font for headings and buttons (You > Look, you-menu.ts), kept with your own settings
// (you-keep.ts): the jam room, the front door (#6527) and every page with the You menu wear it. The faces are fonts.css.
import { loadYou, setYou } from "../you-keep.ts";
import { DEFAULT_FONT, FONTS } from "../you.ts";

export { DEFAULT_FONT, FONTS };

/** The font you picked for headings and buttons, or the default. */
export const loadFont = (): string => loadYou().font;
/** Wear `font` on this page (the `--qs-head` the jam room's CSS reads) and keep it for next time. */
export function wearFont(font: string, keep = true) {
  document.documentElement.style.setProperty("--qs-head", `"${font}"`);
  const f = FONTS.find((x) => x === font);
  if (keep && f) setYou({ font: f });
}
