// Water coming off something huge that has just been lifted out of a lake. It leaves in sheets, the sheets tear into ropes
// as they fall, the ropes break into drops, and where it lands the lake boils. Every thread is worked out from when it let
// go, so it speeds up on the way down as falling water does, and any second of a shot can be held.
import * as THREE from "three";
import { NOISE } from "../world/titan-models/skin.ts";

/** How far down the foot the water clings before it falls, metres, and how fast it runs there. */
const CLING = 6.5, RUNS = 5;
/** `wide` and `deep`: half the foot's breadth and length, metres. `at(x, y, z)` is its sole, `lake` the water's height, `flow` 1 pouring to 0 dry. */
export function pourOff(o: { wide: number; deep: number; low: boolean }) {
  const LAYERS = o.low ? 2 : 3, ROUND = 56, DOWN = 14, pos: number[] = [], idx: number[] = [];
  // x: round it, 0 to 1. y: down it, 0 to 1. z: which sheet, or -1 for the boil on the lake
  for (let l = 0; l <= LAYERS; l++) {
    const from = pos.length / 3, z = l < LAYERS ? l : -1;
    for (let i = 0; i <= DOWN; i++) for (let k = 0; k <= ROUND; k++) pos.push(k / ROUND, i / DOWN, z);
    for (let i = 0; i < DOWN; i++) for (let k = 0; k < ROUND; k++) { const p = from + i * (ROUND + 1) + k, q = p + ROUND + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const uniforms = { uAt: { value: new THREE.Vector3() }, uLake: { value: 0 }, uT: { value: 0 }, uFlow: { value: 0 }, uFoot: { value: new THREE.Vector2(o.wide, o.deep) } };
  const material = new THREE.ShaderMaterial({ name: "film-pour", uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `uniform vec3 uAt; uniform float uLake; uniform vec2 uFoot; varying vec3 vP; varying float vDown, vLayer;
      #include <common>
      #include <logdepthbuf_pars_vertex>
      void main() {
        float a = position.x * 6.2831853, top = uAt.y + ${CLING.toFixed(1)}, all = max( top - uLake, 0.1 ), l = position.z; vec2 way = vec2( cos( a ), sin( a ) );
        vLayer = l; vDown = position.y * all;
        float out_ = mix( 0.86, 1.0, smoothstep( 0.0, ${CLING.toFixed(1)}, vDown ) ) * ( 1.0 + 0.05 * l ) + 0.004 * max( vDown - ${CLING.toFixed(1)}, 0.0 );
        vec3 w = vec3( uAt.x + way.x * uFoot.x * out_, top - vDown, uAt.z + way.y * uFoot.y * out_ );
        if ( l < 0.0 ) { vDown = position.y; float r = mix( 0.7, 1.75, position.y ); w = vec3( uAt.x + way.x * uFoot.x * r, uLake + 0.06, uAt.z + way.y * uFoot.y * r ); }
        vP = vec3( way.x * uFoot.x, 0.0, way.y * uFoot.y );
        gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 );
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `uniform float uT, uFlow; varying vec3 vP; varying float vDown, vLayer;
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${NOISE}
      void main() {
        #include <logdepthbuf_fragment>
        vec3 col; float a;
        if ( vLayer < 0.0 ) { // the lake where it lands: a broken white ring, thrown about by the noise
          float n = tNoise( vec3( vP.xz * ( 0.5 + vDown ) * 0.9, uT * 2.6 ) ), f = tNoise( vec3( vP.xz * ( 0.5 + vDown ) * 3.2, uT * 5.0 ) );
          float band = smoothstep( 0.0, 0.28, vDown ) * ( 1.0 - smoothstep( 0.3, 1.0, vDown + ( n - 0.5 ) * 0.5 ) );
          a = smoothstep( 0.42, 0.7, 0.5 * n + 0.5 * f + 0.22 * band ) * band * min( uFlow * 1.6, 1.0 ) * 0.75; col = vec3( 0.95, 0.82, 0.74 );
        } else {
          float clung = min( vDown, ${CLING.toFixed(1)} ), fell = max( vDown - ${CLING.toFixed(1)}, 0.0 );
          float ago = clung / ${RUNS.toFixed(1)} + ( sqrt( ${(RUNS * RUNS).toFixed(1)} + 19.6 * fell ) - ${RUNS.toFixed(1)} ) / 9.8, left = uT - ago; // when this water let go
          vec3 p = vP + vLayer * 17.0;
          float sheet = tNoise( vec3( p.x * 0.42, left * 0.5, p.z * 0.42 ) ), rope = tNoise( vec3( p.x * 1.5, left * 0.8, p.z * 1.5 ) ), thread = tNoise( vec3( p.x * 5.5, left * 1.6, p.z * 5.5 ) ), bead = tNoise( vec3( p.x * 6.0, left * 15.0, p.z * 6.0 ) );
          float torn = smoothstep( 0.0, 7.0, fell ) * 0.75 + ( 1.0 - uFlow ) * 0.45;
          float mass = 0.46 * sheet + 0.36 * rope + 0.18 * thread - torn * 0.24 * bead, need = mix( 0.68, 0.43, uFlow ) + 0.035 * vLayer + 0.05 * torn;
          float body = smoothstep( need, need + 0.05, mass ), deep_ = smoothstep( need, need + 0.26, mass ), rim = body * ( 1.0 - smoothstep( need + 0.03, need + 0.13, mass ) );
          // the sun is behind it: thin water and every edge light up, thick water holds the dark of the lake
          float glint = pow( tNoise( vec3( p.x * 3.4, left * 5.5, p.z * 3.4 ) ), 3.0 );
          col = mix( vec3( 0.42, 0.35, 0.36 ), vec3( 0.1, 0.11, 0.16 ), deep_ ) + vec3( 1.0, 0.76, 0.56 ) * ( 0.34 * rim * ( 0.4 + 0.9 * thread ) + 1.5 * glint * thread );
          a = body * ( 0.34 + 0.3 * deep_ + 0.36 * rim + 0.4 * glint ) * smoothstep( 0.0, 3.0, vDown - 6.5 * tNoise( vec3( vP.x * 0.8, uT * 0.6, vP.z * 0.8 ) ) * ( 1.4 - 0.7 * uFlow ) ) * min( uFlow * 5.0, 1.0 );
          a *= mix( 0.75, 1.0, smoothstep( 0.0, ${CLING.toFixed(1)}, vDown ) );
        }
        if ( a < 0.01 ) discard;
        gl_FragColor = vec4( col, min( a, 0.95 ) );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.renderOrder = 2;
  return { mesh, /** The water at second `t`. */ set(at: readonly [number, number, number], lake: number, t: number, flow: number) { uniforms.uAt.value.set(...at); uniforms.uLake.value = lake; uniforms.uT.value = t; uniforms.uFlow.value = flow; mesh.visible = flow > 0.01; } };
}
