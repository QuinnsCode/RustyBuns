// How the ground is exposed and what its metal reflects. The battle and the opening film both take it from here, with
// the sun and sky of terrain.ts, so a film's shot and the game it cuts to are the same picture.
import * as THREE from "three";

type RGB = readonly [number, number, number];
/** What a shine shows: the floor below, the canopy round, a patch of sky above, and the sun (or moon) as a hot spot. */
export interface Surround { floor: RGB; canopy: RGB; sky: RGB; sun: number; hot: number }
export const DAY: Surround = { floor: [0.16, 0.12, 0.08], canopy: [0.1, 0.24, 0.08], sky: [0.55, 0.7, 0.8], sun: 0xfff1d0, hot: 20 };
export const NIGHT: Surround = { floor: [0.02, 0.022, 0.02], canopy: [0.02, 0.05, 0.05], sky: [0.16, 0.26, 0.36], sun: 0xb8d4ff, hot: 9 };

/** Film-like tone mapping and soft shadows, and the surround baked once into an environment map, kept dim so shade stays shade. */
export function groundLight(renderer: THREE.WebGLRenderer, scene: THREE.Scene, sun: THREE.DirectionalLight, s: Surround = DAY) {
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const vec = (c: RGB) => `vec3(${c.map((n) => n.toFixed(3)).join(", ")})`;
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vP; void main() { float y = normalize(vP).y; vec3 c = mix(${vec(s.floor)}, ${vec(s.canopy)}, smoothstep(-0.1, 0.25, y)); gl_FragColor = vec4(mix(c, ${vec(s.sky)}, smoothstep(0.7, 1.0, y)), 1.0); }`,
  })));
  const spot = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(s.sun).multiplyScalar(s.hot) }));
  spot.position.copy(sun.position).normalize().multiplyScalar(8);
  room.add(spot);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.02).texture;
  scene.environmentIntensity = 0.6;
  pmrem.dispose();
}
