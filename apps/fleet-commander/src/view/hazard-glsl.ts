// The shaders of what a battlefield has in it: the black hole, the cloud with lightning in it, and the noise they and
// the films' fire are made of. The films (cinema/hazards.ts) and the battle table (view/anomalies.ts) both draw with them;
// `TABLE` is the table's cut: seen from above, in fewer steps, with nothing behind it to bend.

export const NOISE = /* glsl */ `
float h13(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
/* Hot gas by temperature, 0 (out) to 1 (white hot). */
vec3 burn(float t){ t = clamp(t, 0., 1.); return vec3(1.,.13,.02)*smoothstep(.02,.35,t)*1.6 + vec3(1.,.5,.12)*smoothstep(.25,.7,t)*4. + vec3(1.,.86,.62)*smoothstep(.6,1.,t)*11.; }
`;

/** Each pixel's ray is walked through the hole's pull a step at a time, so the far side of its disc is seen lifted over the
 *  top and folded up from below, and the stars round it are smeared into arcs. Lengths are in shadow radii over 2.6. */
export const HOLE_FRAG = /* glsl */ `
varying vec3 vAt; uniform vec3 uEye, uMid, uNorm; uniform float uR, uT; uniform samplerCube uSky;
${NOISE}
#ifdef TABLE
#define STEPS 80
#else
#define STEPS 170
#endif
vec3 stars(vec3 d){ vec3 q = d * 210., c = floor(q); float h = h13(c); vec3 o = fract(q) - .5 - (vec3(h13(c + 3.), h13(c + 7.), h13(c + 11.)) - .5) * .7; return vec3(.85, .92, 1.) * step(.988, h) * smoothstep(.16, .0, length(o)) * (1. + 5. * pow(fract(h * 977.), 8.)); }
void main(){
  float rs = uR / 2.6; vec3 p = (uEye - uMid) / rs, v = normalize(vAt - uEye); float far = 17.;
  float b = dot(p, v), c = dot(p, p) - far * far, k = b * b - c; if (k < 0.) discard;
  float into = -b - sqrt(k); if (into > 0.) p += v * into;
  vec3 first = v; float h2 = dot(cross(p, v), cross(p, v)); vec3 col = vec3(0.); float clear = 1., least = 1e3; bool fell = false;
  vec3 ax = normalize(cross(uNorm, vec3(.3, .2, .9))), ay = cross(uNorm, ax);
  for (int i = 0; i < STEPS; i++) {
    float r2 = dot(p, p), r = sqrt(r2); least = min(least, r); if (r < 1.) { fell = true; break; } if (r > far + .5) break;
    float dt = clamp(r * .085, .035, .8); vec3 was = p; v += -1.5 * h2 * p / (r2 * r2 * r) * dt; p += v * dt;
    float s0 = dot(was, uNorm), s1 = dot(p, uNorm);
    if (s0 * s1 < 0.) { vec3 q = mix(was, p, s0 / (s0 - s1)); float d = length(q);
      if (d > 2.7 && d < 12.) { float a = atan(dot(q, ay), dot(q, ax)), turn = a + uT * 5. / pow(d, 1.5);
        float lanes = .55 + .75 * fbm(vec3(d * 3.4, 3., 1.)) , knots = fbm(vec3(cos(turn) * d * .9, sin(turn) * d * .9, d * .7)), fine = fbm(vec3(cos(turn) * d * 2.4, d * 6., sin(turn) * d * 2.4));
        float body = smoothstep(2.7, 3.3, d) * smoothstep(12., 6., d) * lanes * (.25 + knots * 1.25) * (.6 + fine * .8);
        /* The side coming at us is brighter and bluer, the side going away dim and red. */
        vec3 way = normalize(cross(uNorm, q)); float beam = pow(1. / (1. + .62 * dot(way, normalize(v)) / sqrt(d * .33)), 3.);
        float heat = pow(3. / d, 1.1) * beam; vec3 tone = mix(vec3(1., .32, .08), vec3(1., .78, .52), clamp(heat * .9, 0., 1.)); tone = mix(tone, vec3(.86, .93, 1.), clamp(heat - 1., 0., .8));
        float a2 = clamp(body * 1.05, 0., .96); col += clear * tone * heat * body * 3.6; clear *= 1. - a2; } }
  }
  vec3 out_ = normalize(v); float edge = smoothstep(far, far * .62, length(cross((uEye - uMid) / rs, first)));
  vec3 sky = textureCube(uSky, vec3(out_.x, out_.y, out_.z)).rgb + stars(out_);
  if (!fell) { col += clear * sky; col += vec3(1., .86, .66) * smoothstep(.16, .0, abs(least - 1.56)) * clear * .7; } else clear = 0.;
#ifdef TABLE
  /* On the table the dark lies over the map, and nothing behind it is bent. */
  col = fell ? vec3(0.) : col; gl_FragColor = vec4(col, clamp(max(1. - clear, max(col.r, col.b)), 0., 1.) * smoothstep(12.5, 9., length(cross((uEye - uMid) / rs, first))));
#else
  gl_FragColor = vec4(col, max(edge, 1. - clear) * step(.001, edge + (1. - clear)));
  /* Whatever is behind the disc or the dark is behind it. */
  gl_FragDepth = 1. - clear > .3 ? gl_FragCoord.z : 1.;
#endif
}`;
export const HOLE_VERT = "varying vec3 vAt; void main(){ vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }";

