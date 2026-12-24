// The game's sound through the running page, with no sound card asked for: what counts is what the mix lets through.
// Silent until a key; then a battle's guns, hits, launches and radio, never more than the mix's voices at once; a film's
// score and blows worked out from its shot list, and gone at once when it is skipped; and a mute that is remembered.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, until, waitFor, type Tab } from "../../../scripts/chrome.ts";
import type { SoundState } from "../src/sound/sound.ts";
import { VOICES } from "../src/sound/mix.ts";

setDefaultTimeout(240_000); // slow: boots vite cold and plays a big battle

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => { [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]); });
afterAll(() => { chrome?.stop(); vite?.stop(); });

const sound = (tab: Tab) => tab.eval<SoundState>("fleetCommander.state().sound");
const press = async (tab: Tab, key: string, code: string, vk: number) => {
  await tab.call("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code, windowsVirtualKeyCode: vk });
  await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
};

test("a film started from a link is opened to sound by its speaker button, and plays on", async () => {
  const tab = await openTab(chrome.cdp, { w: 1000, h: 700 });
  await load(chrome.cdp, tab, `${vite.url.replace(/\/$/, "")}/?film=last-breath`, 0);
  await waitFor(tab, "the film", "!!window.fleetCommander?.state().sound.film", 60_000);
  const { x, y } = await tab.eval<{ x: number; y: number }>("(() => { const r = document.querySelector('.story-mute').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()");
  const click = async () => { for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); };
  await click();
  expect(await sound(tab)).toMatchObject({ started: true, muted: false });
  expect((await sound(tab)).film).not.toBeNull();
  await waitFor(tab, "the speakers open", "fleetCommander.state().sound.running", 10_000);
  await click();
  expect((await sound(tab)).muted).toBe(true);
  await tab.eval("(localStorage.clear(), 0)"); // the next test starts unmuted
});

test("a battle and a film are heard: the right sounds, a room that never overfills, and silence on a skip", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  await tab.eval("(fleetCommander.scenes(false), fleetCommander.armada(1), fleetCommander.pause(true), 0)");
  expect((await sound(tab)).started).toBe(false);
  await press(tab, "f", "KeyF", 70);
  expect((await sound(tab)).started).toBe(true);
  await waitFor(tab, "the kit", "fleetCommander.state().sound.made > 40", 60_000);

  // An order: the key clicks now, and the wings answer when the radio has carried it, not before.
  await tab.eval("(fleetCommander.launch(), 0)");
  await waitFor(tab, "the click", "fleetCommander.state().sound.played.click === 1", 5000);
  expect((await sound(tab)).played.ack).toBeUndefined();
  await tab.eval("(fleetCommander.run(2.5), 0)");
  await waitFor(tab, "the answer", "fleetCommander.state().sound.played.ack === 1", 5000);

  // The battle played on until a capital ship of anyone's breaks up.
  await until(tab, `(async () => { fleetCommander.run(1); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return fleetCommander.state().sound.played.breakup > 0; })()`, "a ship breaking up", 180_000, 0);
  const { played, most } = await sound(tab);
  console.log(JSON.stringify({ most, played }));
  for (const kind of ["bolt.navy", "bolt.rim", "shield", "hull", "pop"] as const) expect(played[kind] ?? 0).toBeGreaterThan(0);
  expect(played.launch ?? 0).toBeGreaterThan(0);
  expect(most).toBeGreaterThan(5);
  expect(most).toBeLessThanOrEqual(VOICES);

  // The Last Breath, chapter five: one ship breaks, one pod calls until the end, and the held breath before it.
  await tab.eval("(void window.__scenes.play('last-breath-5'), 0)");
  await waitFor(tab, "the film's first note", "(fleetCommander.state().sound.film?.heard ?? 0) > 0", 60_000);
  const film = (await sound(tab)).film;
  expect(film?.cues).toMatchObject({ toll: 2, breakup: 1, dark: 1, rake: 3, ping: 16 });
  expect(film?.blow).toBeCloseTo(39, 0);
  // "Fire." is said at 35.6: the score has gone by then.
  expect(film?.hush ?? 99).toBeLessThan(35.6);
  expect(film?.bed ?? 0).toBeGreaterThan(0);
  await press(tab, "x", "KeyX", 88);
  await waitFor(tab, "the film gone", "document.getElementById('story').hidden", 5000);
  expect(await sound(tab)).toMatchObject({ film: null, voices: 0 });

  // Muted from its button, and still muted on the next visit.
  await tab.eval("(document.querySelector('#view-btns [data-key=\"⇧M\"]').click(), 0)");
  expect((await sound(tab)).muted).toBe(true);
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game again", "!!window.fleetCommander?.state().battle", 60_000);
  expect((await sound(tab)).muted).toBe(true);
  expect(tab.noise.filter((l) => /audio|worker|sound/i.test(l) && !/deprecat/i.test(l))).toEqual([]);
});
