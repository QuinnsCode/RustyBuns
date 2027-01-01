// At low graphics nobody in a room wears a hard dark band across their face (#8668): the real brick room's lights on the
// real figure, drawn in headless Chrome at spots all over the room, and each face's pixels read back.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: software GL on CI compiles the room's shaders
useBrowser();

/** One face, `at` this spot: the share of it that is far darker than its lit part (eyes, brows and lips always are). */
interface Seen { at: [number, number]; dark: number }
const DRAW = `(async () => {
  const [THREE, { figure }, { defaultAvatar }, { dress }, { preset }, { ROOMS }] = await Promise.all([import("/@id/three"), import("/src/studio/figure.ts"), import("/@id/@rustybuns/util/avatar"),
    import("/src/studio/look.ts"), import("/src/studio/graphics.ts"), import("/src/studio/rooms/index.ts")]);
  const r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(12, 1, 0.1, 10), def = ROOMS["stone-room"];
  const look = dress(r, scene, cam, def, preset("low")); look.resize(128, 128);
  const h = figure({ ...defaultAvatar("Ada"), skin: "#f3cfb3", hat: "none", glasses: "none", beard: "none" }, null).group; scene.add(h); h.updateMatrixWorld(true);
  const head = h.getObjectByName("head").getWorldPosition(new THREE.Vector3()).y + 0.08;
  const out = [], gl = r.getContext(), size = gl.drawingBufferWidth, px = new Uint8Array(size * size * 4), k = size / 128;
  for (const x of [-0.25, 0, 0.25]) for (const z of [-0.25, 0, 0.25]) {
    h.position.set(x * def.size.w, 0, z * def.size.d); h.updateMatrixWorld(true);
    const at = h.position; cam.position.set(at.x, head, at.z - 1.5); // a figure faces -z
    cam.lookAt(at.x, head, at.z);
    look.render(cam); gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const face = []; for (let y = 40; y < 84; y++) for (let c = 48; c < 80; c++) { const i = (Math.floor(y * k) * size + Math.floor(c * k)) * 4; face.push(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]); }
    const lit = [...face].sort((a, b) => a - b)[Math.floor(face.length * 0.9)];
    out.push({ at: [at.x, at.z], dark: face.filter((v) => v < lit * 0.72).length / face.length });
  }
  return out;
})()`;

test.skipIf(!hasChrome)("a face in the brick room at low graphics has no dark band across it, wherever it stands", async () => {
  const tab = await openTab(chrome.cdp, { w: 400, h: 400 });
  try {
    await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
    const seen = (await tab.eval(DRAW)) as Seen[];
    expect(seen.length).toBe(9);
    expect(seen.filter((s) => s.dark > 0.15)).toEqual([]);
  } finally { await tab.close(); }
});