/** The most bolts that light one cloud at a time. */
export const LIT = 6;
export const CLOUD_VERT = /* glsl */ `attribute vec4 aAt; attribute float aSeed; varying vec2 vP; varying vec3 vW; varying float vSeed, vZ, vR;
void main(){ vP = position.xy; vSeed = aSeed; vR = aAt.w; vec4 mv = viewMatrix * vec4(aAt.xyz, 1.); float a = aSeed * 6.283; mv.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * aAt.w; vZ = -mv.z; vW = (inverse(viewMatrix) * mv).xyz; gl_Position = projectionMatrix * mv; }`;
export const CLOUD_FRAG = /* glsl */ `varying vec2 vP; varying vec3 vW; varying float vSeed, vZ, vR; uniform vec3 uTint, uBolt, uSun; uniform vec4 uLit[${LIT}]; uniform float uT, uReach; uniform sampler2D uDepth; uniform float uNear, uFar; uniform vec2 uSize;
${NOISE}
#ifdef TABLE
/* Nothing on the table stands in a cloud, so it need not know how far off things are. */
float behind(){ return 1e9; }
#else
float behind(){ float d = texture2D(uDepth, gl_FragCoord.xy / uSize).x * 2. - 1.; return 2. * uNear * uFar / (uFar + uNear - d * (uFar - uNear)); }
#endif
void main(){ float r = length(vP); if (r > 1.) discard;
  vec3 q = vW / uReach * 1.5 + vSeed * .3 + uT * .004; float n = fbm(q), m = fbm(q * 3.1 + n * 1.6 + 5.), bulge = sqrt(1. - r * r);
  float body = smoothstep(.34, .95, bulge * .75 + (n - .5) * 1.5 + (m - .5) * .7) * smoothstep(1., .55, r), a = body * .5 * clamp((behind() - vZ) / (vR * .4), 0., 1.) * smoothstep(vR * .3, vR * 1.2, vZ);
  vec3 col = uTint * (.03 + .34 * m * m * m + .16 * max(0., dot(normalize(vec3(vP, bulge)), normalize((viewMatrix * vec4(uSun, 0.)).xyz))));
  for (int i = 0; i < ${LIT}; i++) { vec3 d = vW - uLit[i].xyz; float k = uLit[i].w; if (k > 0.) col += mix(uTint, uBolt, .75) * k * exp(-dot(d, d) / (uReach * uReach * .11)) * (.1 + m * m * 2.6); }
  gl_FragColor = vec4(col * a, a); }`;
