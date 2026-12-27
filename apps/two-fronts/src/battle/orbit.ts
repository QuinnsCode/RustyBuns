// Doren from orbit and the light up there: the moon with its weather and air, the stars, the sun, and what metal
// reflects. The space battle and the opening film both build it here, so the film's shot and the game match.
import * as THREE from "three";
import { texture } from "./models.ts";

export function buildOrbit(renderer: THREE.WebGLRenderer, scene: THREE.Scene, seed: number) {
  scene.background = new THREE.Color(0x03040a);
  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x1a1408, 0.9));
  const sun = new THREE.DirectionalLight(0xfff1d0, 2);
  sun.position.set(300, 400, -200);
  scene.add(sun);
  // Film-like tone mapping, as on the ground, and something for the metal to reflect: black space
  // above, the planet's green glow below and the sun. Baked once into an environment map.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vP; void main() { float y = normalize(vP).y; vec3 below = mix(vec3(0.05, 0.12, 0.08), vec3(0.12, 0.22, 0.32), smoothstep(-0.6, -0.05, y)); gl_FragColor = vec4(mix(below, vec3(0.01, 0.012, 0.025), smoothstep(-0.05, 0.15, y)), 1.0); }`,
  })));
  const envSun = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1d0).multiplyScalar(30) }));
  envSun.position.copy(sun.position).normalize().multiplyScalar(8);
  envScene.add(envSun);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(envScene, 0.02).texture;
  scene.environment = env;
  pmrem.dispose();

  // The planet below, its atmosphere, and the stars.
  // Doren from orbit: forest in many greens, lakes and rivers of dark water, bare ridges, and over
  // it all a cloud layer of its own that drifts a little faster than the ground turns.
  // Each blob is drawn again a map's width either side, so nothing tears at the seam.
  const blob = (c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, a: number, w: number) => {
    for (const dx of [-w, 0, w]) { c.beginPath(); c.ellipse(x + dx, y, rx, ry, a, 0, Math.PI * 2); c.fill(); }
  };
  const land = texture("planet", 1024, 512, [1, 1], (c, r) => {
    c.fillStyle = "#2c5536"; c.fillRect(0, 0, 1024, 512);
    // Forest, in layers from broad to fine: old growth darker, younger and higher ground lighter.
    for (const [n, size, cols] of [[90, 80, ["rgba(18,46,28,0.45)", "rgba(70,110,60,0.35)"]], [500, 26, ["rgba(22,58,32,0.4)", "rgba(88,124,70,0.3)", "rgba(50,84,44,0.4)"]], [2200, 7, ["rgba(16,40,24,0.35)", "rgba(96,132,78,0.25)"]]] as const) {
      for (let i = 0; i < n; i++) { c.fillStyle = cols[Math.floor(r() * cols.length)]!; blob(c, r() * 1024, r() * 512, size * (0.4 + r()), size * (0.2 + r() * 0.5), r() * 3, 1024); }
    }
    // Ridges of bare rock, in strings.
    for (let i = 0; i < 14; i++) {
      let x = r() * 1024, y = 60 + r() * 392, a = r() * Math.PI * 2;
      for (let k = 0; k < 30; k++) { c.fillStyle = r() < 0.5 ? "rgba(128,120,98,0.45)" : "rgba(170,160,135,0.3)"; blob(c, x, y, 5 + r() * 6, 2 + r() * 3, a, 1024); a += (r() - 0.5) * 0.6; x += Math.cos(a) * 7; y += Math.sin(a) * 4; }
    }
    // Lakes, and rivers wandering out of them.
    for (let i = 0; i < 26; i++) {
      const x = r() * 1024, y = 70 + r() * 372;
      c.fillStyle = "rgba(14,40,58,0.95)"; blob(c, x, y, 6 + r() * 22, 4 + r() * 10, r() * 3, 1024);
      c.strokeStyle = "rgba(16,46,64,0.8)"; c.lineWidth = 1.2;
      c.beginPath(); let px = x, py = y; c.moveTo(px, py);
      for (let k = 0; k < 18; k++) { px += (r() - 0.5) * 22; py += (r() - 0.3) * 10; c.lineTo(px, py); }
      c.stroke();
    }
    // Cold at the poles.
    for (const y of [0, 512]) { const g = c.createLinearGradient(0, y, 0, y ? y - 40 : 40); g.addColorStop(0, "rgba(225,235,240,0.9)"); g.addColorStop(1, "rgba(225,235,240,0)"); c.fillStyle = g; c.fillRect(0, y ? y - 40 : 0, 1024, 40); }
  });
  const cloudMap = texture("planet-clouds", 1024, 512, [1, 1], (c, r) => {
    // Bands of weather: long streaks, then knots of thicker cloud along them.
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.16})`; blob(c, r() * 1024, r() * 512, 20 + r() * 90, 2 + r() * 7, (r() - 0.5) * 0.3, 1024); }
    for (let i = 0; i < 70; i++) {
      const x = r() * 1024, y = r() * 512;
      for (let k = 0; k < 12; k++) { c.fillStyle = `rgba(255,255,255,${0.12 + r() * 0.2})`; blob(c, x + (r() - 0.5) * 50, y + (r() - 0.5) * 20, 6 + r() * 16, 4 + r() * 9, r() * 3, 1024); }
    }
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(1400, 96, 48), new THREE.MeshLambertMaterial({ color: 0xffffff, map: land }));
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1412, 96, 48), new THREE.MeshLambertMaterial({ color: 0xffffff, map: cloudMap, transparent: true, depthWrite: false }));
  planet.add(clouds);
  planet.position.set(0, -1700, -400);
  // Tipped on its side, so the poles (where the map pinches) face neither camera, and turning slowly.
  planet.rotation.order = "ZXY";
  planet.rotation.z = Math.PI / 2;
  // The air: a haze just off the planet's edge, fading out into space. Seen from inside the shell,
  // so the faces point away and the limb is where they turn side-on.
  const air = new THREE.Mesh(new THREE.SphereGeometry(1470, 64, 32), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color(0x6fb8ff) } },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 color; varying vec3 vN; varying vec3 vV; void main() { float d = -dot(vN, vV); float rim = pow(clamp(d / 0.3, 0.0, 1.0), 2.5); gl_FragColor = vec4(color * rim * 0.9, 1.0); }`,
  }));
  air.position.copy(planet.position);
  let s = seed;
  const r = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
  // Stars, most faint, a few bright, from cool red through white to blue.
  const starPts: number[] = [], starCols: number[] = [], tint = new THREE.Color();
  for (let i = 0; i < 2400; i++) {
    const v = new THREE.Vector3(r() - 0.5, r() * 0.9 - 0.2, r() - 0.5).normalize().multiplyScalar(4000);
    starPts.push(v.x, v.y, v.z);
    const bright = 0.25 + 0.75 * r() ** 3, t = r();
    tint.setRGB(t < 0.15 ? 1 : t > 0.85 ? 0.75 : 1, t < 0.15 ? 0.8 : 0.95, t < 0.15 ? 0.65 : 1).multiplyScalar(bright);
    starCols.push(tint.r, tint.g, tint.b);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPts, 3));
  starGeo.setAttribute("color", new THREE.Float32BufferAttribute(starCols, 3));
  scene.add(planet, air, new THREE.Points(starGeo, new THREE.PointsMaterial({ vertexColors: true, size: 1.8, sizeAttenuation: false })));
  // The sun, far off where the light comes from: a white-hot disc in a wide soft glow.
  const glowTex = texture("sun-glow", 128, 128, [1, 1], (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.08, "rgba(255,248,225,0.95)"); g.addColorStop(0.25, "rgba(255,220,160,0.25)"); g.addColorStop(1, "rgba(255,200,140,0)");
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  });
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sunGlow.position.copy(sun.position).normalize().multiplyScalar(3600);
  sunGlow.scale.setScalar(900);
  scene.add(sunGlow);
  return { sun, env, planet, clouds, air, glowTex };
}
