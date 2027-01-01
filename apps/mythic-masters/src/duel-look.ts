// How a fight is lit (#8261). Out in the wild and in a lair the two stand in a pool of light, the rest falls away to
// dark, and a low light from behind draws an edge on both. In the stadium the crowd drops back: dimmer, and out of focus
// on a machine that runs the bloom chain. The pool's lamp takes the sun's place, so a fight has as many lights, and one
// shadow map, as it had before.
import * as THREE from "three";
import type { Skin } from "./arena.ts";
import type { V3 } from "./sim.ts";

/** What a fight keeps of the light it had, outside the pool: the sky's fill, the room's, unlit things, the fog's colour. */
const DARK = { fill: 0.14, bounce: 0.3, room: 0.07, flat: 0.2, fog: 0.035, sky: 0.05, near: 9, far: 46 } as const;
const POOL = { height: 11, power: 3.7, least: 3.6, room: 2 } as const;
/** The edge light: how strong, and how low behind them it stands (a high one lit the whole floor). */
const EDGE = { power: 3.3, rise: 0.13 } as const;
/** Day's lamp is a low sun's; night's is the moon's. */
const KEY = { day: 0xffe0b8, night: 0xa9c4ff } as const;
/** The stands: how much of their light they keep. */
const STANDS = 0.42;

export type Lit = "duel" | "stadium" | "plain";
/** Region fights and lairs go dark; the stadium stays one; the other practice rings keep their own light. */
export const litAs = (skin: Skin): Lit => (skin.region || skin.pocket ? "duel" : skin.props === "stands" ? "stadium" : "plain");

const materialsOf = (o: THREE.Object3D): THREE.Material[] => (o instanceof THREE.Mesh || o instanceof THREE.Sprite ? [o.material].flat() : []);

export class DuelLook {
  readonly kind: Lit;
  private on = false;
  private undo: (() => void)[] = [];
  private lamp: THREE.SpotLight | null = null;
  private readonly from = new THREE.Vector2(-0.8, 0.6);
  private readonly mid = new THREE.Vector2();
  private wide = 0;

  /** `night`: 0 by day to 1 after dark, from the world the fight was met in. */
  constructor(private readonly scene: THREE.Scene, private readonly arena: THREE.Group, private readonly skin: Skin, private readonly night: number) {
    this.kind = litAs(skin);
    this.light(true);
  }
  /** How far out of focus what stands well behind the two is, 0 to 1. */
  get soft() { return this.on && this.kind !== "plain" ? 1 : 0; }

  /** Light the fight this way, or (a probe's before) as the arena came. */
  light(on: boolean) {
    if (on === this.on) return;
    this.on = on;
    for (const u of this.undo) u();
    this.undo = [];
    if (on && this.kind === "stadium") this.dimStands();
    if (on && this.kind === "duel") this.darken();
    if (on && this.skin.props === "train" && this.night > 0) this.nightfall();
  }
  private keep<K extends string>(o: Record<K, number>, k: K, v: number) { const was = o[k]; this.undo.push(() => { o[k] = was; }); o[k] = v; }
  private tint(c: THREE.Color, k: number) { const was = c.clone(); this.undo.push(() => { c.copy(was); }); c.multiplyScalar(k); }

