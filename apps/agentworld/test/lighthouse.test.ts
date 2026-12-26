// The ready-made adventure, played start to end in the running app with no AI: Nell's gate, the oil, the lens carried to
// its ring, through the door to the cave with the oil still counted, Pike's riddle, and the flame that wins. Then its
// door in Agent Galaxy, which reads the level behind it and never runs the world's code, and a door with no file of its
// own behind it.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { arr, bool, nul, num, obj, str } from "@rustybuns/util/guard";
import { join } from "node:path";
import { chromeStartMs, launchChrome, load, openTab, type Tab, waitFor } from "../../../scripts/chrome.ts";
import { LIGHTHOUSE_FILES } from "../src/lighthouse.ts";
import { enterSigned, fakeEqosys, ROAM_OPEN, signIn } from "./eqosys-kit.ts";

setDefaultTimeout(30_000);
const Said = obj({
  score: str(200), says: str(100, { min: 0 }), won: bool(), at: arr(num(-100, 100), 2, { min: 2 }), level: str(24, { min: 0 }),
  holding: nul(str(24)), talk: nul(obj({ name: str(24), text: str(160), buttons: arr(str(40), 3) })),
});
const POST = (more: string) => `document.querySelector("iframe.world").contentWindow.postMessage({ agentworld: true, ${more} }, "*")`;
let server: ReturnType<typeof Bun.spawn<"ignore", "pipe", "inherit">>, chrome: Awaited<ReturnType<typeof launchChrome>>, tab: Tab, origin = "";
const eqosys = await fakeEqosys();

beforeAll(async () => {
  server = Bun.spawn(["bun", "scripts/dev.ts", "--port", "0", "--with-parent"], { cwd: join(import.meta.dir, ".."), env: { ...process.env, EQOSYS_URL: eqosys.url }, stdout: "pipe", stderr: "inherit", stdin: "ignore" });
  const out = server.stdout.getReader();
  for (let text = ""; !origin;) {
    const { value, done } = await out.read();
    if (done) throw new Error(`the dev server stopped: ${text}`);
    text += new TextDecoder().decode(value);
    origin = text.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0] ?? "";
  }
  chrome = await launchChrome();
  tab = await openTab(chrome.cdp, { w: 480, h: 360 });
}, chromeStartMs + 60_000);
afterAll(() => { chrome?.stop(); server?.kill(); eqosys.stop(); });

const now = async () => Said(await tab.eval("window.__game"));
/** Walk to each spot in turn, till the walker stops there (the kit stops it within 0.5): counted as there any sooner, it can
 *  still be outside a ring or a talk it is on its way into. A goose or a bat may send the walker back to the start: it sets off again. */
async function walk(...spots: [number, number][]) {
  for (const [x, z] of spots) await waitFor(tab, `the walk to ${x}, ${z}`, `(${POST(`walk: [${x}, ${z}]`)}, Math.hypot((window.__game?.at[0] ?? 999) - ${x}, (window.__game?.at[1] ?? 999) - ${z}) < 0.6)`, 25_000, "window.__game", 100);
}
/** Press a button of the talk, and wait for the talk to move on. */
async function pick(k: number) {
  const was = JSON.stringify((await now()).talk);
  await tab.eval(`(${POST(`pick: ${k}`)}, true)`);
  await waitFor(tab, `the answer to button ${k}`, `JSON.stringify(window.__game.talk) !== ${JSON.stringify(was)}`, 10_000, "window.__game");
}
const open = async (room: string) => {
  await load(chrome.cdp, tab, `${origin}/r/${room}`, 500);
  await tab.eval(`(addEventListener("message", (e) => { if (e.data?.kind === "game") window.__game = e.data.game; }), true)`);
  await waitFor(tab, "the commands", "!!window.__commands");
};

