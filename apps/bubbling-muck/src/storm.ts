// Everything that is smoke. Shadow clouds turn slowly above and below you, with a stormy fire deep inside them, and every
// decision is a cloud of its own: dark oily smoke with torn edges, its words on top as HTML. It is all one sphere, so it
// turns with your head.
import type { Look } from "./lay.ts";

/** More than are ever in front of you at once. */
const MOST = 160;

const VERT = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 size, look; uniform float scale, mid, radius, band, t; uniform int n;
uniform vec4 a[${MOST}], b[${MOST}];
out vec4 o;
float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float cloud(vec3 p) { float s = 0., a = .53; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + vec3(11.3, 5.1, 7.7); a *= .48; } return s; }
void main() {
  // Which way this pixel looks: across, down, ahead.
  vec2 s = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y) / scale;
  vec3 v = normalize(vec3(s.x - size.x * .5, s.y - mid, radius));
  float cp = cos(look.y), sp = sin(look.y), cy = cos(look.x), sy = sin(look.x);
  v = vec3(v.x, v.y * cp + v.z * sp, v.z * cp - v.y * sp);
  v = vec3(v.x * cy + v.z * sy, v.y, v.z * cy - v.x * sy);
  // The sky turns one way and what is below turns the other.
  float turn = t * .035 * (smoothstep(-.3, .3, v.y) * 2. - 1.) , c = cos(turn), k = sin(turn);
  vec3 d = vec3(v.x * c + v.z * k, v.y, v.z * c - v.x * k) * vec3(2.3, 5.2, 2.3);
  // Smoke bent by smoke: that is what makes it curl.
  vec3 bend = vec3(cloud(d + vec3(0., t * .03, 0.)), cloud(d + vec3(5.2, -t * .025, 1.3)), cloud(d + vec3(9.1, 2.7, t * .03))) - .5;
  float smoke = cloud(d + bend * 3.2 + vec3(0., 0., t * .02)), wisp = 1. - abs(2. * cloud(d * 1.7 + bend * 4.5) - 1.);
  float away = smoothstep(band * .25, band + .12, abs(asin(clamp(v.y, -1., 1.))));
  float thick = smoothstep(.36, .74, smoke) * mix(.42, 1., away);
  // The fire is behind the smoke: it shows through the thin places, and swells and sinks like far lightning.
  float swell = smoothstep(.42, .78, noise(vec3(d.xz * .55, t * .16))) , heart = pow(clamp(wisp, 0., 1.), 3.5) * smoothstep(.56, .3, smoke);
  float fire = (heart * (.1 + .75 * swell) + swell * .2 * smoothstep(.62, .36, smoke)) * mix(.32, 1., away);
  // Threads of paler smoke, drawn out long: the wisps.
  float thread = pow(clamp(1. - abs(2. * cloud(d * vec3(1.1, 2.6, 1.1) + bend * 6. + 3.) - 1.), 0., 1.), 6.) * smoothstep(.3, .6, smoke);
  vec3 col = vec3(.039, .035, .031) + vec3(.2, .175, .16) * thick * (.35 + .65 * wisp) + vec3(.2, .18, .165) * thread * mix(.3, 1., away);
  col += (vec3(.62, .13, .05) * fire + vec3(.5, .3, .08) * fire * fire * .8) * .6;
  // The smoke is lit by what burns under it, so it has a bright side and a dark one.
  float lit = clamp((smoke - cloud(d + bend * 3.2 + vec3(0., .22 * sign(v.y), t * .02))) * 3.5, 0., 1.);
  col += (vec3(.5, .17, .06) * (.25 + swell) + vec3(.05)) * lit * thick * mix(.35, 1., away);

  // The decisions. Each pulls at the same smoke, so its edge curls and tears, and two that touch share a dark fold.
  vec2 u = s / 130.;
  vec2 curl = vec2(cloud(vec3(u, t * .06)), cloud(vec3(u + 9., t * .05))) - .5;
  // Long thin streaks that blow sideways: the wisps.
  vec2 blown = vec2(u.x * 1.6, u.y * 5.) + curl * vec2(1.5, 5.);
  vec2 fray = vec2(noise(vec3(blown * 2., t * .2)), noise(vec3(blown * 2.6 + 7., t * .17))) - .5;
  float streak = noise(vec3(blown * vec2(1.4, 2.6) + vec2(t * .2, 9.), t * .05));
  // Where clouds meet they melt into one: each counts for as much as you are inside it, so nothing has an outline.
  float sum = 1e-5, heat = 0., near = 0., mark = 0., cold = 0., blow = 0., seed = 0., glow = 0., whole = 0., wd = 9., wh = 0.; vec2 wq = vec2(0.); vec2 in_ = vec2(0.);
  for (int i = 0; i < n; i++) {
    vec2 q = s - a[i].xy, half_ = a[i].zw; float burst = b[i].w; half_ *= 1. + burst * 1.4;
    if (abs(q.x) > half_.x * 2.3 || abs(q.y) > half_.y * 3.2) continue;
    float full = floor(abs(b[i].y)) / 50.;
    if (full > whole) {
      // Gathered: the same smoke, pulled in to one round heap with a soft, torn edge.
      vec2 g = (q + (curl * .9 + fray * .35) * half_.y) / (half_ * vec2(1.16, 1.3));
      whole = full; wq = g; wh = b[i].x;
      wd = pow(pow(abs(g.x), 2.6) + pow(abs(g.y), 2.6), .385) * (1.16 - .32 * noise(vec3(q / half_.y * 1.5 + b[i].z * 40., t * .05))) + burst;
    }
    q += (curl * (2.1 + 3. * burst) + fray * vec2(1.3, .6)) * half_.y;
    // Lumps, different on every one: a cloud is a heap of smaller clouds.
    float one = b[i].z * 40., lump = noise(vec3(q / half_.y * vec2(.8, 1.1) + one, t * .06 + one));
    float d = length(q / half_ * vec2(.86, .8)) * (1.38 - .76 * lump) + burst * .5, w1 = exp(-d * 5.5), hot = b[i].x;
    float on_ = full;
    sum += w1; heat += w1 * hot; near += w1 * fract(abs(b[i].y)); mark += w1 * on_; cold += w1 * step(b[i].y, 0.); blow += w1 * burst; seed += w1 * one; in_ += w1 * q / half_;
    glow += hot * exp(-max(d - .7, 0.) * 4.) * (1. - burst);
  }
  float d1 = -log(sum) / 5.5;
  heat /= sum; near /= sum; mark /= sum; cold /= sum; blow /= sum; in_ /= sum;
  if (d1 < 1.9) {
    float gone = (1. - blow) * (1. - blow), body = smoothstep(1.3, .45, d1 + (streak - .5) * .55) * gone;
    // Oil in the smoke: a slow sheen that slides over the dark, in the colours of a film of oil, and wet light on top.
    float swirl = cloud(vec3(u * vec2(1.5, 2.6) + curl * 3.4, t * .06)), vein = pow(clamp(1. - abs(2. * swirl - 1.), 0., 1.), 5.);
    vec3 oil = .5 + .5 * cos(6.2832 * (swirl * 1.9 + in_.y * .25 + vec3(.0, .16, .34)));
    vec3 inside = vec3(.022, .019, .018) + vec3(.07, .062, .06) * swirl * smoothstep(.1, .9, d1) + oil * vec3(.15, .1, .14) * vein * (.4 + .6 * near) + vec3(.2, .185, .17) * vein * smoothstep(.1, -.9, in_.y) * (.4 + .6 * near);
    inside += vec3(.62, .17, .035) * heat * (smoothstep(.1, 1., d1) * (.15 + .95 * swirl) + .06);
    float rim = smoothstep(1.5, .8, d1) * smoothstep(.35, .85, d1), torn = smoothstep(.32, .78, streak) * (.2 + 1.2 * swirl);
    vec3 edge = mix(vec3(.3, .275, .255), vec3(1., .4, .1), clamp(heat, 0., 1.)) * (.4 + .6 * near) * (1. - .6 * mark);
    col = mix(col, inside * (1. - .35 * cold), body * .93);
    col += edge * rim * torn * gone * (1. - .5 * cold) + vec3(1., .45, .12) * blow * (1. - blow) * 2. * smoothstep(1.3, .4, d1);
  }
  if (whole > 0. && wd < 1.6) {
    // A few shades lighter than the smoke around it, lit from above, still dark enough behind the words.
    float roll = cloud(vec3(u * vec2(1.3, 2.2) + curl * 2.6, t * .06 + 5.)), body = smoothstep(1.12, .86, wd) * whole;
    vec3 lit = vec3(.125, .112, .106) + vec3(.2, .18, .168) * roll * smoothstep(1., -1., wq.y) + vec3(.24, .22, .2) * smoothstep(.5, 1., wd) * roll;
    lit += vec3(.6, .17, .035) * wh * (smoothstep(.25, 1.05, wd) * (.3 + .8 * roll) + .1);
    col = mix(col, lit, body * .96);
    col += mix(vec3(.42, .39, .36), vec3(1., .45, .14), clamp(wh, 0., 1.)) * smoothstep(1.35, .98, wd) * smoothstep(.7, .98, wd) * (.25 + .9 * streak) * .6 * whole;
  }
  col += vec3(.75, .24, .05) * min(glow, 1.4) * .1;
  // Black, greys and white. Only what burns hardest keeps its ember; weaker warmth is just paler smoke.
  float burn = smoothstep(.2, .46, col.r - col.b), light = dot(col, vec3(.42, .46, .12));
  col = mix(vec3(light) * vec3(.98, 1., 1.03), vec3(1., .42, .12) * (1. - exp(-light * light * 7.)), burn);
  o = vec4(col + (hash(vec3(gl_FragCoord.xy, 1.)) - .5) / 200., 1.);
}`;

/** One decision's cloud, in pixels on the screen. `full`: 0 loose smoke, 1 gathered into a whole cloud. `burst`: 0 whole, 1 blown away. */
export interface Puff { x: number; y: number; w: number; h: number; heat: number; near: number; full: number; cold: boolean; seed: number; burst: number }
export interface Storm { draw(o: { puffs: readonly Puff[]; w: number; h: number; mid: number; radius: number; band: number; look: Look; t: number }): void }

/** Null when this browser has no WebGL2: the wall is then plain dark. */
export function storm(canvas: HTMLCanvasElement): Storm | null {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(prog)); return null; }
  gl.useProgram(prog);
  const u = (k: string) => gl.getUniformLocation(prog, k), at = { size: u("size"), look: u("look"), scale: u("scale"), mid: u("mid"), radius: u("radius"), band: u("band"), t: u("t"), n: u("n"), a: u("a"), b: u("b") };
  const a = new Float32Array(MOST * 4), b = new Float32Array(MOST * 4);
  return {
    draw({ w, h, mid, radius, band, look, t, puffs }) {
      // Smoke is soft, so a small picture stretched over the screen looks the same and costs little.
      const scale = Math.min(1, Math.sqrt(300_000 / (w * h))), cw = Math.round(w * scale), ch = Math.round(h * scale);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      gl.viewport(0, 0, cw, ch);
      gl.uniform2f(at.size, w, h); gl.uniform2f(at.look, look.yaw, look.pitch);
      gl.uniform1f(at.scale, scale); gl.uniform1f(at.mid, mid); gl.uniform1f(at.radius, radius); gl.uniform1f(at.band, band); gl.uniform1f(at.t, t);
      const some = puffs.slice(0, MOST);
      // The second number carries three things: `near` after the point, `full` in fiftieths before it, and below 0 for one
      // that waits behind another.
      some.forEach((p, i) => { a.set([p.x, p.y, p.w, p.h], i * 4); b.set([p.heat, (p.cold ? -1 : 1) * (Math.round(p.full * 50) + Math.max(.01, Math.min(.99, p.near))), p.seed, p.burst], i * 4); });
      gl.uniform1i(at.n, some.length); gl.uniform4fv(at.a, a); gl.uniform4fv(at.b, b);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
