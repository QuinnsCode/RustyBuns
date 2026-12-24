// The journey through the running app: `bun run dev`'s server, the page open in headless Chrome, and an agent calling
// its tools over the relay's HTTP door. An edit changes the world in the sealed frame, an edit that matches twice is
// refused, and a world written with @world/kit runs there with no errors and hears where a visitor walks.
// The kit's three.js comes from the app's own server, as it does for a person.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { arr, bool, num, obj, opt, str } from "@rustybuns/util/guard";
import { join } from "node:path";
import { chromeStartMs, launchChrome, load, openTab, type Tab, waitFor } from "../../../scripts/chrome.ts";
import { UNCHECKED } from "../src/home.ts";
import { GLTF_PATH, THREE_PATH } from "../src/kitLibs.ts";
import { FIND, REPLACE, triangle, VILLAGE, WORLD } from "./session.ts";

setDefaultTimeout(60_000);

const ROOM = "kitjourney0001";
const Reply = obj({ ok: opt(bool()), error: opt(str(2000)), errors: opt(arr(str(600), 20)), said: opt(arr(str(600), 20)) });
let server: ReturnType<typeof Bun.spawn<"ignore", "pipe", "inherit">>, chrome: Awaited<ReturnType<typeof launchChrome>>, tab: Tab, origin = "";

const call = async (name: string, args: unknown = {}) =>
  Reply(await (await fetch(`${origin}/api/r/${ROOM}/tools/${name}`, { method: "POST", body: JSON.stringify(args) })).json());

/** page_read until the frame has said `line`, then everything it said. */
async function heard(line: string, ms = 45_000) {
  const end = Date.now() + ms;
  for (;;) {
    const said = (await call("page_read")).said ?? [];
    if (said.some((s) => s.includes(line))) return said;
    if (Date.now() > end) throw new Error(`the frame never said "${line}": it said ${said.join(" | ")}`);
    await Bun.sleep(200);
  }
}

beforeAll(async () => {
  server = Bun.spawn(["bun", "scripts/dev.ts", "--port", "0", "--with-parent"], { cwd: join(import.meta.dir, ".."), stdout: "pipe", stderr: "inherit", stdin: "ignore" });
  const out = server.stdout.getReader();
  for (let text = ""; !origin;) {
    const { value, done } = await out.read();
    if (done) throw new Error(`the dev server stopped: ${text}`);
    text += new TextDecoder().decode(value);
    origin = text.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0] ?? "";
  }
  chrome = await launchChrome();
  tab = await openTab(chrome.cdp, { w: 1000, h: 700 });
  await load(chrome.cdp, tab, `${origin}/r/${ROOM}`, 500);
  // Until the page's socket is up the room answers by itself (a 409, or its saved world with UNCHECKED): a write then
  // races the page coming up, and one can be lost (#7136). Wait for the page's own answer.
  for (const end = Date.now() + 30_000; !(await call("page_read")).said?.every((s) => s !== UNCHECKED); await Bun.sleep(200)) {
    if (Date.now() > end) throw new Error("the page never reached the relay");
  }
}, chromeStartMs + 60_000);
afterAll(() => { chrome?.stop(); server?.kill(); });

test("page_edit_file changes one place and the world reloads with it; two matches are refused with the count", async () => {
  expect(await call("page_edit_file", { path: "world.js", find: `sky("night");`, replace: `sky("night");\nconsole.error("edited");` })).toMatchObject({ ok: true });
  await heard("edited");
  const twice = await call("page_edit_file", { path: "world.js", find: "size: [", replace: "" });
  expect(twice.error).toContain("matches 2 places in world.js");
  // Undo takes an edit back like any other change.
  expect(await call("page_undo")).toMatchObject({ ok: true });
  await heard("no errors");
});

