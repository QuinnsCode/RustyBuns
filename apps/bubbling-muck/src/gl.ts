// The muck's look: one full-screen shader. A pit of black oil, and every decision a dome of gas that heaves up
// under its skin. It draws at part of the screen's size, since everything in it is soft; the words are HTML on top.
import { MOST } from "./sim.ts";

/** x, y, r in CSS pixels; `heat` 0 to 1 is how pressing it is; `cold` 1 is a ghost (behind another question). */
export interface Seen { x: number; y: number; r: number; heat: number; cold: number }

/** The top of the muck at `x`: the same wave in the shader and for the words that ride on it. */
export const wave = (x: number, t: number) => 5 * Math.sin(x * 0.009 + t * 0.55) + 3.5 * Math.sin(x * 0.023 - t * 0.8);

const VERT = `#version 300 es
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 size; uniform float scale, t, top, trip; uniform int n;
uniform vec4 b[${MOST}]; uniform float cold[${MOST}];
out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// Slow folds in the sludge, longer across than down.
float folds(vec2 p) { vec2 q = p * vec2(.0052, .0085); float s = noise(q + vec2(t * .035, 0.));
  q += s * 1.4; return s * .6 + noise(q * 2.1 - vec2(0., t * .05)) * .3 + noise(q * 4.3 + 9.) * .1; }
vec3 film(float x) { return .5 + .5 * cos(6.2832 * (x + vec3(0., .33, .62))); }
// A swelling in the skin: how high, and its slope. Steep at the foot, like something pushing through.
vec3 dome(vec2 v, float r, float high) {
  float u = dot(v, v) / (r * r); if (u >= .998) return vec3(0.);
  float w = 1. - u; return vec3(high * pow(w, .8), v * (-1.6 * high / (r * r)) * pow(w, -.2));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y) / scale;
  float f0 = folds(p);
  vec3 h = vec3(f0, folds(p + vec2(3., 0.)) - f0, folds(p + vec2(0., 3.)) - f0) * vec3(1., .3333, .3333) * (34. + 30. * trip);
  float foot = 0., heat = 0., ghost = 0., near = 1e4;
  for (int i = 0; i < n; i++) {
    vec2 v = p - b[i].xy; float l = length(v) + .001, r = b[i].z, hot = b[i].w;
    r *= 1. + .018 * sin(t * (.5 + hot * .5) + float(i) * 2.4);
    // Gas under a heavy skin: a dome, the sludge it drags up around it, and slow rings going out.
    vec3 e = dome(v, r * 1.06, r * .56);
    float out_ = max(l - r, 0.), skirt = exp(-out_ / 16.) * 15.;
    h.yz += v / l * (l > r ? -skirt / 16. : 0.);
    float ring = exp(-out_ / (26. + 60. * hot)) * step(r, l) * (.08 + .16 * hot + .25 * trip);
    h.yz += v / l * cos(out_ * .16 - t * 1.1) * ring;
    if (e.x > foot) { foot = e.x; float set = smoothstep(r * 1.06, r * .9, l); h.yz = mix(h.yz, h.yz * .22, set) + e.yz * smoothstep(0., .12, 1. - l / (r * 1.06)) + v / l * -.9 * (1. - set); heat = hot * smoothstep(1., .55, l / r); ghost = cold[i]; }
    near = min(near, l - r);
  }
  // Small gas: a pimple swells in its patch of tar, bursts, and leaves a ring.
  vec2 cell = floor(p / 118.), at = (cell + .5 + (vec2(hash(cell), hash(cell + 7.)) - .5) * .5) * 118., v = p - at;
  float life = fract(t * (.07 + .06 * hash(cell + 3.)) + hash(cell + 1.)), pl = length(v) + .001;
  if (near > 12. && hash(cell + 11.) > .45) {
    if (life < .78) { float r = 3. + 15. * life; vec3 e = dome(v, r, r * .55); if (e.x > 0.) h.yz = e.yz; }
    else { float k = (life - .78) / .22; h.yz += v / pl * cos((pl - k * 46.) * .3) * exp(-abs(pl - k * 46.) / 7.) * .7 * (1. - k); }
  }

  // Black oil: nearly all of what you see is the room it mirrors. One big window, one thin strip, a pale floor.
  vec3 q = normalize(vec3(-h.y, h.z, 1.));
  float fres = .05 + .95 * pow(1. - q.z, 4.);
  float win = smoothstep(.4, .47, q.y) * smoothstep(.8, .72, q.y) * smoothstep(-.62, -.56, q.x) * smoothstep(.12, .06, q.x + q.y * .12);
  win *= 1. - .8 * smoothstep(.018, .008, abs(q.x + .24));
  float strip = smoothstep(.6, .68, q.x) * smoothstep(.86, .78, q.x) * smoothstep(-.5, .1, q.y);
  float haze = smoothstep(-.2, .9, q.y);
  vec3 c = vec3(.016, .013, .012) + vec3(.07, .064, .058) * haze;
  c += vec3(.93, .9, .84) * (win * .6 + strip * .22);
  c += vec3(.62, .57, .5) * fres * (.35 + .65 * haze);
  c += vec3(.2, .15, .11) * smoothstep(.2, .8, -q.y) * .35;
  // What presses hardest has stretched the skin thin: something red and old shows under it.
  if (foot > 0.) { c += vec3(.34, .035, .02) * heat * heat * smoothstep(.3, .95, q.z) * .34; c *= 1. - .45 * ghost; }
  // Oil on water: barely there, until you turn the trip up.
  vec3 oil = film(f0 * 2.2 + q.x * .7 - q.y * .9 + t * .02);
  c += (oil - .35) * (.008 + .55 * trip * trip) * (.25 + haze + fres * 1.6) * (foot > 0. ? mix(1., .55, q.z) : 1.);

  // The far edge of the pit, and the pale air over it.
  float lip = top + 5. * sin(p.x * .009 + t * .55) + 3.5 * sin(p.x * .023 - t * .8);
  float dy = p.y - lip;
  c = mix(vec3(.5, .47, .43), c, smoothstep(0., 9., dy));
  c *= mix(.45, 1., smoothstep(2., 60., dy));
  c = mix(vec3(.85, .827, .78), c, smoothstep(-.8, .8, dy));
  o = vec4(max(c, 0.), 1.);
}`;

