// The menu and mission board's whole-look takes (#6414 round 14), one switch: `?look=a|b|c|d`.
// Same layout and buttons in each; looks.css restyles them under :root[data-look] and lab.tsx LookArt adds each take's ornament.
//   a  mission select: chunky numbered slots, codename stamp, rank badge
//   b  gadget watch: a bezel of ticks, sapphire glass, lume
//   c  dark-glass dossier: frosted black glass, thin glowing edges
//   d  control panel: enamel plate, stencilled cream labels, red push-buttons
import { check, oneOf } from "@rustybuns/util/guard";

export const LOOKS = ["a", "b", "c", "d"] as const;
export type Look = (typeof LOOKS)[number];
/** The owner picked c, the dark-glass dossier (#6973); the others stay on the flag. */
export const DEFAULT_LOOK: Look = "c";

export const lookFrom = (search: string): Look => check(oneOf(LOOKS), new URLSearchParams(search).get("look")) ?? DEFAULT_LOOK;

export const look: Look = typeof location === "undefined" ? DEFAULT_LOOK : lookFrom(location.search);
// Set here, not in an entry: the web and desktop builds have their own main, and both load this through the menu.
if (typeof document !== "undefined") document.documentElement.dataset.look = look;