test("a world written with @world/kit runs in the sealed frame with no errors and hears a visitor walk", async () => {
  // Its own lines, plus two that report back: one after frames were drawn, one on a visitor.
  const probe = `\nimport { onPlayer, every } from "@world/kit";\nonPlayer((p, at) => console.error("visitor " + JSON.stringify([p, at && [at.x, at.z]])));\nlet n = 0;\nevery(() => { if (++n === 5) console.error("drew"); });\n`;
  expect(await call("page_write_file", { path: "world.js", text: WORLD + probe })).toMatchObject({ ok: true });
  expect(await heard("drew")).toEqual(["error: drew"]);
  await tab.eval(`document.querySelector("iframe.world").contentWindow.postMessage({ agentworld: true, player: { x: 0.75, z: 0.5 } }, "*")`);
  expect(await heard("visitor")).toEqual(["error: drew", `error: visitor [{"x":0.75,"z":0.5},[50,0]]`]);
});

test("a world built from the kit's building blocks runs with no errors, walls off its buildings, and reacts to a visitor", async () => {
  // Every block once, placed by the plot's size, as an AI would write a small inventive world.
  const text = `import { SIZE, world, ground, sky, building, voxels, sprite, creature, sign, streets, path, box, block, near, every } from "@world/kit";
world();
sky("night");
ground();
const blocks = streets();
building({ x: SIZE / 4, z: -SIZE / 4, w: 12, d: 10, h: 14, color: "#123456" });
building({ x: blocks[0].x, z: blocks[0].z, roof: "flat" });
voxels([["sss", "s.s", "sss"], ["p.p", "...", "p.p"], ["rrr", "rrr", "rrr"]], { s: "#9a958c", p: "#6b4426", r: "#8c3b2e" }, { x: -SIZE / 4, z: SIZE / 4, size: 1.5 });
box({ x: -SIZE * 0.3, z: -SIZE * 0.3, color: "#abcdef" });
block(SIZE * 0.3, SIZE * 0.3, 6, 6);
path([[-SIZE * 0.4, SIZE * 0.3], [-SIZE * 0.1, SIZE * 0.3], [-SIZE * 0.1, SIZE * 0.1]]);
sprite([[".r.", "rrr", "r.r"], ["r.r", "rrr", ".r."]], { r: "#ff3d8b" }, { x: 5, z: 12 });
creature({ sprite: ["g.g", "ggg"], palette: { g: "#9a97a5" }, flee: 10 });
creature({ voxels: [["bb", "bb"], ["hh", ".."]], palette: { b: "#a8743f", h: "#b9824a" }, follow: 20 });
sign("Hello, neighbour!\\nCome in", { x: -8, z: 8 });
near(0, 0, SIZE * 0.06, () => console.error("walked up"), () => console.error("walked off"));
let n = 0;
every(() => { if (++n === 5) console.error("blocks drew"); });
`;
  // The grid goes to the page with the land, which the page asks the world for.
  await tab.eval(`(window.__solid = null, addEventListener("message", (e) => { if (e.data?.kind === "land" && e.data.land?.solid) window.__solid = e.data.land.solid; }), true)`);
  expect(await call("page_write_file", { path: "world.js", text })).toMatchObject({ ok: true });
  expect(await heard("blocks drew")).toEqual(["error: blocks drew"]);
  // Where nobody can stand, 32 by 32 across the plot: the building and the box are walls, the street is not.
  await waitFor(tab, "the land with its walls", `(document.querySelector("iframe.world").contentWindow.postMessage({ agentworld: true, ask: "land" }, "*"), !!window.__solid)`);
  const grid = await tab.eval<string | null>("window.__solid");
  expect(grid).toMatch(/^[01]{1024}$/);
  const at = (x: number, z: number) => grid![Math.floor(z * 32) * 32 + Math.floor(x * 32)];
  expect([at(0.75, 0.25), at(0.2, 0.2), at(0.8, 0.8), at(0.5, 0.7)]).toEqual(["1", "1", "1", "0"]);
  await tab.eval(`document.querySelector("iframe.world").contentWindow.postMessage({ agentworld: true, player: { x: 0.5, z: 0.52 } }, "*")`);
  expect(await heard("walked up")).toEqual(["error: blocks drew", "error: walked up"]);
  await tab.eval(`document.querySelector("iframe.world").contentWindow.postMessage({ agentworld: true, player: null }, "*")`);
  expect(await heard("walked off")).toEqual(["error: blocks drew", "error: walked up", "error: walked off"]);
});

