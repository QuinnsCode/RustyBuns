// The huddle (#7707) opens at a turn of the battle on the next drawn frame, and while it is up it takes Esc and 1 2 3
// as its own. A journey that presses those keys for something else waves it off first.
import { waitFor, type Tab } from "../../../scripts/chrome.ts";

/** Wait up to 3 s for the huddle's sheet; if it comes up, press Esc and see it close. */
export async function huddleOff(tab: Tab) {
  const up = await tab.eval<boolean>(`new Promise((done) => { const t0 = performance.now(); const look = () => { const open = !document.getElementById("huddle").hidden; if (open || performance.now() - t0 > 3000) done(open); else setTimeout(look, 50); }; look(); })`);
  if (!up) return;
  await tab.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await waitFor(tab, "the huddle waved off", "document.getElementById('huddle').hidden", 3000);
}