export interface Look { draw(o: { w: number; h: number; top: number; t: number; trip: number; seen: readonly Seen[] }): void }

/** Null when this browser has no WebGL2: the page then draws plain round bubbles (style.css `.flat`). */
export function look(canvas: HTMLCanvasElement): Look | null {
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
  const u = (k: string) => gl.getUniformLocation(prog, k), at = { size: u("size"), scale: u("scale"), t: u("t"), top: u("top"), trip: u("trip"), n: u("n"), b: u("b"), cold: u("cold") };
  const b = new Float32Array(MOST * 4), cold = new Float32Array(MOST);
  return {
    draw({ w, h, top, t, trip, seen }) {
      // About 700 thousand pixels at most, whatever the screen.
      const scale = Math.min(1, Math.sqrt(700_000 / (w * h)));
      const cw = Math.round(w * scale), ch = Math.round(h * scale);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      gl.viewport(0, 0, cw, ch);
      seen.forEach((s, i) => { b.set([s.x, s.y, s.r, s.heat], i * 4); cold[i] = s.cold; });
      gl.uniform2f(at.size, w, h); gl.uniform1f(at.scale, scale); gl.uniform1f(at.t, t); gl.uniform1f(at.top, top); gl.uniform1f(at.trip, trip);
      gl.uniform1i(at.n, seen.length); gl.uniform4fv(at.b, b); gl.uniform1fv(at.cold, cold);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
