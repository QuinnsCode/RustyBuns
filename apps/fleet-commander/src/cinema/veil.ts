// A ship that bends the light from behind her round herself. She isn't gone: where she is, the stars and the ice are a
// little out of place, and move like water. First it runs down her hull from the bow, painting on what is behind her; then
// she isn't drawn at all, and the light bends through a smooth egg of air round her that fades to nothing at its rim. (Bent
// by her own plates, it broke into blocks, with a seam along her outline.)
import * as THREE from "three";
import { NOISE, type Shared, type Vec } from "./fx.ts";

/** How far past her hull the bending reaches, and the seconds it takes to rise once she is covered. */
const REACH = 1.45, RISES = 1.5;
const DEEP = /* glsl */ `uniform sampler2D uDepth; uniform float uNear, uFar; uniform vec2 uSize;
float deepAt(vec2 uv){ float d = texture2D(uDepth, uv).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }`;
const VERT = /* glsl */ `uniform mat4 uShip; uniform vec3 uHalf; varying vec3 vAt; varying float vZ;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.); vAt = (uShip * modelMatrix * vec4(position, 1.)).xyz / uHalf; vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;
const COVER = /* glsl */ `uniform sampler2D uBare; uniform float uT, uDrawn; varying vec3 vAt; varying float vZ;
${DEEP}${NOISE}
void main(){
  vec2 uv = gl_FragCoord.xy / uSize, px = 1. / uSize; float near = abs(deepAt(uv) - vZ);
  /* It lies on the hull, and looks a pixel round itself, or her edges show through as dots. */
  for (int i = 0; i < 4; i++) near = min(near, abs(deepAt(uv + px * (i == 0 ? vec2(1., 0.) : i == 1 ? vec2(-1., 0.) : i == 2 ? vec2(0., 1.) : vec2(0., -1.))) - vZ));
  float edge = vAt.x - 1.15 + uDrawn * 2.4 + (fbm(vAt * 3. + uT * .3) - .5) * .1; if (edge < 0. || near > 1.5 + vZ * .004) discard;
  gl_FragColor = vec4(min(texture2D(uBare, uv).rgb + vec3(.3, .5, .72) * exp(-edge * 16.) * .22, vec3(20.)), 1.);
}`;
const BEND = /* glsl */ `uniform sampler2D uSolid; uniform float uT, uShow; uniform vec3 uHalf, uEye; varying vec3 vAt; varying float vZ;
${DEEP}
void main(){
  /* How much of the egg this line of sight goes through: 1 through the middle, 0 at the rim. */
  vec3 way = normalize(vAt - uEye); float b = dot(uEye, way), in2 = 1. - (dot(uEye, uEye) - b * b); if (in2 <= 0.) discard;
  vec2 uv = gl_FragCoord.xy / uSize; if (deepAt(uv) < vZ) discard;
  float thick = smoothstep(0., .85, in2); vec3 d = uEye - way * b;
  vec2 wave = vec2(sin(d.x * 5. + d.y * 3. - uT * 1.1) + .5 * sin(d.x * 9. - d.z * 5. + uT * .8), cos(d.x * 4. - d.y * 4. + uT * .9) + .5 * sin(d.x * 8. + d.y * 6. - uT * 1.3));
  vec3 col = texture2D(uSolid, clamp(uv + wave * vec2(.006, .01) * thick * uShow, .001, .999)).rgb;
  gl_FragColor = vec4(min(col * (1. + wave.x * .05 * thick * uShow) + vec3(.3, .5, .72) * thick * (1. - thick) * .05 * uShow, vec3(20.)), 1.);
}`;
export class Veil {
  readonly root = new THREE.Group();
  /** She is covered from end to end: her own hull need not be drawn. */
  whole = false;
  private cover: THREE.Object3D;
  private ball: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private paint: THREE.ShaderMaterial;
  private ship = new THREE.Matrix4();
  private eye = new THREE.Vector3();
  constructor(shared: Shared, hull: THREE.Object3D, private half: Vec, bare: THREE.Texture) {
    const flat = { transparent: true, depthTest: false, depthWrite: false }, reach = new THREE.Vector3(...half).multiplyScalar(REACH);
    this.paint = new THREE.ShaderMaterial({ ...flat, side: THREE.DoubleSide, uniforms: { ...shared, uBare: { value: bare }, uShip: { value: this.ship }, uHalf: { value: new THREE.Vector3(...half) }, uDrawn: { value: 0 } }, vertexShader: VERT, fragmentShader: COVER });
    this.cover = hull.clone(true);
    const lamps: THREE.Object3D[] = [];
    this.cover.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = this.paint; o.renderOrder = -5; o.castShadow = o.receiveShadow = false; o.frustumCulled = false; } else if (o instanceof THREE.Light) lamps.push(o); });
    for (const l of lamps) l.removeFromParent();
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ ...flat, uniforms: { ...shared, uShip: { value: this.ship }, uHalf: { value: reach }, uEye: { value: this.eye }, uShow: { value: 0 } }, vertexShader: VERT, fragmentShader: BEND }));
    this.ball.scale.copy(reach); this.ball.renderOrder = -5; this.ball.frustumCulled = false;
    this.root.add(this.cover, this.ball);
  }
  /** `since` seconds after it starts down her, `over` seconds long; `show`: how much of it an eye can catch. */
  at(hull: THREE.Object3D, eye: THREE.Vector3, since: number, over: number, show: number) {
    this.whole = since >= over; this.root.visible = since > 0; this.cover.visible = !this.whole; this.ball.visible = this.whole;
    this.cover.position.copy(hull.position); this.cover.quaternion.copy(hull.quaternion); this.ball.position.copy(hull.position); this.ball.quaternion.copy(hull.quaternion);
    this.ship.compose(hull.position, hull.quaternion, new THREE.Vector3(1, 1, 1)).invert();
    this.eye.copy(eye).applyMatrix4(this.ship).divide(new THREE.Vector3(...this.half).multiplyScalar(REACH));
    this.paint.uniforms["uDrawn"]!.value = Math.min(1, since / over);
    this.ball.material.uniforms["uShow"]!.value = show * THREE.MathUtils.smoothstep(since - over, 0, RISES);
  }
  dispose() { this.paint.dispose(); this.ball.material.dispose(); this.ball.geometry.dispose(); }
}