test("a land built from every placed part runs with no errors, walls off its buildings, and stands in 3D in the shapes the galaxy gets", async () => {
  // Each part in its own colour, so the shapes the page gets back show each one is there.
  const PLACED = {
    tower: [-70, -70], barn: [-40, -70], tent: [-10, -70], windmill: [20, -70], lighthouse: [55, -70], well: [-70, -35],
    fountain: [-40, -35], campfire: [-10, -35], bench: [10, -35], streetlight: [25, -35], ferris: [-50, 10], car: [-10, 10], balloon: [10, 0],
  };
  const colour = (n: number) => `#${(0x2050a0 + n * 0x030507).toString(16)}`;
  const parts = Object.entries(PLACED).map(([name, [x, z]], n) => `${name}({ x: ${x}, z: ${z},${name === "windmill" ? " turn: 0.6," : ""} color: "${colour(n)}" });`);
  const n = parts.length;
  const text = `import { world, ground, sky, water, tower, barn, tent, windmill, lighthouse, well, fountain, campfire, bench, streetlight, ferris, car, balloon, boat, bridge, fence, palms, pines, bushes, mushrooms, every } from "@world/kit";
world();
sky("night");
ground({ type: "grass" });
water({ x: 60, z: 60, width: 60, depth: 60 });
${parts.join("\n")}
boat({ x: 60, z: 60, color: "${colour(n)}" });
bridge({ x: 15, z: 45, color: "${colour(n + 1)}" });
fence([[-80, 40], [-40, 40], [-40, 80]], { color: "${colour(n + 2)}" });
palms(10, { color: "${colour(n + 3)}" }); pines(10, { color: "${colour(n + 4)}" });
bushes(10, { color: "${colour(n + 5)}" }); mushrooms(10, { color: "${colour(n + 6)}" });
car({ x: 0, z: 70, route: [[-20, 70], [20, 70], [20, 85]] });
let k = 0;
every(() => { if (++k === 5) console.error("parts drew"); });
`;
  await tab.eval(`(window.__land = null, addEventListener("message", (e) => { if (e.data?.kind === "land") window.__land = e.data.land; }), true)`);
  expect(await call("page_write_file", { path: "world.js", text })).toMatchObject({ ok: true });
  expect(await heard("parts drew")).toEqual(["error: parts drew"]);
  await waitFor(tab, "the land as shapes", `(document.querySelector("iframe.world").contentWindow.postMessage({ agentworld: true, ask: "land" }, "*"), !!window.__land)`);
  const land = obj({ parts: arr(obj({ c: str(9), a: opt(num(0, 63)) }), 300), moves: arr(obj({ yaw: opt(num(-4, 4)), spin: opt(num(-6, 6)) }), 64), solid: str(1024) })(await tab.eval("window.__land"));
  const shown = new Set(land.parts.map((p) => p.c));
  expect(Array.from({ length: n + 7 }, (_, i) => colour(i)).filter((c) => !shown.has(c))).toEqual([]);
  // The windmill's sails, the Ferris wheel, its eight cabins and the car on a route go as movers, so they turn there too.
  expect([land.moves.length, new Set(land.parts.flatMap((p) => p.a ?? [])).size]).toEqual([11, 11]);
  // The windmill stands at a slant, and its sails turn about the way it faces.
  expect(land.moves.filter((m) => m.spin && Math.abs((m.yaw ?? 0) - 0.6) < 0.001)).toHaveLength(1);
  // The tower's footprint is a wall; the bench's spot is not.
  const at = (x: number, z: number) => land.solid[Math.floor((z / 200 + 0.5) * 32) * 32 + Math.floor((x / 200 + 0.5) * 32)];
  expect([at(-70, -70), at(10, -35)]).toEqual(["1", "0"]);
});