test("the Dark lighthouse plays from the start, through the door, to the win", async () => {
  await open("lighthouse0001");
  await tab.eval(`(void __commands.run("page_try_dark_lighthouse", {}), true)`);
  await waitFor(tab, "the game", "!!window.__game", 20_000);
  await walk([12, 70]);
  expect((await now()).talk).toMatchObject({ name: "Nell", buttons: ["Next"] });
  await pick(0); await pick(0); await pick(0);
  expect((await now()).talk?.text).toStartWith("Good. The gate is open");
  await walk([0, 60], [0, 24], [64, 24], [64, 6], [92, 0], [92, -60], [80, -60], [18, -40]);
  await walk([-20, -54], [-46, -57], [-90, -38], [-72, -22]);
  expect((await now()).holding).toBe("lens");
  await walk([-80, 10], [-72, 10], [0, 10], [18, -46]);
  expect(await now()).toMatchObject({ holding: null, level: "" });
  await waitFor(tab, "the cave", `(${POST("walk: [0, -52]")}, ${POST("walk: [0, -56]")}, window.__game.level === "cave")`, 25_000, "window.__game", 200);
  // The oil came along.
  expect((await now()).score).toBe("hearts 3/3 · oil 4/4 · spark 0/5 · flame 0/1");

  await walk([-12, 66]);
  await pick(0); await pick(0); await pick(1);
  await walk([0, 56], [0, 26], [50, 26], [50, 18], [86, 10], [84, -30], [84, -70], [34, -66], [0, -50]);
  await walk([-10, -20], [-44, -24], [-46, 22], [-66, 16], [-90, 0], [-90, -34], [-64, -34], [-82, -72]);
  expect((await now()).holding).toBe("flame");
  await walk([-40, -72], [-4, -64]);
  expect(await now()).toMatchObject({ won: true, says: "The light is back, and the boats come home. You win!" });
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
}, 240_000); // slow: it walks both levels at a walker's pace

// Phone-sized, not Chrome's phone emulation: that draws a sealed frame at half its size, so presses miss.
for (const [size, w, h] of [["phone", 390, 800], ["desk", 1200, 760]] as const) test(`at ${size} size the connect card makes way as Nell speaks, and a press answers her`, async () => {
  const mine = tab;
  tab = await openTab(chrome.cdp, { w, h });
  try {
    await open(`lighthouse${size}1`);
    await tab.eval(`(void __commands.run("page_try_dark_lighthouse", {}), true)`);
    await waitFor(tab, "the game", "!!window.__game", 20_000);
    // Everything a talk may cover, from the score down past three choices: is any of it under the page's own things?
    const covered = `Array.from({ length: 24 }, (_, i) => document.elementFromPoint(innerWidth / 2, 20 + i * 12)).some((e) => !e?.matches("iframe.world"))`;
    expect(await tab.eval<boolean>(covered)).toBe(true);
    await walk([12, 70]);
    await waitFor(tab, "the card out of the way", `!(${covered}) && !!document.querySelector(".full-toggle")`, 5_000);
    // Presses down the middle of the talk, a button's height apart, as a person's: on her name and words they do nothing,
    // on her button they answer.
    for (const y of [100, 140, 180, 220]) for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, x: w / 2, y, button: "left", clickCount: 1 });
    await waitFor(tab, "Nell going on", `!window.__game.talk?.text.startsWith("There you are")`, 5_000, "window.__game");
    // Show brings the card back, and nothing stands over it.
    expect(await tab.eval<boolean>(`(() => { const b = document.querySelector(".full-toggle"), r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; b.click(); return top; })()`)).toBe(true);
    await waitFor(tab, "the card again", "!!document.querySelector('.dock')", 5_000);
  } finally { await tab.close(); tab = mine; }
});

test("a door with no file behind it runs world.js again as that level, and the sound switch reaches the frame", async () => {
  await open("lighthouse0002");
  const world = `import { world, ground, spawn, level, here, tune, goal } from "@world/kit";
world(); ground({ type: "flat" }); tune("C4 - E4 G#4 Bb3"); spawn({ z: here ? -60 : 40 }); goal({ gem: 1 });
if (!here) level("attic", { z: 0 });`;
  await tab.eval(`__commands.run("page_write_file", { path: "world.js", text: ${JSON.stringify(world)} })`);
  await waitFor(tab, "the game", "!!window.__game && !!document.querySelector('.sound-switch')", 20_000);
  await tab.eval(`(document.querySelector(".sound-switch").click(), true)`);
  expect(await tab.eval<string>(`localStorage.getItem("agentworld:sound")`)).toBe("off");
  // Asked once: asked again as it waits, the attic's own walker could hear it and leave its start.
  await tab.eval(`(${POST("walk: [0, 0]")}, true)`);
  await waitFor(tab, "the attic", `window.__game.level === "attic"`, 20_000, "window.__game", 100);
  await waitFor(tab, "the attic's start", "window.__game.at[1] === -60", 10_000, "window.__game");
  await tab.eval(`(document.querySelector(".sound-switch").click(), true)`);
  expect(await tab.eval<string>(`localStorage.getItem("agentworld:sound")`)).toBe("on");
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
});

