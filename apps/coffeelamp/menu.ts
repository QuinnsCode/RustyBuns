// The Cmd/Ctrl+K menu: set the roast and the creamer, swap between the full screen and the lava lamp. Wrangler bundles this to public/menu.js (the page has no
// build of its own); it moves the page's own faders, so the page pours and eases exactly as it does for a hand.
import { addCommands, buttonCommand } from "@rustybuns/util/commands";
import { num, obj } from "@rustybuns/util/guard";
import { mountPalette } from "@rustybuns/util/palette";

const Amount = obj({ percent: num(0, 100) });
/** Moves one fader and tells the page, as a drag would. */
const set = (which: "roast" | "cream", percent: number) => {
  const fader = document.querySelector<HTMLInputElement>(`#${which}`);
  if (!fader) return;
  fader.value = String(percent);
  fader.dispatchEvent(new Event("input", { bubbles: true }));
};
const percent = { type: "object", properties: { percent: { type: "number" } }, required: ["percent"] } as const;

addCommands([
  { name: "coffee_roast", title: "Set the roast", group: "Coffee", description: "Set the roast from 0 (light, amber) to 100 (dark, near black).",
    ask: "Percent, 0 light to 100 dark", inputSchema: percent, execute: (a) => set("roast", Amount(a).percent) },
  { name: "coffee_creamer", title: "Pour creamer", group: "Coffee", description: "Set the creamer from 0 (black) to 100 (lots). Raising it pours a stream in.",
    ask: "Percent, 0 black to 100 lots", inputSchema: percent, execute: (a) => set("cream", Amount(a).percent) },
  buttonCommand("#fill", { name: "coffee_fill", title: "Lava lamp (or fill the screen)", description: "Put the coffee in a lava lamp, or let it take the whole screen again.", group: "Coffee" }),
]);
mountPalette({ button: true });
