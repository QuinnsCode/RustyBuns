// A ship that bends the light from behind her round herself. She isn't gone: where she is, the stars and the ice are a
// little out of place, and move like water. It is drawn over her own hull, from a picture of the scene without her.
import * as THREE from "three";
import { NOISE, type Shared, type Vec } from "./fx.ts";

const VERT = /* glsl */ `uniform mat4 uShip; uniform vec3 uHalf; varying vec3 vAt, vHullN, vBallN, vEye; varying float vZ;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vAt = (uShip * modelMatrix * vec4(position, 1.)).xyz / uHalf;
  vHullN = normalMatrix * normal; vBallN = (viewMatrix * vec4(transpose(mat3(uShip)) * (vAt / uHalf), 0.)).xyz; vEye = -mv.xyz; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;
const FRAG = /* glsl */ `uniform sampler2D uBare, uDepth; uniform float uT, uNear, uFar, uDrawn, uShow; uniform vec2 uSize; varying vec3 vAt, vHullN, vBallN, vEye; varying float vZ;
${NOISE}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize; float d = texture2D(uDepth, uv).x * 2. - 1., deep = 2. * uNear * uFar / (uFar + uNear - d * (uFar - uNear));
  if (abs(deep - vZ) > 1.5 + vZ * .004) discard;
  /* It runs along her from the bow, with a ragged edge. */
  float edge = vAt.x - 1.15 + uDrawn * 2.4 + (fbm(vAt * 5. + uT * .3) - .5) * .22; if (edge < 0.) discard;
  vec3 n = normalize(normalize(vBallN) + normalize(vHullN) * .3), eye = normalize(vEye);
  float wave = sin(vAt.x * 16. - uT * 1.7 + fbm(vAt * 3. + uT * .15) * 7.), rim = pow(1. - abs(dot(normalize(vBallN), eye)), 3.), lip = exp(-edge * 16.);
  vec2 off = n.xy * (.012 + .012 * wave) * uShow + n.xy * lip * .05;
  vec3 col = texture2D(uBare, clamp(uv + off, .001, .999)).rgb;
  col = col * (1. + wave * .1 * uShow) + vec3(.3, .5, .72) * (rim * .05 * uShow * (.6 + .4 * wave) + lip * .22);
  gl_FragColor = vec4(min(col, vec3(20.)), 1.);
}`;
export class Veil {
  readonly root: THREE.Object3D;
  private m: THREE.ShaderMaterial;
  constructor(shared: Shared, hull: THREE.Object3D, half: Vec, bare: THREE.Texture) {
    this.m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { ...shared, uBare: { value: bare }, uShip: { value: new THREE.Matrix4() }, uHalf: { value: new THREE.Vector3(...half) }, uDrawn: { value: 0 }, uShow: { value: 0.5 } }, vertexShader: VERT, fragmentShader: FRAG });
    this.root = hull.clone(true);
    const lamps: THREE.Object3D[] = [];
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = this.m; o.renderOrder = -5; o.castShadow = o.receiveShadow = false; o.frustumCulled = false; } else if (o instanceof THREE.Light) lamps.push(o); });
    for (const l of lamps) l.removeFromParent();
  }
  /** How much of her it has covered (0 to 1), and how much of it an eye can catch. */
  at(hull: THREE.Object3D, drawn: number, show: number) {
    this.root.position.copy(hull.position); this.root.quaternion.copy(hull.quaternion); this.root.visible = drawn > 0;
    const u = this.m.uniforms, away = u["uShip"]!.value;
    if (away instanceof THREE.Matrix4) away.compose(hull.position, hull.quaternion, new THREE.Vector3(1, 1, 1)).invert();
    u["uDrawn"]!.value = drawn; u["uShow"]!.value = show;
  }
  dispose() { this.m.dispose(); }
}
