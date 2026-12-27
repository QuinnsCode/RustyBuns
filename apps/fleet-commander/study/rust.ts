// The Liberation's paint: plate cut from other ships and welded on, so no two pieces agree. Oxide primer, old coats, bare
// rolled steel; rust along every edge, running down from the seams; scorched blue at the welds, soot by the drives. And in
// the middle of all that, what the crew is proud of: oxblood panels rubbed with wax, a bone stripe on the biggest, and
// engine pipes kept polished until the heat turned them blue. She is a wreck to look at and somebody has tuned her.
import * as THREE from "three";
import type { Coat } from "./kit.ts";
import { NOISE, coat } from "./paint.ts";

type Look = { color: number; rough: number; metal: number; /** How much of it is somebody else's plate. */ odd: number; rust: number; /** Waxed, 0 to 1. */ wax?: number; /** Buckled between its frames, metres. */ dent: number };
const LOOKS: { readonly [C in Coat]?: Look } = {
  // Five dead ships' paint: the yards' own brown, a tanker's bone, red lead, a navy grey, a freighter's green.
  armour: { color: 0x4b3a31, rough: 0.7, metal: 0, odd: 0.05, rust: 0.95, dent: 1 },
  band: { color: 0x8f8064, rough: 0.64, metal: 0, odd: 0.05, rust: 0.92, dent: 1 },
  primer: { color: 0x541210, rough: 0.3, metal: 0, odd: 0, rust: 0.78, dent: 0.7, wax: 1 },
  haze: { color: 0x4a545f, rough: 0.6, metal: 0, odd: 0.05, rust: 0.92, dent: 1 },
  olive: { color: 0x494c3a, rough: 0.64, metal: 0, odd: 0.05, rust: 0.92, dent: 1 },
  frame: { color: 0x37302c, rough: 0.62, metal: 0.4, odd: 0.12, rust: 0.9, dent: 0.25 },
  dark: { color: 0x2b2725, rough: 0.7, metal: 0.4, odd: 0, rust: 0.7, dent: 0.3 },
  metal: { color: 0xa39b90, rough: 0.27, metal: 1, odd: 0, rust: 0.12, dent: 0, wax: 0.8 },
  weld: { color: 0x5b544d, rough: 0.42, metal: 0.8, odd: 0, rust: 0.6, dent: 0 },
  radiator: { color: 0x1d1a18, rough: 0.8, metal: 0.1, odd: 0, rust: 0.5, dent: 0 },
  burn: { color: 0x7d746b, rough: 0.32, metal: 1, odd: 0, rust: 0.1, dent: 0, wax: 0.6 },
};
const GLOW: { readonly [C in Coat]?: [number, number] } = { port: [0xffb45a, 4], lamp: [0xffb765, 11], drive: [0xff7a22, 9], bay: [0xffa04a, 2.4] };