test("Undo pressed before the agent's world has loaded: world_build says the world changed, not ok", async () => {
  // The person's click lands as soon as the frame is given the agent's world, before it can have loaded it.
  await tab.eval(`(() => { const seen = new MutationObserver(() => {
    if (!document.querySelector("iframe.world")?.srcdoc.includes("undoneworld")) return;
    seen.disconnect();
    // A made world's console has no Undo button: a person's Undo is in Cmd+K.
    void __commands.run("page_undo_last", {});
  }); seen.observe(document.body, { subtree: true, childList: true, attributes: true }); })()`);
  expect(await call("world_build", { code: "// undoneworld" })).toMatchObject({ ok: false, errors: [expect.stringContaining("the world changed before this loaded")] });
});

// The build doors answer from the real frame, in the same reply: no page_read after them.
test("each door builds the village in the frame with no errors, and a mistake comes back in the same reply", async () => {
  const api = `${origin}/api/r/${ROOM}`;
  const post = async (path: string, body: string) => (await fetch(`${api}${path}`, { method: "POST", body })).text();
  const clean = { ok: true, errors: [] };
  // A: write, then look.
  expect(await call("page_write_file", { path: "world.js", text: VILLAGE })).toMatchObject({ ok: true });
  expect(await heard("no errors")).toHaveLength(1);
  // B (and C, whose curl lines are these routes), then D.
  expect(JSON.parse(await post("/tools/world_build", JSON.stringify({ code: VILLAGE })))).toEqual(clean);
  expect(JSON.parse(await post("/tools/world_edit", JSON.stringify({ find: FIND, replace: REPLACE })))).toEqual(clean);
  expect(await post("/build", VILLAGE)).toBe("ok\n");
  const mistake = `${VILLAGE}\nnope();`;
  expect(JSON.parse(await post("/tools/world_build", JSON.stringify({ code: mistake })))).toMatchObject({ ok: false, errors: [expect.stringContaining("nope is not defined")] });
  await post("/build", VILLAGE);
  expect(await post("/build", mistake)).toContain("nope is not defined");
  expect((await fetch(`${api}/socket`, { headers: { origin: "https://evil.example" } })).status).toBe(403);
  expect((await fetch(`${origin}/api/r/NOPE/build`, { method: "POST", body: VILLAGE })).status).toBe(404);
});

test("the kit's three.js and GLTFLoader come from this app alone, and a world naming three's esm.sh address gets the same one", async () => {
  expect((await fetch(`${origin}/api/r/${ROOM}/files/near.glb`, { method: "PUT", body: triangle() })).ok).toBe(true);
  const text = `import * as MINE from "https://esm.sh/three@0.170.0";
import { model, every, THREE } from "@world/kit";
const near = model("near.glb");
let told = false;
every(() => {
  if (told || !near.children.length) return;
  told = true;
  const from = performance.getEntriesByType("resource").map((r) => new URL(r.name)).filter((u) => u.protocol.startsWith("http"));
  console.error("libraries " + JSON.stringify([MINE.Mesh === THREE.Mesh, from.map((u) => u.origin + u.pathname).sort()]));
});`;
  expect(await call("page_write_file", { path: "world.js", text })).toMatchObject({ ok: true });
  expect(await heard("libraries")).toEqual([`error: libraries ${JSON.stringify([true, [`${origin}${GLTF_PATH}`, `${origin}${THREE_PATH}`]])}`]);
});

/** The smallest .glb that shows something: one triangle, 2 wide and 4 tall. */
test("a world shows a .glb the room keeps, h units tall, and says so when the room keeps no such file", async () => {
  expect((await fetch(`${origin}/api/r/${ROOM}/files/hero.glb`, { method: "PUT", body: triangle() })).ok).toBe(true);
  const text = `import { model, every, THREE } from "@world/kit";
const hero = model("hero.glb", { x: 10, z: 20, h: 12 });
model("nobody.glb");
let told = false;
every(() => {
  if (told || !hero.children.length) return;
  told = true;
  const box = new THREE.Box3().setFromObject(hero);
  console.error("stands " + JSON.stringify([box.min.toArray(), box.max.toArray()].map((v) => v.map(Math.round))));
});`;
  expect(await call("page_write_file", { path: "world.js", text })).toMatchObject({ ok: true });
  await heard("stands");
  expect((await heard("nobody")).sort()).toEqual(["error: model nobody.glb: the room keeps no nobody.glb", "error: stands [[7,0,20],[13,12,20]]"]);
});

