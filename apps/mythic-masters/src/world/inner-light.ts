// The one light of the world under the world (inner.ts), worked out per pixel for everything in it: the sun through the
// fallen roof (the patch it makes, and the air it lights on the way to your eye, both exact for any hour), the sky's soft
// light from the same hole, the lamps, and the haze that makes the far wall far. No shadow maps and no fake cone.
import * as THREE from "three";
import { HALL, HOLE } from "./inner.ts";
import { NOISE } from "./titan-models/skin.ts";

export const LIGHTS = 8;
/** Shared by every material here: set once a frame. Each lamp is a place and how strong it is. */
export const uniforms = () => ({
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uAir: { value: new THREE.Color() },
  uLamps: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) },
});
export type Uniforms = ReturnType<typeof uniforms>;

const LIGHT = `
uniform float uTime; uniform vec3 uSun, uSunCol, uSky, uAir; uniform vec4 uLamps[ ${LIGHTS} ];
const vec3 HOLE = vec3( ${HOLE.x.toFixed(1)}, ${HALL.roof.toFixed(1)}, ${HOLE.z.toFixed(1)} ); const float HOLE_R = ${HOLE.r.toFixed(1)};
vec2 toHole( vec3 p ) { return p.xz + uSun.xz * ( ( HOLE.y - p.y ) / uSun.y ) - HOLE.xz; }
// how much of the sun reaches p: the hole's ragged edge, and the leaves that hang over it
float sunAt( vec3 p ) {
  vec2 q = toHole( p ); float a = atan( q.y, q.x ), edge = HOLE_R * ( 0.86 + 0.09 * sin( a * 3.0 + 1.0 ) + 0.06 * sin( a * 7.0 ) );
  float in_ = 1.0 - smoothstep( edge - 3.0, edge, length( q ) ); if ( in_ <= 0.0 ) return 0.0;
  float leaves = tNoise( vec3( q * 0.32, uTime * 0.05 ) ) * 0.6 + tNoise( vec3( q * 1.1 + 7.0, uTime * 0.12 ) ) * 0.4;
  return in_ * ( 0.35 + 0.65 * smoothstep( 0.3, 0.52, leaves ) );
}
// 1 in the way in, where no daylight comes; 0 in the hall
float within( vec3 p ) { return smoothstep( -72.0, -60.0, p.z ); }
vec3 lightAt( vec3 p, vec3 n, float soft ) {
  float day = 1.0 - within( p );
  vec3 to = HOLE - p; float d2 = dot( to, to ); vec3 s = to / sqrt( d2 );
  float sky = min( 3.14 * HOLE_R * HOLE_R * max( s.y, 0.0 ) / d2, 0.62 ) * mix( max( dot( n, s ) * 0.8 + 0.2, 0.0 ), 0.75, soft );
  vec3 c = uSky * ( sky * 2.3 + 0.035 + 0.05 * max( n.y * 0.5 + 0.5, 0.0 ) ) * day;
  c += uSunCol * sunAt( p ) * mix( max( dot( n, uSun ), 0.0 ), 0.6, soft ) * day;
  // the lit ground lights what is round it
  vec3 patch_ = vec3( HOLE.x - uSun.x / uSun.y * HOLE.y, 4.0, HOLE.z - uSun.z / uSun.y * HOLE.y ) - p; float pd = dot( patch_, patch_ );
  c += uSunCol * vec3( 0.55, 0.62, 0.36 ) * 420.0 / ( pd + 900.0 ) * ( 0.35 + 0.65 * max( dot( n, patch_ / sqrt( pd ) ), 0.0 ) ) * 0.42 * day;
  for ( int i = 0; i < ${LIGHTS}; i++ ) { vec4 l = uLamps[ i ]; if ( l.w <= 0.0 ) continue; vec3 v = l.xyz - p; float d = dot( v, v );
    c += vec3( 1.0, 0.6, 0.27 ) * l.w / ( d + 1.2 ) * mix( max( dot( n, v / sqrt( d + 0.001 ) ) * 0.85 + 0.15, 0.0 ), 0.6, soft ); }
  return c;
}
// what the air between eye and p does: haze that thickens, and the sun in it wherever the way crosses the shaft
vec3 airBetween( vec3 eye, vec3 p, vec3 c ) {
  vec3 v = p - eye; float far = length( v ); vec3 d = v / max( far, 0.001 );
  float a_ = step( eye.z, -66.0 ), b_ = step( p.z, -66.0 ), hall = a_ * b_ + abs( a_ - b_ ) * clamp( abs( -66.0 - mix( p.z, eye.z, a_ ) ) / max( abs( eye.z - p.z ), 0.01 ), 0.0, 1.0 );
  float thick = 1.0 - exp( - far * hall * 0.0044 - far * 0.004 * smoothstep( 40.0, 85.0, p.y ) );
  vec3 up_ = normalize( HOLE - vec3( 0.0, 34.0, 0.0 ) - eye ); float toward_ = max( dot( d, up_ ), 0.0 );
  c = mix( c, uAir * ( 0.32 + 0.9 * toward_ * toward_ * toward_ ) , thick );
  vec2 o = toHole( eye ), e = toHole( p ) - o; float A = dot( e, e ), B = dot( o, e ), C = dot( o, o ) - HOLE_R * HOLE_R * 0.8, D = B * B - A * C;
  if ( D > 0.0 && A > 0.0 && hall > 0.0 ) {
    float q = sqrt( D ), t0 = clamp( ( - B - q ) / A, 0.0, 1.0 ), t1 = clamp( ( - B + q ) / A, 0.0, 1.0 ), chord = ( t1 - t0 ) * far;
    if ( chord > 0.0 ) {
      float rays = 0.0; for ( int i = 0; i < 4; i++ ) { vec2 h = o + e * mix( t0, t1, ( float( i ) + 0.5 ) / 4.0 ); rays += smoothstep( 0.22, 0.72, tNoise( vec3( h * 0.16, uTime * 0.03 ) ) * 0.65 + tNoise( vec3( h * 0.5, uTime * 0.05 + 4.0 ) ) * 0.35 ); }
      c += uSunCol * vec3( 0.95, 1.0, 0.8 ) * ( 1.0 - exp( - chord * 0.0052 ) ) * ( 0.03 + 0.24 * rays ) * 0.36;
    }
  }
  return c;
}`;

