// Tape 1 in depth (#8221): the saucer's room, then the pines, each a 3D set with its own light (src/saucer/). The
// director (src/director.ts) keeps the time and says what is open, blurred and lit; this draws it through your own eyes.
// A set is rendered to a picture with its depth, and that picture is drawn through a lens: sharp where the scene
// focuses, soft in front and behind, so the straps, the greys and the window sit at three distances you can feel.
// The page renders `scene` with `camera` in place of the world's, so bloom and brightness work as they do everywhere.
import * as THREE from "three";
import type { Pov, Seat } from "./director.ts";
import { clamp01, mix, strike } from "./saucer/kit.ts";
import { pinesSet } from "./saucer/pines.ts";
import { shipSet } from "./saucer/ship.ts";
import type { Lens, Place } from "./saucer/things.ts";

const TAPS = { low: 14, mid: 22, high: 44 } as const;
const lensShader = (taps: number) => new THREE.ShaderMaterial({
  defines: { TAPS: taps }, depthTest: false, depthWrite: false, fog: false,
  uniforms: { tColor: { value: null }, tDepth: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uFar: { value: 80 }, uFocus: { value: 2 }, uAperture: { value: 8 }, uBlur: { value: 0 }, uFlare: { value: 0 }, uTime: { value: 0 } },
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: `varying vec2 vUv; uniform sampler2D tColor, tDepth; uniform vec2 uSize; uniform float uFar, uFocus, uAperture, uBlur, uFlare, uTime;
    // the page's depth buffer is logarithmic: this is how far off a pixel is, in metres
    float far(vec2 p) { return exp2(texture2D(tDepth, p).x * log2(uFar + 1.0)) - 1.0; }
    // how wide a point smears there, in 1/720ths of the view's height
    // (half as wide in front of the focus, so your own sleeves stay cloth and not a blob)
    float smear(float w) { return min(20.0, uAperture * (w < uFocus ? 0.45 : 1.0) * abs(1.0 / uFocus - 1.0 / max(w, 0.05))) + uBlur; }
    // a smeared highlight is read from a smaller copy of the picture, as wide as the gap between taps, so it never breaks into dots
    vec3 soft(vec2 p, float c) { return min(textureLod(tColor, p, log2(max(1.0, c * uSize.y / 720.0 * 2.2 / sqrt(float(TAPS))))).rgb, vec3(6.0)); }
    float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 px = vec2(uSize.y / uSize.x, 1.0) / 720.0; float here = far(vUv), own = smear(here), turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 0.5;
      vec3 sum = soft(vUv, own); float all = 1.0, reach = 20.0 + uBlur;
      for (int i = 1; i < TAPS; i++) {
        float k = sqrt(float(i) / float(TAPS)), a = float(i) * 2.39996 + turn, r = k * reach; vec2 p = clamp(vUv + vec2(cos(a), sin(a)) * r * px, 0.001, 0.999);
        float w = far(p), c = smear(w); if (w > here) c = min(c, own + 0.6); // what is behind never bleeds over what is sharp in front
        float in_ = smoothstep(r - 1.5, r + 1.5, c); sum += soft(p, c) * in_; all += in_;
      }
      vec3 col = sum / all; vec2 q = (vUv - 0.5) * vec2(1.0, 0.9);
      col *= 1.0 - 0.75 * smoothstep(0.28, 0.78, length(q)); col += (rnd(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) * 0.012;
      float bloom = uFlare * (1.35 - length(q)); col = mix(col, vec3(2.4, 2.1, 1.55), clamp(bloom * bloom, 0.0, 1.0));
      gl_FragColor = vec4(max(col, 0.0), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

export interface Host {
  renderer: THREE.WebGLRenderer;
  /** The page's room of light, for what shines. */
  env: () => THREE.Texture | null;
  still: () => boolean;
  tier: () => keyof typeof TAPS;
  /** Compiles a set's shaders off the page before its first frame. */
  warm: (scene: THREE.Scene, camera: THREE.Camera) => Promise<unknown>;
}
export type Opening = ReturnType<typeof opening>;
export function opening(host: Host) {
  const scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(50, 1, 0.03, 80), size = new THREE.Vector2();
  let sets: Record<Pov["where"], Place> | null = null, picture: THREE.WebGLRenderTarget | null = null, pane: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null, taps = 0, on: Pov["where"] | null = null, lens: Lens | null = null, clock = 0;
  const talk: [number, number] = [0, 0];
  function build() {
    const env = host.env(); sets = { ship: shipSet(env), pines: pinesSet(env) };
    for (const s of Object.values(sets)) { s.scene.environment = env; void host.warm(s.scene, eye); }
    return sets;
  }
  function through(where: Place) {
    const { renderer } = host, want = TAPS[host.tier()]; renderer.getDrawingBufferSize(size);
    if (!picture) { picture = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: host.tier() === "low" ? 0 : 4 }); picture.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType); }
    if (picture.width !== size.x || picture.height !== size.y) picture.setSize(size.x, size.y);
    if (!pane || taps !== want) { if (pane) { pane.removeFromParent(); pane.material.dispose(); } taps = want; pane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lensShader(want)); pane.frustumCulled = false; scene.add(pane); }
    const was = renderer.getRenderTarget(); renderer.setRenderTarget(picture); renderer.clear(); renderer.render(where.scene, eye); renderer.setRenderTarget(was);
    return pane.material.uniforms;
  }
  function close() {
    if (sets) for (const s of Object.values(sets)) strike(s.scene);
    if (pane) { pane.removeFromParent(); pane.geometry.dispose(); pane.material.dispose(); }
    picture?.depthTexture?.dispose(); picture?.dispose(); sets = null; picture = null; pane = null; on = null; lens = null;
  }
  return {
    scene, camera: eye,
    /** This frame, before the page renders. True: draw `scene` through `camera` instead of the world. Shut eyes draw
     *  the world behind the lids, so its first, slow frame is over before you ever see it. */
    step(p: Pov | null, says: Seat, beam: number, dt: number): boolean {
      if (!p) { if (sets) close(); return false; }
      const place = (sets ?? build())[p.where]; on = p.where; clock += dt;
      const ease1 = Math.min(1, dt * 9); talk[0] = mix(talk[0], says === "grey" ? 1 : 0, ease1); talk[1] = mix(talk[1], says === "other" ? 1 : 0, ease1);
      host.renderer.getDrawingBufferSize(size); const aspect = size.x / Math.max(1, size.y);
      lens = place.step({ t: p.t, now: clock, wide: clamp01((aspect - 0.5) / 1), still: host.still(), says: [talk[0], talk[1]], beam, up: p.up });
      eye.aspect = aspect; eye.fov = lens.fov; eye.position.copy(lens.from); eye.up.set(0, 1, 0); eye.lookAt(lens.at); eye.rotateZ(lens.roll); eye.updateProjectionMatrix(); eye.updateMatrixWorld();
      if (p.lids < 0.004) return false;
      const u = through(place); if (!picture) return false;
      u.tColor!.value = picture.texture; u.tDepth!.value = picture.depthTexture; u.uSize!.value.copy(size); u.uFar!.value = eye.far; u.uFocus!.value = lens.focus; u.uAperture!.value = lens.aperture; u.uBlur!.value = p.blur; u.uFlare!.value = lens.flare; u.uTime!.value = clock;
      return true;
    },
    /** The two greys' heads and the ship's window in the picture, for captions to sit by: the middle (0..1 from the top left) and half
     *  the height, as a share of the view's. */
    heads() {
      if (!sets || !on) return null;
      const { grey, other } = sets[on].marks(), port = sets[on].marks().window, head = (v: THREE.Vector3 | undefined, size = 0.19) => { if (!v) return null; const r = size / v.distanceTo(eye.position) / Math.tan(THREE.MathUtils.degToRad(eye.fov / 2)) / 2; v.project(eye); return { x: v.x / 2 + 0.5, y: 0.5 - v.y / 2, r }; }, a = head(grey), b = head(other);
      return a && b && { grey: a, other: b, window: head(port, 0.95) };
    },
    /** Where each thing stands on screen (0..1 from the top left, and how far off), for a probe. */
    state() {
      if (!sets || !on || !lens) return null;
      const at = Object.fromEntries(Object.entries(sets[on].marks()).map(([k, v]) => { const far = v.distanceTo(eye.position), p = v.project(eye); return [k, { x: +(p.x / 2 + 0.5).toFixed(3), y: +(0.5 - p.y / 2).toFixed(3), far: +far.toFixed(2), ahead: p.z < 1 }]; }));
      return { set: on, at, focus: +lens.focus.toFixed(2), fov: +lens.fov.toFixed(1), flare: +lens.flare.toFixed(2) };
    },
  };
}