test("in Agent Galaxy: Nell talks, the lens is carried, and the door leads to the cave with the oil", async () => {
  await tab.close();
  tab = await openTab(chrome.cdp, { w: 1000, h: 700 }, false, true);
  await load(chrome.cdp, tab, `${origin}/r/lighthouse0003`, 0);
  await waitFor(tab, "the galaxy handle", "!!window.agentGalaxy");
  eqosys.as({ id: "u_ada", email: "ada@example.com", name: "Ada" });
  await signIn(tab, eqosys.url);
  await tab.eval(`__commands.run("page_write_file", { path: "cave.js", text: ${JSON.stringify(LIGHTHOUSE_FILES["cave.js"])} })`);
  await tab.eval(`__commands.run("page_write_file", { path: "world.js", text: ${JSON.stringify(`${LIGHTHOUSE_FILES["world.js"]}// mine\n`)} })`);
  await waitFor(tab, "the world made", ROAM_OPEN, 20_000);
  await enterSigned(tab);
  const STATE = "agentGalaxy.state()";
  await waitFor(tab, "the land with its game", `!!${STATE}.game`, 20_000, STATE);
  const to = async (x: number, z: number, what: string, expr: string) => {
    await tab.eval(`(({ pos }) => agentGalaxy.walk(${x / 200 + 0.5} - pos.x, ${z / 200 + 0.5} - pos.z))(${STATE}).then(() => 1)`);
    await waitFor(tab, what, `((s) => ${expr})(${STATE})`, 20_000, STATE);
  };
  await to(12, 70, "Nell", "s.game.talk?.name === 'Nell'");
  for (const [k, says] of [[0, "I need four"], [0, "Mind the geese"], [0, "Good."]] as const) {
    await tab.eval(`(document.querySelectorAll(".galaxy-talk button")[${k}].click(), true)`);
    await waitFor(tab, says, `document.querySelector(".galaxy-talk p").textContent.startsWith(${JSON.stringify(says)})`, 10_000, STATE);
  }
  let n = 0;
  for (const [x, z] of [[-72, 10], [64, 6], [-46, -56], [80, -60]] as const) await to(x, z, `oil ${++n}`, `s.game.counts.oil === ${n}`);
  await to(-72, -22, "the lens", "s.game.holding === 'lens'");
  // Drawn in your hands, not only counted: the scene's own spot for it, in the plot's units.
  await to(-60, -20, "the lens drawn beside you", "s.game.carried && Math.hypot(s.game.carried[0] + 60, s.game.carried[2] + 20) < 4 && s.game.carried[1] > 1");
  await to(18, -48, "the lens in its ring", "s.game.counts.lens === 1 && s.game.holding === null");
  await to(0, -57, "the cave", "s.game.deep && s.game.counts.oil === 4 && Math.abs(s.pos.z - 0.89) < 0.01");
  await to(-12, 64, "Pike", "s.game.talk?.name === 'Pike'");
  // Off the plot and back: the land is at its start again.
  await tab.eval(`agentGalaxy.walk(0, 0.5).then(() => 1)`);
  await waitFor(tab, "next door", `!${STATE}.game?.deep`, 10_000, STATE);
  await tab.eval(`agentGalaxy.walk(0, -0.5).then(() => 1)`);
  await waitFor(tab, "the village again", `((s) => s.game && !s.game.deep && !s.game.counts.oil)(${STATE})`, 20_000, STATE);
  expect(tab.noise.filter((l) => !l.startsWith("HTTP "))).toEqual([]);
});
