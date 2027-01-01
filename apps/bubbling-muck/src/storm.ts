// What is behind the cards: shadow clouds that turn slowly above and below you, with a stormy fire deep inside them.
// It is the same sphere, so it turns with your head. Thin where the cards are, so they stay easy to read.
import type { Look } from "./lay.ts";

const VERT = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 size, look; uniform float scale, mid, radius, band, t;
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
  float turn = t * .035 * (smoothstep(-.3, .3, v.y) * 2. - 1.) , c = cos(turn), n = sin(turn);
  vec3 d = vec3(v.x * c + v.z * n, v.y, v.z * c - v.x * n) * vec3(2.3, 5.2, 2.3);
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
  col += vec3(.62, .13, .05) * fire + vec3(.5, .3, .08) * fire * fire * .8;
  // The smoke is lit by what burns under it, so it has a bright side and a dark one.
  float lit = clamp((smoke - cloud(d + bend * 3.2 + vec3(0., .22 * sign(v.y), t * .02))) * 3.5, 0., 1.);
  col += (vec3(.5, .17, .06) * (.25 + swell) + vec3(.05)) * lit * thick * mix(.35, 1., away);
  o = vec4(col + (hash(vec3(gl_FragCoord.xy, 1.)) - .5) / 200., 1.);
}`;

export interface Storm { draw(o: { w: number; h: number; mid: number; radius: number; band: number; look: Look; t: number }): void }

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
  const u = (k: string) => gl.getUniformLocation(prog, k), at = { size: u("size"), look: u("look"), scale: u("scale"), mid: u("mid"), radius: u("radius"), band: u("band"), t: u("t") };
  return {
    draw({ w, h, mid, radius, band, look, t }) {
      // Smoke is soft, so a small picture stretched over the screen looks the same and costs little.
      const scale = Math.min(1, Math.sqrt(200_000 / (w * h))), cw = Math.round(w * scale), ch = Math.round(h * scale);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      gl.viewport(0, 0, cw, ch);
      gl.uniform2f(at.size, w, h); gl.uniform2f(at.look, look.yaw, look.pitch);
      gl.uniform1f(at.scale, scale); gl.uniform1f(at.mid, mid); gl.uniform1f(at.radius, radius); gl.uniform1f(at.band, band); gl.uniform1f(at.t, t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