/** One coat's material, as the Liberation has it. */
export function rusty(c: Coat): THREE.Material {
  const g = GLOW[c];
  if (g) return new THREE.MeshBasicMaterial({ color: new THREE.Color(g[0]).multiplyScalar(g[1]), side: THREE.DoubleSide });
  const l = LOOKS[c];
  if (!l) return coat(c);
  const m = new THREE.MeshStandardMaterial({ color: l.color, roughness: l.rough, metalness: l.metal, shadowSide: THREE.DoubleSide }), f = (n: number) => n.toFixed(3);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aRect; attribute vec3 aTone; varying vec4 vRect; varying vec3 vTone, vHull, vFace; varying vec2 vM;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRect = aRect; vTone = aTone; vHull = position; vFace = normal; vM = uv;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", /* glsl */ `#include <common>
      varying vec4 vRect; varying vec3 vTone, vHull, vFace; varying vec2 vM; ${NOISE}
      /* The skin's height, metres: plate that has sagged between the frames it is welded to, hammer marks, scale. */
      float relief(vec2 p){ if (vRect.z <= 0.) return f3(vHull * .7) * .12; vec2 s = vec2(4.6, 3.8) * (.8 + vTone.x * .5), q = fract(p / s) - .5; float sag = (1. - 4. * q.x * q.x) * (1. - 4. * q.y * q.y) * (.4 + n2(floor(p / s) + vTone.x * 40.));
        return ${f(l.dent)} * (-sag * .1 + f2(p * .13 + vTone.y * 30.) * .5) + f2(p * .8 + vTone.x * 9.) * .1; }`)
      .replace("#include <color_fragment>", /* glsl */ `#include <color_fragment>
        float px = max(length(dFdx(vM)), length(dFdy(vM)));
        float edge = vRect.z < 0. ? 60. : vRect.z > 0. ? min(min(vRect.x, vRect.z - vRect.x), min(vRect.y, vRect.w - vRect.y)) : 0.;
        vec3 way = abs(normalize(vFace));
        /* Rust runs down the sides, as it did in the yard's rain, and lies in long smears on the decks. */
        vec2 run = way.y > .7 ? vHull.zx * vec2(.45, 1.6) : vec2(way.x > way.z ? vHull.z : vHull.x, vHull.y);
        float big = f3(vHull * .017 + 4.), mid = f3(vHull * .075 + 9.), fine = f3(vHull * 1.5 + vTone.x * 50.), grit = n3(vHull * 5.3 + 3.);
        /* Whose plate this was. */
        float who = fract(vTone.y * 7.31 + vTone.x * 3.7); vec3 paint = diffuseColor.rgb;
        if (vTone.y < ${f(l.odd)}) paint = who < .2 ? vec3(.26, .215, .13) : who < .4 ? vec3(.066, .072, .042) : who < .62 ? vec3(.07, .09, .115) : who < .84 ? vec3(.15, .14, .13) : vec3(.125, .024, .012);
        paint *= .9 + vTone.x * .18; paint = mix(paint, vec3(dot(paint, vec3(.35))) * vec3(1.08, 1., .9), (.22 + mid * .3) * ${f(1 - (l.wax ?? 0) * 0.85)});
        ${c === "primer" ? "{ float w = vRect.w * .5, o = abs(vRect.y - w) / max(1., vRect.w) + (n2(vec2(vRect.x * .16, 3.)) - .5) * .006; float stripe = smoothstep(.022, .016, abs(o - .06)); paint = mix(paint, vec3(.42, .36, .25), stripe * step(26., vRect.w) * smoothstep(.2, .5, n2(vM * vec2(.5, 2.)) + .3)); }" : ""}
        /* A slap of primer over a repair, brushed on. */
        float slap = ${l.wax ? "0." : "1."} * step(.04, ${f(l.odd)}) * smoothstep(.66, .69, f3(vHull * vec3(.03, .045, .03) + 40.) + (n2(vec2(run.x * 1.9, run.y * .25)) - .5) * .09); paint = mix(paint, vec3(.13, .032, .018) * (.8 + fine * .4), slap * .55);
        /* Where it has gone: at the edges, in blooms on the flat, and in runs below them. */
        float bloom = f3(vHull * .19 + vTone.y * 20.) * .55 + f3(vHull * .7 + 7.) * .3 + fine * .18;
        float lip = smoothstep(3.2 + px, 0., edge - (bloom - .44) * 5.) * .4;
        float runs = 0.; for (int i = 0; i < 2; i++) { float w = i == 0 ? .7 : 1.9, l = i == 0 ? .024 : .06; float a = n2(vec2(run.x * w + float(i) * 31., run.y * l)); runs += smoothstep(.62, .86, a) * smoothstep(.4, .62, n2(vec2(run.x * w * .5 + 11., run.y * l * .6 + 5.)) * .5 + big * .5) * (i == 0 ? .8 : .55) * (way.y > .7 ? .3 : 1.); }
        float rust = clamp(${f(l.rust)} * (smoothstep(.5, .84, bloom + (big - .5) * .7) + lip + runs * .8), 0., 1.);
        vec3 red = mix(vec3(.12, .042, .016), vec3(.042, .018, .012), smoothstep(.35, .7, fine + (bloom - .5))); red = mix(red, vec3(.2, .082, .028), smoothstep(.62, .82, grit * .5 + mid * .6) * .5);
        /* Scraped back to metal on the proud corners. */
        float bare = smoothstep(.5 + px * .3, 0., edge - (n2(vM * .8 + vTone.y * 60.) - .55) * 1.6) * .34 * step(.35, vTone.x);
        diffuseColor.rgb = mix(paint * (.86 + fine * .28), red * (.8 + fine * .5), rust * (.6 + .3 * smoothstep(.3, .7, bloom)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .31, .29) * (.6 + fine * .7), bare * (1. - rust * .5));
        /* The seam: burnt straw and blue beside the weld. */
        float scorch = vRect.z > 0. ? smoothstep(2.4, .4, edge) * smoothstep(.45, .7, n2(vM * .22 + vTone.y * 13.) + .2) * step(.04, ${f(l.odd)}) : 0.;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.055, .06, .085), vec3(.15, .085, .035), smoothstep(.6, 1.6, edge)), scorch * .7);
        /* The gap round each plate, and the finer seams across it: a plate is itself many sheets. */
        if (vRect.z > 0.) { diffuseColor.rgb *= 1. - .6 * smoothstep(.5 + px * .4, .1, edge) * clamp(1.5 - px * .5, .3, 1.);
          vec2 s = vec2(8.4, 5.2) * (.75 + vTone.x * .6), g = vM / s + vTone.xy * 9.; g.x += step(.5, h1(vec2(floor(g.y), 3.))) * .5 + h1(vec2(floor(g.y), 8.)) * .3; vec2 i = floor(g), e = abs(fract(g) - .5); float w = .07 + px * .45;
          float ln = max(smoothstep(w, w * .3, (.5 - e.x) * s.x) * step(.35, h1(i + 2.)), smoothstep(w, w * .3, (.5 - e.y) * s.y) * step(.4, h1(vec2(floor(g.x * .5), i.y)))); float seen = clamp(1.5 - px * 2.6, 0., 1.); diffuseColor.rgb *= 1. - ln * .4 * seen; diffuseColor.rgb *= .96 + .08 * h1(i + 7.); }
        float soot = clamp(smoothstep(.4, .75, f3(vHull * vec3(.011, .03, .03) + 21.)) * .7 + vTone.z * 1.15 * (.6 + big * .7), 0., 1.) * ${f(1 - (l.wax ?? 0) * 0.65)};
        diffuseColor.rgb *= 1. - soot * .72; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .016, .015), soot * .35);
        ${c === "weld" ? "{ float bead = sin(vM.x * 5.5 + fine * 3.); diffuseColor.rgb *= .75 + .35 * bead; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .13, .22), smoothstep(.5, .8, mid) * .5); }" : ""}
        ${c === "burn" ? "{ float hot = clamp(vTone.z * 1.2 - .1 + (big - .5) * .8, 0., 1.); vec3 temper = mix(vec3(.36, .25, .13), mix(vec3(.2, .1, .13), vec3(.075, .11, .2), smoothstep(.5, .8, hot)), smoothstep(.25, .55, hot)); diffuseColor.rgb = mix(diffuseColor.rgb, temper * (.4 + fine * .6), smoothstep(.1, .5, hot) * .75); }" : ""}
        /* Old hits: a dark star round a bright nick. */
        { vec2 g = vM / 15. + vTone.x * 31., i = floor(g); if (vRect.z > 0. && h1(i) > .9) { vec2 o = (fract(g) - .5 - (vec2(h1(i + 3.), h1(i + 5.)) - .5) * .5) * 15.; float R = .35 + 1.7 * pow(h1(i + 9.), 3.), d = length(o) / R, a = atan(o.y, o.x); diffuseColor.rgb *= 1. - .7 * smoothstep(3.6 + n2(vec2(a * 5., i.x)) * 3., .7, d); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .17, .15), smoothstep(.75, .4, d) * .5); } }
        /* What wears the navy's ships wears hers: sun and cosmic rays on what faces up, and burns that fade outward (src/cinema/ships/surface.ts). */
        { float aged = clamp(.3 + vFace.y * .22 + (big - .5) * 1.2, 0., 1.) * ${f(1 - (l.wax ?? 0) * 0.8)}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .5, .2))) * vec3(1.05, 1.01, .95) + .01, aged * .3);
          vec3 lq = vHull / 74. + .31, li = floor(lq), lh = vec3(h1(li.xy + li.z * 7.), h1(li.yz + li.x * 5. + 3.), h1(li.zx + li.y * 9. + 8.)), c = fract(lq) - .5; float ll = length((c - (lh - .5) * .25) * vec3(.7, .85, .85)) / (.2 + .14 * lh.y) * (.75 + mid * .5), leak = lh.x < .62 ? 0. : exp(-ll * ll * 1.9) * smoothstep(.5, .36, max(max(abs(c.x), abs(c.y)), abs(c.z)));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.2, .13, .06), mix(vec3(.11, .07, .09), vec3(.05, .065, .11), smoothstep(.35, .75, leak)), smoothstep(.12, .5, leak)) * (.7 + fine * .6), smoothstep(.02, .45, leak) * .55); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.022, .02, .02), smoothstep(.3, 1., leak) * .85); }
        float eps = max(.05, px * .75), r0 = relief(vM);`)
      .replace("#include <roughnessmap_fragment>", `float roughnessFactor = clamp(roughness + (vTone.x - .5) * ${f(0.2 - (l.wax ?? 0) * 0.12)} + rust * ${l.wax ? ".5" : ".24"} + soot * .2 - bare * ${l.wax ? ".05" : ".25"} + (fine - .5) * .24, ${l.wax ? ".16" : ".3"}, .97);`)
      .replace("#include <metalnessmap_fragment>", `float metalnessFactor = clamp(mix(metalness, .85, bare) * (1. - rust * .85) * (1. - soot * .5), 0., 1.);`)
      .replace("#include <normal_fragment_maps>", /* glsl */ `
        { vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); vec2 dux = dFdx(vM), duy = dFdy(vM); float det = dux.x * duy.y - dux.y * duy.x;
          if (abs(det) > 1e-12) { vec3 T = normalize((dpx * duy.y - dpy * dux.y) / det), B = normalize((dpy * dux.x - dpx * duy.x) / det); float k = clamp(1.6 - px * .35, .15, 1.) * .55;
            normal = normalize(normal - T * (relief(vM + vec2(eps, 0.)) - r0) / eps * k - B * (relief(vM + vec2(0., eps)) - r0) / eps * k); } }`);
  };
  m.customProgramCacheKey = () => `rust-${c}`;
  return m;
}

/** The Liberation's mark, put on with a wide brush: a key. */
export function mark(): THREE.Material {
  const c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = 1024; c.height = 1024; let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.lineCap = "butt"; g.strokeStyle = "#fff";
  // Many dry bristles make each stroke.
  const stroke = (at: (t: number) => [number, number], wide: number) => { for (let b = 0; b < 46; b++) { const o = (b / 45 - 0.5) * wide, a = r() * 0.03, z = 1 - r() * 0.07; g.globalAlpha = 0.45 + r() * 0.55; g.lineWidth = wide / 34; g.beginPath(); for (let i = 0; i <= 60; i++) { const t = a + ((z - a) * i) / 60, [x, y] = at(t), [x2, y2] = at(t + 0.004), d = Math.hypot(x2 - x, y2 - y) || 1, px = x - ((y2 - y) / d) * o, py = y + ((x2 - x) / d) * o; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.stroke(); } };
  // A ring, a shank, two teeth.
  stroke((t) => { const k = 1.9 + t * 6.5; return [505 + Math.cos(k) * 165, 285 + Math.sin(k) * 160]; }, 88); stroke((t) => [512 + t * 10, 420 + t * 480], 88); stroke((t) => [530 + t * 200, 835 - t * 6], 82); stroke((t) => [530 + t * 150, 690 - t * 4], 74);
  g.globalAlpha = 0.8; for (let i = 0; i < 9; i++) { const x = 480 + r() * 210, y = 700 + r() * 130; g.lineWidth = 5 + r() * 9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 4, y + 50 + r() * 150); g.stroke(); }
  g.globalCompositeOperation = "destination-out"; for (let i = 0; i < 2600; i++) { g.globalAlpha = r(); g.fillRect(r() * 1024, r() * 1024, 2 + r() * 14, 2 + r() * 9); }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 16;
  return new THREE.MeshStandardMaterial({ map: t, transparent: true, color: 0x9a907a, roughness: 0.8, metalness: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false });
}
