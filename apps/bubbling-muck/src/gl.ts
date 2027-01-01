// The muck's look: one full-screen shader. Blood on top, tar below, and every bubble a soft shape that runs into its
// neighbours. It draws at part of the screen's size, since everything in it is soft; the words are HTML on top.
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
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
vec3 film(float x) { return .5 + .5 * cos(6.2832 * (x + vec3(0., .33, .62))); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y) / scale;
  // The tar folds over itself slowly.
  vec2 q = p * .0042;
  vec2 fold = vec2(fbm(q + vec2(0., t * .03)), fbm(q + vec2(5.2, 1.3 - t * .024)));
  float tar = fbm(q * 1.3 + fold * (1.2 + trip * 1.6) + vec2(0., t * .02));
  vec2 pp = p + (fold - .5) * 9. * trip;

  // How far to the nearest bubble, with neighbours running together; and whose heat this is.
  float d = 1e4, sum = 0., heat = 0., ghost = 0., big = 0.; vec2 away = vec2(0.);
  float goo = 7. + trip * 9.;
  for (int i = 0; i < n; i++) {
    vec2 v = pp - b[i].xy; float l = length(v) + .001;
    float beat = b[i].w * b[i].w * (2. + 3. * trip) * pow(.5 + .5 * sin(t * (1.6 + b[i].w * 2.6) + float(i)), 6.);
    float e = l - b[i].z - beat;
    float h = clamp(.5 + .5 * (d - e) / goo, 0., 1.);
    d = mix(d, e, h) - goo * .6 * h * (1. - h);
    float w = exp(-max(e, -60.) / 15.);
    sum += w; heat += w * b[i].w; ghost += w * cold[i]; big += w * b[i].z; away += w * v / l;
  }
  sum += 1e-5; heat /= sum; ghost /= sum; big = max(big / sum, 1.); away /= sum;

  // Tar: near black, with wet ridges, and rings pushed out from whatever presses hardest.
  float ridge = smoothstep(.46, .62, tar) * smoothstep(.78, .6, tar);
  vec3 c = mix(vec3(.045, .006, .018), vec3(.24, .018, .062), ridge);
  float ring = sin(d * .17 - t * 1.5 + fold.x * 7. * trip);
  c += vec3(.62, .03, .1) * smoothstep(.55, 1., ring) * exp(-d / (36. + 120. * heat)) * (.14 + .5 * trip) * (.25 + heat);
  c += vec3(.5, .02, .08) * heat * exp(-max(d, 0.) / 22.) * .5;
  // Past halfway on the slider the rings turn to oil, and the tar blooms.
  float far = smoothstep(.5, 1., trip);
  if (far > 0.) {
    vec3 oil = film(d * .006 + fold.x * 1.8 - t * .07);
    c = mix(c, oil * (.1 + .75 * smoothstep(.1, 1., ring)) * (.35 + ridge), far * .62 * exp(-max(d, 0.) / 260.));
  }

  // A bubble: dark wet middle for the words, bright skin, an oily film at the rim.
  float in_ = smoothstep(1.2, -1.2, d);
  if (in_ > 0.) {
    float deep = clamp(-d / (big * .55), 0., 1.), rim = pow(1. - deep, 3.);
    vec3 warm = mix(vec3(.2, .03, .12), vec3(.69, .03, .12), smoothstep(.08, .62, heat));
    vec3 k = warm * (.72 + .28 * rim) + warm * (tar - .5) * .35;
    k += film(rim * 1.1 + fold.y * 1.5 + t * .05) * rim * rim * (.1 + .5 * trip + .5 * far);
    float lit = dot(away, normalize(vec2(-.5, -.85)));
    k += vec3(1., .8, .74) * smoothstep(.62, .95, lit) * smoothstep(.0, .14, deep) * smoothstep(.36, .16, deep) * .7;
    k += vec3(1., .3, .3) * smoothstep(.16, .0, deep) * .35 * (1. + heat);
    k = mix(k, c * 1.3 + vec3(.3, .1, .16) * rim, ghost * .8);
    c = mix(c, k, in_);
  }

  // The blood on top, with a lit lip and a few slow drips.
  float lip = top + 5. * sin(p.x * .009 + t * .55) + 3.5 * sin(p.x * .023 - t * .8);
  float cell = floor(p.x / 46.), dx = (fract(p.x / 46.) - .5) * 46., h0 = hash(vec2(cell, 3.));
  float fall = h0 > .55 ? (12. + 30. * h0) * (.55 + .45 * sin(t * (.2 + h0 * .25) + h0 * 40.)) : 0.;
  float drip = lip + fall * (.55 * smoothstep(5.5, 3.5, abs(dx)) + .45 * exp(-dx * dx / 60.)) * step(abs(dx), 22.);
  float up = smoothstep(.8, -.8, p.y - drip);
  c = mix(c * smoothstep(-4., 16., p.y - drip), vec3(.88, .078, .184), up);
  c += vec3(.5, .2, .2) * up * smoothstep(5., 0., drip - p.y);
  o = vec4(c, 1.);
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
