// The titan bench: `?titan=<id>` stands one titan in its own sea or snowfield, moving at its real speed, with a 2 m
// person for scale. Buttons pick the titan, its phase, a bite and a turn; `mythicMasters.titan` is the same for an agent,
// and can step it frame by frame, so scripts/titan-strip.ts films a move and lays the frames out side by side.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";
import { TITAN_IDS, titanModel, type Phase, type Titan, type TitanId } from "./index.ts";
import { NOISE } from "./skin.ts";

const PHASES: readonly Phase[] = ["omen", "rise", "hunt", "leave"];
/** Where the camera stands, in the titan's own metres (it travels with it): from, and what it looks at. `person` stands behind the 2 m person. */
type View = "side" | "front" | "three-quarter" | "head" | "person" | "above";
const SPEED: Record<TitanId, number> = { megalodon: 12, leviathan: 14, "blue-ox": 7 };
const VIEWS: Record<TitanId, Record<View, readonly [from: readonly [number, number, number], at: readonly [number, number, number], fov: number]>> = {
  megalodon: { side: [[-2, 12, 74], [-2, 3, 0], 45], front: [[72, 9, 12], [0, 4, 0], 40], "three-quarter": [[52, 16, 46], [0, 3, 0], 45], head: [[44, 5, 22], [20, 1, 0], 40], person: [[34, 3.4, 40], [4, 6, 0], 60], above: [[-2, 95, 14], [-2, 0, 0], 45] },
  leviathan: { side: [[-70, 40, 215], [-60, 14, 0], 50], front: [[180, 26, 40], [20, 20, 0], 40], "three-quarter": [[128, 38, 105], [-20, 16, 0], 50], head: [[92, 38, 34], [46, 24, 0], 45], person: [[86, 3.6, 62], [28, 20, 0], 62], above: [[-60, 250, 60], [-70, 0, 0], 55] },
  "blue-ox": { side: [[8, 45, 175], [8, 46, 0], 42], front: [[190, 36, 20], [0, 46, 0], 40], "three-quarter": [[135, 40, 115], [5, 46, 0], 44], head: [[122, 58, 46], [64, 56, 0], 44], person: [[92, 2.6, 60], [28, 46, 0], 68], above: [[10, 190, 90], [0, 50, 0], 45] },
};

