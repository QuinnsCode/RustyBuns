// What the road's crows wear (road-view.ts): black birds on a black wood, so after dark the moon catches the edge of their
// feathers and their eyes shine (#8600). All of it is multiplied by the night, so by day it adds nothing at all.
import * as THREE from "three";

/** The road's plain coat `like`, with moonlight on what is black and a shine on what is pale. Set `night` (0 to 1) each frame. */
export function nightFeathers(like: THREE.MeshStandardMaterial): { mat: THREE.MeshStandardMaterial; night: { value: number } } {
  const mat = like.clone(), night = { value: 0 };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uNight = night;
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uNight;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  {
    float tone = dot(vColor.rgb, vec3(0.3, 0.6, 0.1)), black = 1.0 - smoothstep(0.05, 0.09, tone), pale = smoothstep(0.38, 0.5, tone);
    float edge = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 3.4), above = 0.35 + 0.65 * smoothstep(-0.4, 0.8, (vec4(normal, 0.0) * viewMatrix).y);
    totalEmissiveRadiance += uNight * (black * (vec3(0.002, 0.0027, 0.005) + vec3(0.1, 0.15, 0.26) * edge * above) + pale * vColor.rgb * vec3(2.6, 2.3, 1.5));
  }`);
  };
  mat.customProgramCacheKey = () => "night-feathers";
  return { mat, night };
}