  /** The flatcar keeps its open sky, so after dark that is a night one. */
  private nightfall() {
    const { scene, arena } = this, k = 1 - 0.8 * this.night;
    this.keep(scene, "environmentIntensity", scene.environmentIntensity * k);
    if (scene.background instanceof THREE.Color) this.tint(scene.background, k * 0.6);
    if (scene.fog instanceof THREE.Fog) this.tint(scene.fog.color, k * 0.6);
    arena.traverse((o) => {
      if (o instanceof THREE.HemisphereLight || o instanceof THREE.DirectionalLight) this.keep(o, "intensity", o.intensity * (o.name === "rim" ? 1 : k + 0.12));
      if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial) for (const u of ["top", "horizon", "cloud"]) { const c: unknown = o.material.uniforms[u]?.value; if (c instanceof THREE.Color) this.tint(c, k * 0.6); }
    });
  }
  private dimStands() {
    const seen = new Set<THREE.Material>();
    this.arena.getObjectByName("stands")?.traverse((o) => {
      for (const m of materialsOf(o)) {
        if (!(m instanceof THREE.MeshStandardMaterial) || seen.has(m)) continue;
        seen.add(m);
        this.tint(m.color, STANDS); this.keep(m, "envMapIntensity", STANDS);
        if (m.emissiveIntensity > 1) this.keep(m, "emissiveIntensity", 0.9); // the floodlights
      }
    });
  }
  private darken() {
    const { scene, arena } = this, dusk = 1 - 0.35 * this.night, inside = !!this.skin.pocket;
    this.keep(scene, "environmentIntensity", DARK.room * dusk);
    if (scene.background instanceof THREE.Color) this.tint(scene.background, inside ? 0.5 : DARK.fog * dusk);
    if (scene.fog instanceof THREE.Fog) {
      this.tint(scene.fog.color, inside ? 0.5 : DARK.fog * dusk);
      this.keep(scene.fog, "near", Math.min(scene.fog.near, DARK.near)); this.keep(scene.fog, "far", Math.min(scene.fog.far, DARK.far));
    }
    for (const o of arena.children) {
      if (o instanceof THREE.HemisphereLight) this.keep(o, "intensity", o.intensity * DARK.fill * dusk);
      if (!(o instanceof THREE.DirectionalLight)) continue;
      if (o.name === "rim") this.keep(o, "intensity", EDGE.power);
      else if (o.castShadow) { o.visible = false; this.undo.push(() => { o.visible = true; }); this.from.set(o.position.x, o.position.z).normalize(); }
      else this.keep(o, "intensity", o.intensity * DARK.bounce);
    }
    // what no light reaches (the sky, the lake, mist, painted lines) is turned down by hand; a lair's lanterns stay lit
    const seen = new Set<THREE.Material>();
    if (!inside) arena.traverse((o) => {
      for (const m of materialsOf(o)) {
        if (seen.has(m)) continue;
        seen.add(m);
        if ((m instanceof THREE.MeshBasicMaterial || m instanceof THREE.SpriteMaterial) && m.blending !== THREE.AdditiveBlending) this.tint(m.color, DARK.flat);
        else if (m instanceof THREE.ShaderMaterial) for (const u of Object.values(m.uniforms)) if (u.value instanceof THREE.Color) this.tint(u.value, m.uniforms.horizon ? DARK.sky * dusk : DARK.flat);
      }
    });
    const lamp = (this.lamp = new THREE.SpotLight(new THREE.Color(KEY.day).lerp(new THREE.Color(KEY.night), this.night), POOL.power * (1 - 0.35 * this.night), 0, 0.5, 1, 0));
    lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.bias = -0.0006; lamp.shadow.normalBias = 0.03; lamp.shadow.radius = 3;
    lamp.shadow.camera.near = 2; lamp.shadow.camera.far = 40;
    arena.add(lamp, lamp.target);
    this.wide = 0;
    this.undo.push(() => { arena.remove(lamp, lamp.target); lamp.dispose(); this.lamp = null; });
  }

  /** Each frame: the pool follows the two, as wide as they stand apart, and the edge light stays behind them as you see it. */
  update(camera: THREE.Camera, a: V3, b: V3, tall: number, dt: number) {
    if (!this.lamp) return;
    const want = Math.max(POOL.least, Math.hypot(a.x - b.x, a.z - b.z) / 2 + POOL.room + tall * 0.4), k = this.wide ? 1 - Math.exp(-5 * dt) : 1, mid = this.mid;
    mid.x += ((a.x + b.x) / 2 - mid.x) * k; mid.y += ((a.z + b.z) / 2 - mid.y) * k;
    this.wide += (want - this.wide) * k;
    const high = Math.max(POOL.height, this.wide * 1.3 + Math.max(a.y, b.y) + tall);
    this.lamp.position.set(mid.x + this.from.x * high * 0.5, high, mid.y + this.from.y * high * 0.5);
    this.lamp.target.position.set(mid.x, 0, mid.y);
    this.lamp.angle = Math.min(1.2, Math.atan((this.wide * 1.2) / high));
    const dx = mid.x - camera.position.x, dz = mid.y - camera.position.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
    this.arena.getObjectByName("rim")?.position.set(ux * 14 - uz * 5, 14 * EDGE.rise, uz * 14 + ux * 5);
  }
}

/** The fight's far background, softly out of focus: a dozen looks at the picture, only for what stands well past the foe.
 * main.ts's grade pass reads the picture through `look`. */
export const SOFT = {
  uniforms: { tDepth: { value: null as THREE.Texture | null }, soft: { value: 0 }, focus: { value: 20 }, lens: { value: new THREE.Vector2(0.1, 300) }, px: { value: new THREE.Vector2(1, 1) } },
  pars: `uniform sampler2D tDepth; uniform float soft; uniform float focus; uniform vec2 lens; uniform vec2 px;
float farOff(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * lens.x * lens.y / (lens.y + lens.x - z * (lens.y - lens.x)); }
vec4 look(sampler2D t, vec2 uv) {
  vec4 c = texture2D(t, uv);
  if (soft <= 0.0) return c;
  float k = soft * smoothstep(focus, focus * 1.6 + 6.0, farOff(uv));
  if (k <= 0.01) return c;
  float n = 1.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 12.0) * 6.5 * k;
    vec2 at = uv + vec2(cos(a), sin(a)) * r * px;
    float w = step(focus, farOff(at)); // nothing of the two bleeds into what is behind them
    c += texture2D(t, at) * w; n += w;
  }
  return c / n;
}
`,
};