export function titanBench(scene: THREE.Scene, camera: THREE.PerspectiveCamera, hud: HTMLElement, first: string | null) {
  const stage = new THREE.Group(), sun = new THREE.DirectionalLight(0xfff0dc, 1.5), hemi = new THREE.HemisphereLight(0xbfd6ea, 0x4a5a5a, 0.85), sky = 0x9db8c8;
  scene.add(stage); stage.add(sun, sun.target, hemi);
  scene.background = new THREE.Color(sky); scene.fog = new THREE.Fog(sky, 500, 3800);
  // the floor: a sea of the world's colour and clearness, or snow with pines to walk past
  const floorU = { uTime: { value: 0 } };
  const floor = (land: boolean) => {
    const m = new THREE.MeshStandardMaterial({ color: land ? 0xc4d0dc : 0x1f5468, roughness: land ? 0.9 : 0.25, transparent: !land, opacity: land ? 1 : 0.82 });
    m.customProgramCacheKey = () => `titan-floor-${land}`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, floorU);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW = ( modelMatrix * vec4( position, 1.0 ) ).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vW; uniform float uTime;\n${NOISE}`)
        .replace("#include <color_fragment>", `#include <color_fragment>\nfloat px = length( fwidth( vW ) ), n1 = tFbm( vec3( vW.xz * vec2( 1.0, 0.6 ), uTime * ${land ? "0.0" : "0.5"} ), ${land ? "0.03" : "0.12"}, px ); diffuseColor.rgb *= 0.72 + 0.56 * n1;`);
    };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), m);
    mesh.renderOrder = land ? 0 : 1;
    return mesh;
  };
  const sea = floor(false), snow = floor(true);
  // a person, 2 m to the hat, on a raft of planks (or the snow), and a pole marked every 10 m
  const person = new THREE.Group(), part = (g: THREE.BufferGeometry, color: number, y: number) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.8 })); m.position.y = y; person.add(m); return m; };
  part(new THREE.CylinderGeometry(0.17, 0.22, 0.85, 8), 0x3b4a66, 0.43); part(new THREE.CapsuleGeometry(0.24, 0.45, 4, 10), 0xc9472f, 1.15); part(new THREE.SphereGeometry(0.16, 12, 10), 0xd8a47c, 1.68); part(new THREE.CylinderGeometry(0.15, 0.26, 0.2, 10), 0x4a3a2a, 1.88);
  const raft = part(new THREE.BoxGeometry(4.4, 0.3, 3), 0x8a6a48, -0.16);
  const markers = new THREE.InstancedMesh(new THREE.ConeGeometry(2, 9, 7).translate(0, 4.5, 0), new THREE.MeshStandardMaterial({ color: 0x3c6148, roughness: 0.9 }), 90), M = new THREE.Matrix4();
  for (let i = 0; i < 90; i++) { const side = i % 2 ? 1 : -1; markers.setMatrixAt(i, M.makeTranslation(((i * 137) % 900) - 450, 0, side * (75 + ((i * 53) % 260)))); }
  markers.frustumCulled = false;
  stage.add(sea, snow, person, markers);

  let id: TitanId = "megalodon", titan: Titan | null = null, phase: Phase = "hunt", view: View = "three-quarter", jaw = 0, auto = true, turn = 0, speed = 0, yaw = 0, time = 0, held = false, orbit = { yaw: 0, up: 0, near: 1 };
  const from = new THREE.Vector3(), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const wasFov = camera.fov, wasFar = camera.far;
  const state = () => {
    let draws = 0, triangles = 0;
    titan?.group.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const g: THREE.BufferGeometry = o.geometry; draws++; triangles += ((g.index?.count ?? 0) / 3) * (o instanceof THREE.InstancedMesh ? o.count : g instanceof THREE.InstancedBufferGeometry ? (g.getAttribute("aAt") ?? g.getAttribute("aWay")).count : 1); });
    const mouth = titan?.group.getObjectByName("mouth")?.position;
    return { id, phase, view, speed, turn, jaw, time, held, length: titan?.length ?? 0, draws, triangles, mouth: mouth ? [mouth.x, mouth.y, mouth.z] : null };
  };
  /** `fresh` builds it again, so a film starts from the same still. */
  function show(next: TitanId = id, to: Phase = phase, fresh = false) {
    if (next !== id || !titan || fresh) { titan?.dispose(); id = next; titan = titanModel(id); stage.add(titan.group); yaw = turn = time = 0; }
    phase = to; speed = SPEED[id];
    const land = id === "blue-ox";
    snow.visible = markers.visible = land; sea.visible = raft.visible = !land;
    draw(); return state();
  }
  const place = () => {
    const [f, a, fov] = VIEWS[id][view];
    at.set(...a); from.set(...f).sub(at); if (camera.aspect < 1) from.multiplyScalar(1.5);
    from.multiplyScalar(orbit.near).applyAxisAngle(up, orbit.yaw); from.y = Math.max(from.y + orbit.up * from.length(), 1.2 - at.y);
    from.add(at).applyAxisAngle(up, -yaw).add(titan!.group.position); at.applyAxisAngle(up, -yaw).add(titan!.group.position);
    if (from.y < 1.2) from.y = 1.2;
    camera.position.copy(from); camera.lookAt(at); camera.far = 9000; camera.fov = fov; camera.updateProjectionMatrix();
  };
  function step(dt: number) {
    if (!titan) return;
    const v = phase === "omen" && id === "blue-ox" ? 0 : speed, g = titan.group;
    time += dt; floorU.uTime.value += dt; yaw += turn * dt;
    // a bite every six seconds, unless someone else has hold of the jaw
    if (auto) { const t = time % 6; jaw = phase === "omen" ? 0 : t < 0.9 ? Math.sin((t / 0.9) * Math.PI * 0.5) : t < 1.3 ? 1 : Math.max(0, 1 - (t - 1.3) / 0.25); }
    g.position.x += Math.cos(yaw) * v * dt; g.position.z += Math.sin(yaw) * v * dt; g.rotation.y = -yaw;
    titan.update(dt, { speed: v, phase, jaw, turn });
  }
  function frame() {
    if (!titan) return;
    const g = titan.group.position;
    for (const m of [sea, snow]) m.position.set(g.x, 0, g.z);
    markers.position.set(Math.round(g.x / 900) * 900, 0, g.z);
    const [f, a] = VIEWS[id].person;
    person.position.set(f[0] + (a[0] - f[0]) * 0.13 + 0.8, sea.visible ? 0.55 + Math.sin(time) * 0.15 : 0, f[2] + (a[2] - f[2]) * 0.13).applyAxisAngle(up, -yaw).add(g); person.rotation.y = -yaw - 2.2;
    sun.position.set(g.x - 160, 260, g.z + 190); sun.target.position.copy(g);
    place();
  }
  const draw = () => {
    const row = (name: string, all: readonly string[], now: string) => all.map((x) => `<button data-${name}="${x}" aria-pressed="${x === now}">${x}</button>`).join("");
    hud.innerHTML = `<div class="shelf titan-bench" style="margin-right:56px;pointer-events:auto">${row("titan", TITAN_IDS, id)}<span>${Math.round(titan?.length ?? 0)} m</span>${row("phase", PHASES, phase)}${row("view", Object.keys(VIEWS[id]), view)}<button data-turn aria-pressed="${turn !== 0}">turn</button></div>`;
  };
  const click = (e: MouseEvent) => {
    const b = e.target instanceof Element ? e.target.closest("button") : null; if (!b || !hud.contains(b)) return;
    const t = TITAN_IDS.find((x) => x === b.dataset.titan), p = PHASES.find((x) => x === b.dataset.phase), v = (Object.keys(VIEWS[id]) as View[]).find((x) => x === b.dataset.view);
    if (t) show(t); else if (p) show(id, p); else if (v) { view = v; orbit = { yaw: 0, up: 0, near: 1 }; draw(); } else if (b.dataset.turn !== undefined) { turn = turn ? 0 : 0.08; draw(); }
  };
  const drag = (e: PointerEvent) => { if (e.buttons && e.target instanceof HTMLCanvasElement) { orbit.yaw -= e.movementX * 0.006; orbit.up = clamp(orbit.up + e.movementY * 0.004, -0.6, 1.2); } };
  const wheel = (e: WheelEvent) => { if (e.target instanceof HTMLCanvasElement) orbit.near = clamp(orbit.near * Math.exp(e.deltaY * 0.001), 0.08, 5); };
  hud.addEventListener("click", click); addEventListener("pointermove", drag); addEventListener("wheel", wheel, { passive: true });
  show(TITAN_IDS.find((x) => x === first) ?? "megalodon", "hunt");
  return {
    state, show, step,
    /** Points the camera: a named view, moved nearer (under 1) or round by `yaw` radians. */
    look(to: View, near = 1, round = 0, lift = 0) { view = to; orbit = { yaw: round, up: lift, near }; draw(); },
    /** Holds the clock (true) so `step(dt)` runs it by hand. */
    hold(on = true) { held = on; },
    /** Takes the jaw (0..1), or gives it back to the bench's own bite with null. */
    bite(to: number | null) { auto = to === null; jaw = to ?? 0; },
    drive(v: number, w = 0) { speed = v; turn = w; draw(); },
    update(dt: number) { if (!held) step(dt); frame(); },
    dispose() { titan?.dispose(); stage.removeFromParent(); stage.traverse((o) => { if (o instanceof THREE.Mesh) { (o.geometry as THREE.BufferGeometry).dispose(); (o.material as THREE.Material).dispose(); } }); camera.fov = wasFov; camera.far = wasFar; camera.updateProjectionMatrix(); hud.removeEventListener("click", click); removeEventListener("pointermove", drag); removeEventListener("wheel", wheel); },
  };
}
