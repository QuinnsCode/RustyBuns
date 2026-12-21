// Tape 1, the first half: a room in the saucer, seen from the chair you are strapped into. Near the lens your own
// wrists and knees, a tray of what they take for instruments and a cable swinging past; then two civil servants; then
// a ribbed hull, the Earth turning in a porthole, and pods with something asleep in them.
import * as THREE from "three";
import { gltfOf } from "../baked.ts";
import { blend, clasp, type Grey, HANDS, layered, makeGrey } from "./grey.ts";
import { clamp01, drawn, during, ease, dice, glow, Limb, mesh, mix, motes, mottled, shaft, speckle, spot, V, wander, wire } from "./kit.ts";
import { blinking, type Cue, type Lens, makeBook, orderForm, type Place, strap, strappedArm, toolTray, yours } from "./things.ts";

const PORT = { x: 0.02, y: 2.02, z: -6.0, r: 0.82 }, EYE = V(0, 1.15, 0);
/** The room's shell, floor to crown: [radius, height]. */
const SHELL = [[3.3, 0], [3.62, 0.5], [3.76, 1.2], [3.74, 1.8], [3.5, 2.5], [3, 3.1], [2.1, 3.55], [1, 3.75], [0.02, 3.8]] as const;
const CENTRE = V(0, 0, -2.4);

/** Two of the ones they did mean to collect, asleep: their low copies, seen as shapes through the murk. */
const SLEEPERS = [{ path: "models/sasquatch.lod2.glb", tall: 1.55 }, { path: "models/champ.lod2.glb", tall: 1.5 }] as const;