test("every shaped ground, cut by a peak, a lake and a river, has heightAt on its mesh; wavy water, fish and swimmers run with no errors", async () => {
  const text = `import { ground, peak, lake, river, water, fish, swimmers, trees, heightAt, every } from "@world/kit";
let worst = 0;
const off = (m) => { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) worst = Math.max(worst, Math.abs(p.getY(i) - heightAt(p.getX(i), p.getZ(i)))); };
for (const type of ["valley", "mountains", "coast", "canyon", "terraces"]) off(ground({ type, seed: 3 }));
const land = ground({ type: "island" });
peak({ x: -10, z: -10 });
lake({ x: 20, z: 10, r: 10 });
river([[-30, -40], [-5, 0], [10, 50]]);
off(land);
water({ waves: true, current: [2, 1] });
const shoal = fish(20), pods = [swimmers("ducks"), swimmers("dolphins"), swimmers("whale")];
trees(40);
let n = 0;
every(() => { if (++n === 5) console.error("ground " + JSON.stringify([worst < 1e-4, !!shoal, pods.map((p) => p.length > 0)])); });`;
  expect(await call("page_write_file", { path: "world.js", text })).toMatchObject({ ok: true });
  expect(await heard("ground")).toEqual(["error: ground [true,true,[true,true,true]]"]);
});

test("a visitor steers a kit world: the pan starts at half its orbit, arrows, keys and the trackball move it, and reset brings it back", async () => {
  const text = `import { world, ground, every } from "@world/kit";\nworld({ orbit: 0.4 });\nground({ type: "hills" });\nlet n = 0;\nevery(() => { if (++n === 5) console.error("steer"); });`;
  expect(await call("page_write_file", { path: "world.js", text })).toMatchObject({ ok: true });
  await heard("steer");
  const Camera = obj({ yaw: num(-1e6, 1e6), angle: num(0, 90), speed: num(-10, 10), speeds: arr(num(-10, 10), 8), x: num(-500, 500), y: num(-500, 500), z: num(-500, 500) });
  const steer = async (camera: unknown) => Camera(await tab.eval(`new Promise((done) => {
    addEventListener("message", function on(e) { if (e.data?.kind === "camera") { removeEventListener("message", on); done(e.data.camera); } });
    document.querySelector("iframe.world").contentWindow.postMessage({ agentworld: true, camera: ${JSON.stringify(camera)} }, "*");
  })`));
  const first = await steer("north");
  expect([first.speed, first.speeds]).toEqual([0.2, [0, 0.1, 0.2, 0.4, 0.8]]);
  // Up is away from the camera, which starts south of the middle: north is toward -z.
  expect(first.z).toBeLessThan(0);
  expect((await steer({ key: "PageUp" })).y).toBeGreaterThan(0);
  expect((await steer({ key: "-" })).speed).toBe(0.1);
  expect((await steer("faster")).speed).toBe(0.2);
  expect((await steer({ drag: [0, 40] })).angle).toBeGreaterThan(38);
  expect(await steer("reset")).toMatchObject({ angle: 38, speed: 0.2, x: 0, y: 0, z: 0 });
});

test("the About page ends in the shared links, this year's © and the way back to QNTBR", async () => {
  await load(chrome.cdp, tab, `${origin}/about`, 500);
  expect(await tab.eval<string>(`document.querySelector(".site-foot").innerText`)).toContain(`© ${new Date().getFullYear()}`);
  expect(await tab.eval<boolean>(`!!document.querySelector('.site-foot a[href="https://qntbr.com"]')`)).toBe(true);
});