/** A material lit by all that. `skin` is GLSL that may change `vec3 col`, `vec3 n` (world), `float soft`, `vec3 glow` and `float alpha`, given
 *  `vec3 p` (world, metres), `vec3 eye`, `float px` (metres a pixel) and `vUv`; `move` may move `vec3 at` (world) in the vertex shader. */
export function lit(u: Uniforms, o: { skin?: string; move?: string; color?: number; side?: THREE.Side; transparent?: boolean; add?: boolean; vertexColors?: boolean; more?: Record<string, THREE.IUniform>; head?: string }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, uTint: { value: new THREE.Color(o.color ?? 0xffffff) }, ...o.more }, side: o.side ?? THREE.FrontSide, transparent: o.transparent ?? false, depthWrite: !o.transparent, vertexColors: o.vertexColors ?? false,
    blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTime; varying vec3 vP, vN, vC; varying vec2 vUv_; varying float vRand;
void main() {
  vec3 transformed = position, objectNormal = normal; vUv_ = uv; vC = vec3( 1.0 ); vRand = 0.0;
  #ifdef USE_COLOR
    vC = color.rgb;
  #endif
  #ifdef USE_INSTANCING_COLOR
    vC *= instanceColor;
  #endif
  mat4 m = modelMatrix;
  #ifdef USE_INSTANCING
    m = modelMatrix * instanceMatrix; vRand = fract( sin( dot( instanceMatrix[ 3 ].xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
  #endif
  vec3 at = ( m * vec4( transformed, 1.0 ) ).xyz; vN = normalize( mat3( m ) * objectNormal );
  ${o.move ?? ""}
  vP = at; vec4 mvPosition = viewMatrix * vec4( at, 1.0 ); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vP, vN, vC; varying vec2 vUv_; varying float vRand; uniform vec3 uTint;
${NOISE}
${LIGHT}
// bumps a world normal by a height h (metres) that changes from pixel to pixel
vec3 bump( vec3 n, float h ) { vec3 dx = dFdx( vP ), dy = dFdy( vP ), r1 = cross( dy, n ), r2 = cross( n, dx ); float det = dot( dx, r1 ); return normalize( abs( det ) * n - sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 ) ); }
${o.head ?? ""}
void main() {
  #include <logdepthbuf_fragment>
  vec3 p = vP, eye = cameraPosition, n = normalize( vN ), col = vC * uTint, glow = vec3( 0.0 ); vec2 vUv = vUv_; float soft = 0.0, alpha = 1.0, px = length( fwidth( p ) ) * 0.7;
  ${o.side === THREE.DoubleSide ? "if ( ! gl_FrontFacing ) n = - n;" : ""}
  ${o.skin ?? ""}
  vec3 c = ${o.add ? "glow" : "airBetween( eye, p, col * lightAt( p, n, soft ) + glow )"};
  gl_FragColor = vec4( c, alpha );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