/** The Earth in the window: a ball ray-traced on the pane, so it slides behind the frame as your head moves. */
const space = () => new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 } },
  vertexShader: `#include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: `#include <common>
    #include <logdepthbuf_pars_fragment>
    varying vec3 vW; uniform float uTime;
    float h(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float n(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
    void main() {
      #include <logdepthbuf_fragment>
      vec3 d = normalize(vW - cameraPosition), c = vec3(-1.1, 3.5, -22.0) - cameraPosition, sun = normalize(vec3(-0.75, 0.42, 0.5)); float r = 2.75;
      vec2 cell = d.xy * 260.0; float s = h(vec3(floor(cell), 3.0)); vec3 col = vec3(smoothstep(0.985, 1.0, s) * smoothstep(0.5, 0.1, length(fract(cell) - 0.5))) * 1.4;
      float b = dot(d, c), q = b * b - dot(c, c) + r * r, near = sqrt(max(0.0, dot(c, c) - b * b));
      if (q > 0.0) {
        vec3 N = normalize(d * (b - sqrt(q)) - c); float a = uTime * 0.05 + 2.2; vec3 g = vec3(N.x * cos(a) + N.z * sin(a), N.y, N.z * cos(a) - N.x * sin(a)); g.xy = mat2(0.92, 0.39, -0.39, 0.92) * g.xy;
        float land = smoothstep(0.5, 0.535, fbm(g * 1.9 + 4.0)), dry = fbm(g * 4.0 + 9.0), ice = smoothstep(0.76, 0.86, abs(g.y) + 0.1 * dry);
        float cloud = smoothstep(0.5, 0.72, fbm(g * 3.1 + vec3(uTime * 0.012, 0.0, 0.0) + 0.6 * fbm(g * 5.0))), lit = dot(N, sun), day = smoothstep(-0.12, 0.35, lit);
        vec3 sea = mix(vec3(0.008, 0.05, 0.16), vec3(0.02, 0.17, 0.3), pow(1.0 - max(0.0, dot(N, -d)), 2.0)), ground = mix(vec3(0.05, 0.15, 0.04), vec3(0.32, 0.23, 0.11), smoothstep(0.42, 0.62, dry));
        vec3 day3 = mix(mix(sea, ground, land), vec3(0.8), ice) * 1.7 + (1.0 - land) * pow(max(0.0, dot(reflect(d, N), sun)), 28.0) * 0.7; day3 = mix(day3, vec3(1.35), cloud * 0.86);
        vec3 night = vec3(1.0, 0.6, 0.2) * land * smoothstep(0.62, 0.8, n(g * 34.0)) * 0.5 * (1.0 - cloud);
        col = mix(night, day3, day) + vec3(0.18, 0.45, 1.0) * pow(1.0 - max(0.0, dot(N, -d)), 2.6) * (0.25 + day) * 1.3;
      } else if (b > 0.0) col += vec3(0.16, 0.42, 1.0) * exp(-(near - r) * 5.5) * smoothstep(-0.5, 0.6, dot(normalize(d * b - c), sun)) * 1.1;
      gl_FragColor = vec4(col, 1.0);
    }`,
});

/** Plating: seams, rivets and wear, one tile of it. */
const plating = () => drawn(256, 256, (g) => {
  const r = dice(21); g.fillStyle = "#8c8c8c"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 500; i++) { const v = r() > 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},${r() * 0.05})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 40, 1 + r() * 2); }
  g.strokeStyle = "#151515"; g.lineWidth = 4; g.strokeRect(0, 0, 256, 256); g.beginPath(); g.moveTo(0, 92); g.lineTo(160, 92); g.lineTo(160, 256); g.moveTo(160, 92); g.lineTo(196, 56); g.lineTo(256, 56); g.stroke();
  g.strokeStyle = "#c8c8c8"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 96); g.lineTo(157, 96); g.lineTo(157, 256); g.stroke();
  g.fillStyle = "#222"; for (let i = 0; i < 9; i++) for (const [x, y] of [[14 + i * 28, 12], [14 + i * 28, 244]] as const) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  g.fillStyle = "#2a2a2a"; for (let i = 0; i < 6; i++) g.fillRect(184, 128 + i * 14, 52, 6);
}, false);

export function shipSet(env: THREE.Texture | null): Place {
  const scene = new THREE.Scene(), mottle = mottled(), bumps = speckle(7, 128, 0.16), dot = spot(), y = yours(speckle(8, 128, 0.2));
  scene.background = new THREE.Color(0x020807); scene.fog = new THREE.Fog(0x0a2a28, 2.6, 13); scene.environment = env; scene.environmentIntensity = 0.22;

  // --- background: the hull, the window, the pods
  const plate = plating(); plate.repeat.set(16, 5);
  const hull = new THREE.MeshStandardMaterial({ color: 0x4c6663, metalness: 0.72, roughness: 0.46, bumpMap: plate, bumpScale: 5, roughnessMap: plate, side: THREE.DoubleSide });
  hull.onBeforeCompile = (s) => { // a round hole through plates and ribs, where the window goes
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHole;").replace("#include <fog_vertex>", "#include <fog_vertex>\nvec4 hw = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nhw = instanceMatrix * hw;\n#endif\nvHole = (modelMatrix * hw).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vHole;").replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\nif (vHole.z < -4.5 && length(vHole.xy - vec2(${PORT.x.toFixed(2)}, ${PORT.y.toFixed(2)})) < ${PORT.r.toFixed(2)}) discard;`);
  };
  const line = new THREE.CatmullRomCurve3(SHELL.map(([r, h]) => V(r, h, 0))), shell = mesh(new THREE.LatheGeometry(line.getPoints(40).map((p) => new THREE.Vector2(p.x, p.y)), 72), hull, CENTRE); shell.receiveShadow = true; scene.add(shell);
  const rib = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(SHELL.slice(0, 8).map(([r, h]) => V(r - 0.05, h, 0))), 36, 0.085, 8), RIBS = 20, ribs = new THREE.InstancedMesh(rib, hull, RIBS), m4 = new THREE.Matrix4();
  for (let i = 0; i < RIBS; i++) ribs.setMatrixAt(i, m4.makeRotationY(((i + 0.5) / RIBS) * Math.PI * 2).setPosition(CENTRE)); ribs.frustumCulled = false; scene.add(ribs);
  const strip = new THREE.MeshBasicMaterial({ color: 0x6ff0cf });
  for (const [r, h, tube, mat] of [[3.68, 0.62, 0.05, hull], [3.5, 2.62, 0.07, hull], [3.4, 2.72, 0.014, strip], [3.5, 0.5, 0.012, strip]] as const) { const o = mesh(new THREE.TorusGeometry(r, tube, 8, 120), mat, V(0, h, 0).add(CENTRE)); o.rotation.x = Math.PI / 2; scene.add(o); }
  const deck = mesh(new THREE.CircleGeometry(3.4, 64), new THREE.MeshStandardMaterial({ color: 0x223230, metalness: 0.7, roughness: 0.34, bumpMap: plate, bumpScale: 3 }), CENTRE); deck.rotation.x = -Math.PI / 2; deck.receiveShadow = true; scene.add(deck);
  const pane = space(), sky = mesh(new THREE.CircleGeometry(1.5, 48), pane, V(PORT.x, PORT.y, PORT.z - 0.62)); scene.add(sky);
  const trim = new THREE.MeshStandardMaterial({ color: 0x6d7f7b, metalness: 0.9, roughness: 0.3 }), tunnel = mesh(new THREE.CylinderGeometry(PORT.r, PORT.r * 0.9, 0.7, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x24302f, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide }), V(PORT.x, PORT.y, PORT.z - 0.22)); tunnel.rotation.x = Math.PI / 2; scene.add(tunnel);
  scene.add(mesh(new THREE.TorusGeometry(PORT.r + 0.05, 0.095, 14, 64), trim, V(PORT.x, PORT.y, PORT.z + 0.16)), mesh(new THREE.TorusGeometry(PORT.r - 0.05, 0.03, 10, 64), trim, V(PORT.x, PORT.y, PORT.z + 0.1)));
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + 0.13; const b = mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.06, 6), trim, V(PORT.x + Math.cos(a) * (PORT.r + 0.05), PORT.y + Math.sin(a) * (PORT.r + 0.05), PORT.z + 0.26)); b.rotation.x = Math.PI / 2; scene.add(b); }
  const earthlight = glow(dot, 0x5aa0ff, 3.6, 0.1); earthlight.position.set(PORT.x, PORT.y, PORT.z + 0.5); scene.add(earthlight);

  const fluid = (colour: number) => new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uC: { value: new THREE.Color(colour) } }, side: THREE.BackSide,
    vertexShader: "#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}",
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec2 vUv; uniform float uTime; uniform vec3 uC;
      void main() {
        #include <logdepthbuf_fragment>
        float murk = 0.75 + 0.25 * sin(vUv.x * 19.0 + sin(vUv.y * 6.0 + uTime * 0.5) * 2.0) * sin(vUv.y * 9.0 - uTime * 0.35);
        gl_FragColor = vec4(uC * murk * (0.16 + 1.15 * pow(vUv.y, 2.2) + 0.4 * pow(1.0 - vUv.y, 3.0)), 1.0); }` });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x9fe8d8, transparent: true, opacity: 0.13, roughness: 0.06, metalness: 0, envMapIntensity: 3, depthWrite: false }), asleep = new THREE.MeshStandardMaterial({ color: 0x0c1c1a, roughness: 0.8 });
  const pods = ([[-1.42, -5.1, 0, 0x2fb49a], [1.44, -5.1, 1, 0x2fb49a], [-2.62, -3.8, 1, 0xb8842a], [2.66, -3.8, 0, 0x2fb49a]] as const).map(([x, z, who, colour], i) => {
    const g = new THREE.Group(), inside = new THREE.Group(), wet = fluid(colour); g.position.set(x, 0, z); g.rotation.y = -Math.atan2(x, -z); scene.add(g);
    g.add(mesh(new THREE.CylinderGeometry(0.44, 0.44, 1.78, 36, 1, true), wet, V(0, 1.16, 0)), mesh(new THREE.CylinderGeometry(0.47, 0.47, 1.78, 36, 1, true), glass, V(0, 1.16, 0)), mesh(new THREE.CylinderGeometry(0.54, 0.62, 0.3, 36), trim, V(0, 0.15, 0)), mesh(new THREE.CylinderGeometry(0.34, 0.56, 0.32, 36), trim, V(0, 2.2, 0)), inside);
    for (const h of [0.72, 1.62]) { const hoop = mesh(new THREE.TorusGeometry(0.485, 0.02, 8, 48), trim, V(0, h, 0)); hoop.rotation.x = Math.PI / 2; g.add(hoop); }
    const lamp = glow(dot, colour, 1.9, 0.16); lamp.position.set(0, 1.9, 0.4); g.add(lamp);
    const bubbles = motes(16, dot, 0xbffff0, 0.035, 0.7, (k, t, o) => o.set(Math.sin(k * 2.4 + t * 0.6) * 0.33, 0.34 + ((k * 0.171 + t * (0.05 + (k % 5) * 0.014)) % 1) * 1.6, 0.18 + 0.16 * Math.cos(k * 1.9))); g.add(bubbles.points);
    return { g, inside, wet, bubbles, who, i };
  });
  // The sleepers come in once their models have loaded; until then the pods are only murk.
  SLEEPERS.forEach(({ path, tall }, who) => void gltfOf(path).then((g) => {
    const bed = pods.filter((p) => p.who === who);
    bed.forEach((p) => {
      const it = cloneOf(g.scene), box = new THREE.Box3().setFromObject(it), size = box.getSize(V()), mid = box.getCenter(V()), k = Math.min(tall / size.y, 0.78 / Math.max(size.x, size.z * 0.6)), holder = new THREE.Group();
      it.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = asleep; o.frustumCulled = false; } }); it.position.sub(mid); holder.add(it); holder.scale.setScalar(k); holder.rotation.y = p.i % 2 ? 0.7 : -0.5; p.inside.add(holder); p.inside.position.y = 1.12;
    });
  }).catch(() => { /* no model, no sleeper: the pod stays murk */ }));

  // --- light: the lamp over the chair, the cold window behind them, the pods' green, the tray's own warm lamp
  const key = new THREE.SpotLight(0xfff4e2, 17, 9, 0.85, 0.75, 1.6); key.position.set(0.35, 2.75, -0.55); key.target.position.set(0, 0.7, -1.95); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.002; key.shadow.radius = 5;
  const rimL = new THREE.PointLight(0x46ffd2, 9, 7, 1.8), rimR = new THREE.PointLight(0x6aa8ff, 11, 7, 1.8), warm = new THREE.PointLight(0xff9a45, 1.15, 2.6, 1.8), alarm = new THREE.PointLight(0xff2a14, 0, 12, 1.4), fill = new THREE.HemisphereLight(0x9fd8cc, 0x1a120c, 0.32);
  rimL.position.set(-1.7, 1.9, -3.1); rimR.position.set(1.5, 2.2, -3.3); alarm.position.set(0, 3.1, -3.2); scene.add(key, key.target, rimL, rimR, warm, alarm, fill);
  const lamp = new THREE.Group(), bulb = new THREE.MeshBasicMaterial({ color: 0xf6fff2 }), dish = mesh(new THREE.CylinderGeometry(0.5, 0.58, 0.12, 40), trim); lamp.add(dish);
  for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI * 2, r = i === 6 ? 0 : 0.34, b = mesh(new THREE.CircleGeometry(0.115, 24), bulb, V(Math.cos(a) * r, -0.065, Math.sin(a) * r)); b.rotation.x = Math.PI / 2; lamp.add(b); }
  const halo = glow(dot, 0xd8ffe8, 2.6, 0.5); halo.position.y = -0.2; lamp.add(halo, mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.2, 10), trim, V(0, 0.65, 0))); lamp.position.set(0, 2.72, -1.3); lamp.rotation.x = 0.28; scene.add(lamp);
  const cone = shaft(0.42, 1.25, 2.7, 0xbfffe6); cone.mesh.position.set(0, 2.62, -1.35); cone.u.uPower.value = 0.085; scene.add(cone.mesh);
  const dust = motes(150, dot, 0xcffff0, 0.016, 0.5, (i, t, o) => o.set(Math.sin(i * 12.9) * 1.7 + Math.sin(t * 0.13 + i) * 0.12, ((i * 0.618 + t * 0.012) % 1) * 2.3 + 0.2, -0.45 - ((i * 0.377) % 1) * 3.6)); scene.add(dust.points);

  // --- midground: two civil servants and a form
  const A = makeGrey({ colour: 0x7f8f84, bumps, mottle, name: "ZORN", no: "FIELD OFFICER", tie: false, size: 1, seed: 1, worry: 1.05, skull: [0.148, 0.182, 0.158] }), B = makeGrey({ colour: 0x748483, bumps, mottle, name: "MAUD", no: "SUPERVISOR", tie: true, size: 0.94, seed: 2.6, worry: 0.5, skull: [0.168, 0.16, 0.162] }); scene.add(A.root, B.root);
  const board = new THREE.Group(), paper = new THREE.MeshStandardMaterial({ map: orderForm(), roughness: 0.85 });
  board.add(mesh(new THREE.BoxGeometry(0.235, 0.32, 0.008), new THREE.MeshStandardMaterial({ color: 0x6b4527, roughness: 0.7 })), mesh(new THREE.PlaneGeometry(0.212, 0.283), paper, V(0, -0.009, 0.0052)), mesh(new THREE.BoxGeometry(0.09, 0.022, 0.016), y.steel, V(0, 0.148, 0.006))); A.body.add(board);

  // --- foreground: you, the tray, the cable
  const arms = [strappedArm(y, -1), strappedArm(y, 1)] as const; for (const a of arms) scene.add(a.root);
  const chair = new THREE.MeshStandardMaterial({ color: 0x1b2423, metalness: 0.5, roughness: 0.5, bumpMap: bumps, bumpScale: 1 }), rests = [-1, 1].map(() => { const o = mesh(new THREE.CapsuleGeometry(0.066, 0.5, 6, 18), chair); o.rotation.x = Math.PI / 2; o.scale.y = 1; o.receiveShadow = true; scene.add(o); return o; });
  const knees = [-1, 1].map((s) => { const g = new THREE.Group(), leg = new Limb(y.denim, [0.104, 0.094, 0.084, 0.08, 0.074], 72, 28, 0.013), band = strap(y, 0.094); leg.bend(V(0, -0.1, 0.52), V(0, -0.004, -0.02), V(0, -0.6, -0.14)); band.position.set(0, -0.026, 0.13); band.rotation.x = 0.16; g.add(leg.mesh, band); g.traverse((m) => { if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true; }); scene.add(g); return { s, g }; });
  const book = makeBook(dot), tray = toolTray(y.steel, book.root); scene.add(tray);
  const cable = new THREE.Group(), rubber = new THREE.MeshStandardMaterial({ color: 0x15191a, roughness: 0.55 }); cable.position.set(-0.08, 2.5, -0.5); scene.add(cable);
  cable.add(wire([V(0, 0, 0), V(0.03, -0.4, 0.01), V(-0.02, -0.8, 0), V(0.012, -1.12, 0)], 0.011, rubber), mesh(new THREE.CylinderGeometry(0.019, 0.016, 0.075, 14), new THREE.MeshStandardMaterial({ color: 0xc27a2a, metalness: 0.8, roughness: 0.35 }), V(0.012, -1.15, 0)), mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.03, 8), y.steel, V(0.012, -1.2, 0)));

  const you = V(), aAt = V(), bAt = V(), from = V(), at = V();
  const acting = (c: Cue, a: Grey, b: Grey) => {
    const { t, now } = c, jolt = c.still ? 0 : lurch(t), tip = V(from.x + 0.01, from.y + 0.02, from.z - 0.1);
    you.copy(from).add(V(0, 0.01, 0));
    const near = ease((t - 8.5) / 1.5), jump = during(t, 2.35, 3.0, 0.16), x = mix(0.32, 0.66, c.wide);
    aAt.set(mix(-x, mix(-0.17, -0.36, c.wide), near), 0, mix(-1.72, -0.7, near) - 0.14 * jump); bAt.set(mix(0.33, 0.62, c.wide) - 0.05 * near, 0, mix(-2.35, -2.0, c.wide) - 0.2 * jump);
    a.root.position.copy(aAt); a.root.rotation.y = Math.atan2(you.x - aAt.x, you.z - aAt.z) * 0.8; b.root.position.copy(bAt); b.root.rotation.y = Math.atan2(you.x - bAt.x, you.z - bAt.z) * 0.8;
    a.root.position.y = b.root.position.y = 0.05 * Math.sin(Math.PI * clamp01((t - 2.3) / 0.3)); // off the floor, both of them, when you wake
    a.root.updateMatrixWorld(true); b.root.updateMatrixWorld(true);
    // you wake: the first one flinches and goes back over the form, scratching its head, then holds it up to you; the
    // other one knows whose fault this is: hands to its cheeks, then one over its eyes
    const check = during(t, 2.62, 3.55, 0.22), show = during(t, 3.6, 5.2, 0.35), read = Math.max(during(t, -1, 2.1), check, 1 - ease((t - 5) / 0.4)) * (1 - show), flinch = during(t, 2.35, 2.5, 0.14), aghast = during(t, 2.5, 5.2, 0.2), cannot = during(t, 4.3, 5.3, 0.22);
    board.position.set(mix(0.015, mix(0.1, 0.02, c.wide), show), mix(0.76 + 0.1 * check, mix(1.0, 0.92, c.wide), show) - 0.12 * ease((t - 8) / 0.6), mix(0.24, 0.34, show)); board.rotation.set(mix(-0.75, -0.04, show), mix(Math.PI, 0.12, ease(show * 1.2)), mix(0, 0.05, show), "YXZ");
    const boardLook = a.body.localToWorld(board.position.clone()), aHead = a.body.localToWorld(V(0, 1.12, 0.05)), bHead = b.body.localToWorld(V(0, 1.12, 0.05));
    const glance = (base: THREE.Vector3, to: THREE.Vector3, k: number) => base.lerp(to, k);
    // by its edges, thumbs in front, so the form can be read
    const grip = (s: 1 | -1) => clasp(s, board.position, 0.117, mix(0.03, 0.07, show));
    a.pose({
      t: now, look: glance(glance(you.clone(), boardLook, read), bHead, during(t, 5.6, 7.9)),
      lean: 0.2 - 0.3 * flinch + 0.1 * near + jolt * 0.35, tilt: jolt * 1.1, blink: Math.max(-0.14 - 0.12 * flinch, blinking(now, 1) - 0.14), talk: c.says[0], kick: 0,
      left: grip(-1), right: layered(HANDS.wring, [HANDS.startled, flinch], [{ ...HANDS.scratch, p: HANDS.scratch.p.clone().add(V(0.01 * Math.sin(now * 14), 0.012 * Math.sin(now * 14 + 1), 0)) }, check], [grip(1), show], [HANDS.brow, during(t, 5.2, 7.6)], [a.pointing(1, tip, mix(0.06, 0.34, ease((t - 9.2) / 1.3)), V(mix(0.27, 0.1, ease((t - 9.5) / 1)), 1.03, 0.1)), ease((t - 8.4) / 0.6)]),
    });
    const aim = during(t, 5.5, 6.7), over = during(t, 8.0, 9.4);
    b.pose({
      t: now, look: glance(glance(you.clone(), aHead, Math.max(during(t, 3.2, 4.6), during(t, 7.6, 9.2))), tray.position, during(t, 6.6, 7.4)),
      roll: 0.09 * Math.sin(now * 5.5) * aghast, lean: 0.16 - 0.34 * jump + 0.12 * aim + 0.1 * cannot + jolt * 0.3, tilt: jolt * 1.3, blink: Math.max(mix(0.2, -0.26, aghast * (1 - cannot)), blinking(now, 2.2)), talk: c.says[1], kick: 0,
      left: layered(HANDS.wring, [HANDS.cheek, aghast], [HANDS.hide, cannot], [b.pointing(-1, aHead), over]),
      right: layered(shiver(HANDS.wring, now), [HANDS.cheek, aghast], [b.pointing(1, you), aim], [b.pointing(1, tray.position), during(t, 6.6, 7.5)]),
    });
  };
  return {
    scene,
    step(c): Lens {
      const { t, now, wide } = c, wake = ease((t - 1.45) / 1.05), jolt = c.still ? 0 : lurch(t), drift = c.still ? 0 : 1, pull = during(t, 5.35, 6.2, 0.2) + 0.7 * during(t, 9.2, 10.6, 0.3), out = ease((t - 9.6) / 2);
      from.copy(EYE).add(V(drift * (0.15 * Math.sin((t - 2.6) * 0.62) + 0.01 * wander(now, 1)), drift * (0.035 * Math.sin(t * 0.8) + 0.008 * wander(now, 2)) - 0.02 * pull, -0.05 * ease((t - 2.4) / 3) + 0.05 * pull)); from.x += jolt * 0.35;
      const struggle = during(t, 5.5, 6.1, 0.3) * 0.55;
      at.set(0, 2.68, -1.32).lerp(V(0.06 * Math.sin((t - 2.6) * 0.62), 1.1, -2), wake).lerp(V(0, 0.93, -0.8), struggle).lerp(V(0, 2.3, -1.6), out * 0.45);
      const spread = mix(0.155, 0.36, wide), rest = mix(0.79, 0.86, wide);
      arms.forEach((a, i) => { const s = i ? 1 : -1; a.step(V(s * spread, rest + 0.05, mix(-0.62, -0.54, wide)), clamp01(pull), now); rests[i]!.position.set(s * spread, rest - 0.05, mix(-0.44, -0.36, wide)); });
      for (const k of knees) k.g.position.set(k.s * mix(0.1, 0.2, wide), mix(0.7, 0.79, wide) + 0.012 * pull * Math.sin(now * 23 + k.s), mix(-1.0, -0.94, wide));
      tray.position.set(mix(0.4, 0.68, wide), mix(0.86, 0.88, wide), mix(-1.02, -0.92, wide)); tray.rotation.set(0.24, -0.42, 0); warm.position.copy(tray.position).add(V(0.1, 0.42, 0.12));
      cable.rotation.z = (c.still ? 0.2 : 0.34 * Math.sin(now * 1.75)) * (1 + 0.9 * during(t, 4.5, 7, 0.4)) + jolt * 2; cable.rotation.x = c.still ? 0 : 0.05 * Math.sin(now * 1.2);
      acting(c, A, B);
      const red = during(t, 4.4, 14, 0.2) * (0.5 + 0.5 * Math.sin(now * 5.2)), flicker = t > 4.5 && t < 5.3 && !c.still ? 0.55 + 0.45 * Math.sign(Math.sin(now * 47)) : 1;
      alarm.intensity = 15 * red; key.intensity = 17 * flicker; bulb.color.setRGB(0.96 * flicker * 2, flicker * 2, 0.95 * flicker * 2); strip.color.setRGB(mix(0.35, 1.6, red), mix(1.3, 0.22, red), mix(1.05, 0.12, red)); halo.material.opacity = 0.5 * flicker;
      pane.uniforms.uTime!.value = now; dust.step(now);
      for (const p of pods) { p.wet.uniforms.uTime!.value = now + p.i * 9; p.bubbles.step(now + p.i * 5); p.inside.rotation.set(0, 0.12 * Math.sin(now * 0.22 + p.i), 0.03 * Math.sin(now * 0.3 + p.i)); p.inside.position.y = 1.12 + 0.025 * Math.sin(now * 0.5 + p.i * 2); }
      // The eye finds its focus on a hand's straps, on whoever is talking, on the window for a second, on the finger.
      const talker = from.distanceTo(aAt) * (1 - ease((t - 5.4) / 0.4)) + from.distanceTo(bAt) * ease((t - 5.4) / 0.4), window = during(t, 7.6, 8.3, 0.35), focus = mix(mix(mix(mix(1.4, talker * 0.94, wake), 0.62, struggle * 1.8), 6, window), mix(0.82, 0.34, ease((t - 9.7) / 0.9)), ease((t - 8.7) / 0.6));
      return { from, at, fov: mix(68, 50, wide), roll: jolt * 1.6 + drift * 0.012 * Math.sin(t * 0.7), focus, aperture: mix(8, 5.5, during(t, 8.6, 9.8)), flare: 0.5 * (1 - wake) * ease((t - 0.8) / 1.2) };
    },
    marks: () => ({ grey: A.body.localToWorld(V(0, 1.13, 0)), other: B.body.localToWorld(V(0, 1.13, 0)), window: V(PORT.x, PORT.y, PORT.z), wrist: V(arms[0].root.children[1]!.position.x, arms[0].root.children[1]!.position.y, arms[0].root.children[1]!.position.z) }),
  };
}
/** The saucer drops a metre and catches itself, once, as they argue. */
const lurch = (t: number) => (t < 4.5 ? 0 : Math.exp(-(t - 4.5) * 2.6) * Math.sin((t - 4.5) * 11) * 0.17);
/** Hands that will not keep still. */
const shiver = (h: typeof HANDS.wring, now: number) => blend(h, { ...h, p: h.p.clone().add(V(0.02 * Math.sin(now * 5.1), 0.018 * Math.sin(now * 4.3), 0.012)) }, 1);
/** A copy of a loaded beast to stand in a pod: its bones stay in the shape it was modelled in. */
function cloneOf(o: THREE.Object3D) {
  const g = new THREE.Group();
  o.updateMatrixWorld(true);
  o.traverse((m) => { if (m instanceof THREE.Mesh) { const c = new THREE.Mesh(m.geometry.clone(), m.material); c.applyMatrix4(m.matrixWorld); g.add(c); } });
  return g;
}
