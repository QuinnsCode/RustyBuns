// The lens the films are shot through: a set is rendered to a picture with its depth, and that picture drawn soft in front
// of and behind where the shot focuses, darker at its corners, with a little grain. The opening (src/saucer.ts) and the
// boundary legends' films (src/films/) use it. The page renders `scene` in the set's place, so bloom and brightness
// work as they do everywhere.
import * as THREE from "three";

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

/** Sharp `focus` metres off, `aperture` how shallow (0: sharp all through), `blur` over everything, `flare` light spilling over the view (0..1). */
export interface Look { focus: number; aperture: number; blur?: number; flare?: number }
export interface LensHost { renderer: THREE.WebGLRenderer; tier: () => keyof typeof TAPS }

export function lens({ renderer, tier }: LensHost) {
  const scene = new THREE.Scene(), size = new THREE.Vector2();
  let picture: THREE.WebGLRenderTarget | null = null, pane: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null, taps = 0;
  /** The picture and the pane it is shown on, made for the screen's size and tier. */
  function up() {
    const want = TAPS[tier()]; renderer.getDrawingBufferSize(size);
    if (!picture) { picture = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: tier() === "low" ? 0 : 4 }); picture.depthTexture = new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType); }
    if (picture.width !== size.x || picture.height !== size.y) picture.setSize(size.x, size.y);
    if (!pane || taps !== want) { if (pane) { pane.removeFromParent(); pane.material.dispose(); } taps = want; pane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lensShader(want)); pane.frustumCulled = false; scene.add(pane); }
    return { picture, pane };
  }
  /** Lets the picture go (it is the screen's size) and keeps the pane, its shader compiled. */
  function rest() { picture?.depthTexture?.dispose(); picture?.dispose(); picture = null; }
  return {
    scene, rest,
    /** What a set is drawn into, for compiling its shaders. */
    target: () => up().picture,
    /** Takes `set` through `eye` into `scene`. */
    shoot(set: THREE.Scene, eye: THREE.PerspectiveCamera, look: Look, time: number) {
      const { picture, pane } = up();
      const was = renderer.getRenderTarget(); renderer.setRenderTarget(picture); renderer.clear(); renderer.render(set, eye); renderer.setRenderTarget(was);
      const u = pane.material.uniforms;
      u.tColor!.value = picture.texture; u.tDepth!.value = picture.depthTexture; u.uSize!.value.copy(size); u.uFar!.value = eye.far; u.uFocus!.value = look.focus; u.uAperture!.value = look.aperture; u.uBlur!.value = look.blur ?? 0; u.uFlare!.value = look.flare ?? 0; u.uTime!.value = time;
    },
    close() {
      if (pane) { pane.removeFromParent(); pane.geometry.dispose(); pane.material.dispose(); }
      pane = null; rest();
    },
  };
}
