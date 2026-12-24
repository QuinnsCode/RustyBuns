// The ready-made game, played start to win in the running app with no AI: a person loads "Lantern gate", the shut gate
// stops them, they find the five lanterns before the clock runs out, the gate opens and the flag wins. Then the same game
// on a signed-in person's plot, played in Agent Galaxy, which never runs the world's code.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { arr, bool, num, obj, str } from "@rustybuns/util/guard";
import { join } from "node:path";
import { chromeStartMs, launchChrome, load, openTab, type Tab, waitFor } from "../../../scripts/chrome.ts";
import { LANTERN_FILES } from "../src/lanterns.ts";
import { enterSigned, fakeEqosys, ROAM_OPEN, signIn } from "./eqosys-kit.ts";

setDefaultTimeout(30_000);
const Said = obj({ score: str(200), says: str(100, { min: 0 }), won: bool(), at: arr(num(-100, 100), 2, { min: 2 }) });
const FRAME = `document.querySelector("iframe.world").contentWindow`;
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
  // Small, as CI draws 3D on its processor, and the walker is only as quick as the frames.
  tab = await openTab(chrome.cdp, { w: 480, h: 360 });
}, chromeStartMs + 60_000);
afterAll(() => { chrome?.stop(); server?.kill(); eqosys.stop(); });

const now = async () => Said(await tab.eval("window.__game"));
/** Walk the kit's own visitor to each spot in turn, as a press on the ground there does. */
async function walk(...spots: [number, number][]) {
  for (const [x, z] of spots) {
    await waitFor(tab, `the walk to ${x}, ${z}`, `(${FRAME}.postMessage({ agentworld: true, walk: [${x}, ${z}] }, "*"), Math.hypot((window.__game?.at[0] ?? 999) - ${x}, (window.__game?.at[1] ?? 999) - ${z}) < 1.5)`, 20_000, "window.__game", 100);
  }
}

test("Lantern gate loads with no AI and plays from the start to the win", async () => {
  await load(chrome.cdp, tab, `${origin}/r/lanterngate01`, 500);
  await tab.eval(`(addEventListener("message", (e) => { if (e.data?.kind === "game") window.__game = e.data.game; }), true)`);
  await waitFor(tab, "the commands", "!!window.__commands");
  await tab.eval(`(void __commands.run("page_try_lantern_gate", {}), true)`);
  await waitFor(tab, "the game", "!!window.__game", 20_000);
  expect(await now()).toMatchObject({ score: "lantern 0/5 · flag 0/1 · 1:00", won: false, at: [0, 74] });

  await walk([-44, 52], [-76, 40], [-76, 10], [-66, 2]);
  expect((await now()).score).toStartWith("lantern 2/5");
  // The gate is still shut: a walk aimed through it at a slant slides along it, and never gets past.
  await walk([22, -4], [6, -34]);
  await waitFor(tab, "the slide along the gate", `(${FRAME}.postMessage({ agentworld: true, walk: [14, -60] }, "*"), window.__game.at[0] > 11)`, 10_000, "window.__game", 100);
  expect((await now()).at[1]).toBeGreaterThan(-39);
  await walk([22, -32], [70, -32], [70, -20], [52, 34]);
  expect(await now()).toMatchObject({ says: "A gate opens", won: false });
  await walk([20, 30], [0, -30], [0, -74]);
  expect(await now()).toMatchObject({ won: true, says: "You lit the garden. You win!" });
  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
}, 90_000); // slow: it walks the whole game at a walker's pace, 23 s on a Mac and 60 s where CI draws 3D on its processor

test("the same land in Agent Galaxy: its gate stops a walker, its lanterns open it and the flag wins there too", async () => {
  await tab.close();
  tab = await openTab(chrome.cdp, { w: 1000, h: 700 }, false, true);
  await load(chrome.cdp, tab, `${origin}/r/lanterngate02`, 0);
  await waitFor(tab, "the galaxy handle", "!!window.agentGalaxy");
  eqosys.as({ id: "u_ada", email: "ada@example.com", name: "Ada" });
  await signIn(tab, eqosys.url);
  // An AI's own copy of it: a ready-made world alone opens no galaxy.
  await tab.eval(`__commands.run("page_write_file", { path: "world.js", text: ${JSON.stringify(`${LANTERN_FILES["world.js"]}// mine\n`)} })`);
  await waitFor(tab, "the world made", ROAM_OPEN, 20_000);
  await enterSigned(tab);
  const STATE = "agentGalaxy.state()";
  await waitFor(tab, "the land with its game", `!!${STATE}.game`, 20_000, STATE);
  /** Walk to a spot on the plot, then until the game says so. */
  const to = async (x: number, z: number, what: string, expr: string) => {
    await tab.eval(`(({ pos }) => agentGalaxy.walk(${x / 200 + 0.5} - pos.x, ${z / 200 + 0.5} - pos.z))(${STATE}).then(() => 1)`);
    await waitFor(tab, what, `((s) => ${expr})(${STATE})`, 15_000, STATE);
  };
  // Nobody stands in a shut gate: the step into it isn't taken.
  await to(0, -30, "in front of the gate", "Math.abs(s.pos.z - 0.35) < 0.01");
  await to(0, -40, "stopped at the gate", "Math.abs(s.pos.z - 0.35) < 0.01");
  await to(-44, 52, "lantern 1", "s.game.counts.lantern === 1");
  // Halfway along a ghost's path: it comes by, and you are back at the start with your lantern still counted.
  await to(-37, 24, "the ghost", "s.game.says === 'Boo! Back to the start'");
  const caught = obj({ pos: obj({ x: num(0, 1), z: num(0, 1) }), game: obj({ counts: obj({ lantern: num(0, 5) }) }) })(await tab.eval(STATE));
  expect([(caught.pos.x - 0.5) * 200, (caught.pos.z - 0.5) * 200].map(Math.round)).toEqual([0, 74]);
  expect(caught.game.counts.lantern).toBe(1);
  let n = 1;
  for (const [x, z] of [[52, 34], [-66, 2], [22, -4], [70, -20]] as const) await to(x, z, `lantern ${++n}`, `s.game.counts.lantern === ${n}`);
  await to(0, -40, "through the open gate", "Math.abs(s.pos.z - 0.3) < 0.01");
  await to(0, -78, "the win", "s.game.won");
  expect(await tab.eval<string>(`document.querySelector(".galaxy-game").textContent`)).toContain("lantern 5/5");
  expect(tab.noise.filter((l) => !l.startsWith("HTTP "))).toEqual([]);
});
