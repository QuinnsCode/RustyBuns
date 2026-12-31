// One model as it is and on its sheet, same camera and light. `study(id, view)` draws the pair and says what each costs.
import * as THREE from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), ktx = new KTX2Loader().setTranscoderPath("/basis/").detectSupport(renderer), loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
document.body.append(renderer.domElement); renderer.setPixelRatio(1); renderer.info.autoReset = false;

/** The one shader change: a texel is looked up inside its cell, repeating there, with the mip taken from before the repeat. */
const CELL = `vec4 cellTex(sampler2D s, vec2 uv){ float c = floor(vCell * 16.0); vec2 g = fract(uv) * ${(1 - 2 / 32).toFixed(5)} + ${(1 / 32).toFixed(5)}; vec2 k = vec2(mod(c, 4.0), floor(c / 4.0)); return textureGrad(s, (k + g) * 0.25, dFdx(uv) * 0.234, dFdy(uv) * 0.234); }\n`;
function sheetMaterial(t: Record<"colour" | "normal" | "rough", THREE.Texture>, tone: boolean) {
  const m = new THREE.MeshStandardMaterial({ map: t.colour, normalMap: t.normal, roughnessMap: t.rough, metalnessMap: t.rough, metalness: 1, vertexColors: tone, side: THREE.DoubleSide });
  m.normalScale.setScalar(tone ? 0.55 : 0.6);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = "attribute vec2 uv1;\nvarying float vCell;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvCell = uv1.x;");
    sh.fragmentShader = "varying float vCell;\n" + CELL + sh.fragmentShader;
    for (const c of ["map_fragment", "normal_fragment_maps", "roughnessmap_fragment", "metalnessmap_fragment"] as const) sh.fragmentShader = sh.fragmentShader.replace(`#include <${c}>`, THREE.ShaderChunk[c].replaceAll("texture2D(", "cellTex("));
  };
  return m;
}
const sheets = new Map<string, ReturnType<typeof readSheet>>();
async function readSheet(id: string) {
  const one = async (k: string) => { const t = await ktx.loadAsync(`/out/${id}.${k}.ktx2`); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8; t.colorSpace = k === "colour" ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; };
  const [colour, normal, rough] = await Promise.all([one("colour"), one("normal"), one("rough")]);
  const bytes = [colour, normal, rough].reduce((s, t) => s + (t.mipmaps as { data: ArrayBufferView }[]).reduce((n, m) => n + m.data.byteLength, 0), 0);
  return { colour, normal, rough, bytes, format: colour.format };
}
type View = [dir: [number, number, number], near: number, aim: [number, number, number]];
const VIEWS: Record<string, Record<string, View>> = {
  bulwark: { whole: [[0.75, 0.5, 0.85], 0.8, [0, 0, 0]], close: [[0.6, 0.45, 0.9], 0.3, [0.15, 0.08, 0.15]] },
  frigate: { whole: [[0.75, 0.6, 0.85], 0.72, [0, 0, 0]], close: [[0.7, 0.55, 0.8], 0.3, [-0.02, 0.06, 0.05]] },
  "flatwoods-monster": { whole: [[1, 0.12, 0.55], 1.0, [0, 0, 0]], close: [[1, 0.1, 0.5], 0.5, [0, 0.25, 0]] },
};
async function study(id: string, view = "whole", w = 1600, h = 1000) {
  const beast = id === "flatwoods-monster", sheet = await (sheets.get(beast ? "mythic" : "fleet") ?? sheets.set(beast ? "mythic" : "fleet", readSheet(beast ? "mythic" : "fleet")).get(beast ? "mythic" : "fleet")!);
  const [now, after] = await Promise.all(["now", "atlas"].map(async (k) => (await loader.loadAsync(`/out/${id}.${k}.glb`)).scene));
  const [dir, near, aim] = VIEWS[id]![view]!, costs: { draws: number; tris: number }[] = [];
  renderer.setSize(w, h); renderer.setScissorTest(true); renderer.autoClear = false;
  for (const [i, model] of [now!, after!].entries()) {
    const scene = new THREE.Scene(); scene.background = new THREE.Color(beast ? 0x5d6a72 : 0x05070b);
    if (beast) { const sun = new THREE.DirectionalLight(0xfff0d8, 2.7); sun.position.set(5, 7, 6); scene.add(sun, new THREE.HemisphereLight(0xcfe2f2, 0x8a7a5a, 1.25)); }
    else { const sun = new THREE.DirectionalLight(0xffffff, 2.2), rim = new THREE.DirectionalLight(0x9fd8ff, 0.8); sun.position.set(600, 900, 400); rim.position.set(-800, 200, -600); scene.add(sun, rim, new THREE.HemisphereLight(0xcfe3ff, 0x1a1410, 0.9)); }
    scene.add(model); model.getObjectByName("far")?.removeFromParent();
    const skin = i ? sheetMaterial(sheet, beast) : null;
    model.traverse((o) => { if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return; if (o.material.name === "sheet") o.material = skin!; else if (o.material.name.startsWith("glow-")) o.material = new THREE.MeshBasicMaterial({ color: o.material.emissive }); });
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()).add(new THREE.Vector3(...aim).multiply(size)), r = size.length() / 2;
    const cam = new THREE.PerspectiveCamera(30, w / 2 / h, r / 100, r * 20); cam.position.copy(mid).addScaledVector(new THREE.Vector3(...dir).normalize(), (r / Math.sin(Math.PI / 12)) * near * (beast ? 0.95 : 1.25)); cam.lookAt(mid);
    renderer.setViewport((i * w) / 2, 0, w / 2, h); renderer.setScissor((i * w) / 2, 0, w / 2, h); renderer.info.reset(); renderer.clear(); renderer.render(scene, cam);
    costs.push({ draws: renderer.info.render.calls, tris: renderer.info.render.triangles });
  }
  return { id, now: costs[0], after: costs[1], textureBytes: sheet.bytes, format: sheet.format, errors: renderer.getContext().getError() };
}
Object.assign(window, { study });
document.title = "ready";
