// Every skin the character maker offers reads as a face in the painted look, under lamps far too strong and far too
// weak (#8647): the real figure, drawn in headless Chrome with the rooms' tone mapping, and its face's pixels read back.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: software GL on CI compiles the figure's shader
useBrowser();

/** The middle of one face in one light: how light it is (0 black, 1 white) and how strong its colour, against the colour picked. */
interface Look { skin: string; light: number; shade: boolean; lightness: number; chroma: number; picked: number }
const DRAW = `(async () => {
  const [THREE, { avatarBody }, { PARTS, randomAvatar }] = await Promise.all([import("/@id/three"), import("/@id/@rustybuns/models/human"), import("/@id/@rustybuns/util/avatar")]);
  let n = 5; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647, base = { ...randomAvatar(rnd), hat: "none", glasses: "none", beard: "none" };
  const r = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }); r.setSize(128, 128, false); r.setPixelRatio(1);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
  const out = [], gl = r.getContext(), px = new Uint8Array(128 * 128 * 4), lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lab = (rgb) => { const [R, G, B] = rgb.map((c) => lin(c / 255)), l = Math.cbrt(0.4122 * R + 0.5363 * G + 0.0815 * B), m = Math.cbrt(0.2119 * R + 0.6807 * G + 0.1074 * B), s = Math.cbrt(0.0883 * R + 0.2817 * G + 0.63 * B);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]; };
  for (const skin of PARTS.skin) {
    const h = avatarBody({ ...base, skin }), scene = new THREE.Scene(), key = new THREE.DirectionalLight("#fff", 1), sky = new THREE.HemisphereLight("#fff", "#888", 1);
    key.position.set(1.5, 2, 3); scene.add(h.root, key, sky); h.root.updateMatrixWorld(true);
    const at = h.headAt.clone(), cam = new THREE.PerspectiveCamera(12, 1, 0.1, 10); cam.position.set(0, at.y, 1.5); cam.lookAt(at);
    for (const [light, shade] of [[0, false], [0.03, false], [1, false], [20, false], [0.1, true], [1, true]]) {
      key.intensity = shade ? 0 : 2.2 * light; sky.intensity = 0.7 * light; r.render(scene, cam);
      gl.readPixels(0, 0, 128, 128, gl.RGBA, gl.UNSIGNED_BYTE, px);
      const face = []; for (let y = 44; y < 84; y++) for (let x = 48; x < 80; x++) { const i = (y * 128 + x) * 4; face.push(lab([px[i], px[i + 1], px[i + 2]])); }
      const mid = (k) => face.map((c) => c[k]).sort((a, b) => a - b)[face.length >> 1], want = lab([1, 3, 5].map((i) => parseInt(skin.slice(i, i + 2), 16)));
      out.push({ skin, light, shade, lightness: mid(0), chroma: Math.hypot(mid(1), mid(2)), picked: Math.hypot(want[1], want[2]) });
    }
    h.dispose();
  }
  r.dispose(); return out;
})()`;

test.skipIf(!hasChrome)("every skin keeps its colour under strong lamps, and shows a face in a dim room", async () => {
  const tab = await openTab(chrome.cdp, { w: 400, h: 400 });
  try {
    await load(chrome.cdp, tab, `${vite.url}rooms.html`, 0);
    const all = (await tab.eval(DRAW)) as Look[], of = (skin: string, light: number, shade = false) => all.find((l) => l.skin === skin && l.light === light && l.shade === shade)!;
    const skins = [...new Set(all.map((l) => l.skin))];
    expect(skins.length).toBeGreaterThan(1);
    // every miss is kept and shown with its number, so one run tells the whole story
    const misses: string[] = [], over = (what: string, got: number, limit: number) => { if (!(got > limit)) misses.push(`${what}: ${got.toFixed(3)}, wants over ${limit}`); };
    const under = (what: string, got: number, limit: number) => { if (!(got < limit)) misses.push(`${what}: ${got.toFixed(3)}, wants under ${limit}`); };
    for (const skin of skins) {
      const [none, dim, room, strong] = [0, 0.03, 1, 20].map((light) => of(skin, light)) as [Look, Look, Look, Look];
      under(`${skin} under strong lamps isn't white`, strong.lightness, 0.91);
      over(`${skin} keeps its colour under strong lamps`, strong.chroma / strong.picked, 0.6);
      over(`${skin} shows in a dim room`, dim.lightness, 0.2);
      // and the room still sets the mood: dimmer is darker, and with no light at all a face doesn't glow
      over(`${skin} is darker in a dim room`, room.lightness - dim.lightness, 0.04);
      over(`${skin} is lighter under strong lamps`, strong.lightness - room.lightness, 0);
      under(`${skin} with the lights out`, none.lightness, 0.05);
    }
    // a darker skin stays the darker one beside a paler; and in shade, where most of a face sits in a dim room, the four
    // darker skins are still told apart
    for (let i = 1; i < 6; i++) {
      const paler = skins[i - 1]!, darker = skins[i]!, apart = (light: number, shade: boolean) => of(paler, light, shade).lightness - of(darker, light, shade).lightness;
      for (const light of [0.03, 1, 20]) over(`${paler} is paler than ${darker} at light ${light}`, apart(light, false), 0);
      if (i > 2) for (const light of [0.1, 1]) over(`${paler} and ${darker} are told apart in shade at light ${light}`, apart(light, true), 0.035);
    }
    expect(misses).toEqual([]);
  } finally { await tab.close(); }
});
