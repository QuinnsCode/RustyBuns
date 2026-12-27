// What a titan stirs up and carries: its wake and foam, the spray, snow and breath it throws, and the gulls that follow
// it. The small things are true size: they are how you read the big one. Each is one draw call, lit by the scene's own
// sun and sky so it goes dark at night.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { NOISE, type V3 } from "./skin.ts";

/** A place fixed in the world, as the titan (going `speed` along +x, turning `turn` rad/s toward +z) sees it `dt` later. */
export function carry(p: { x: number; z: number }, speed: number, turn: number, dt: number) {
  const a = turn * dt, c = Math.cos(a), s = Math.sin(a), x = p.x - speed * dt, z = p.z;
  p.x = x * c + z * s; p.z = z * c - x * s;
}

const HITS = 10;
/** Where a body goes through the water: its middle (x, z), how wide, how hard it pushes. */
export interface Hit { x: number; z: number; r: number; push: number }
/** The foam on the sea round a titan: a broken ring where each coil or fin goes in, and the two arms of its wake behind. */
export function wake(length: number, width: number) {
  const uniforms = { uTime: { value: 0 }, uGone: { value: 0 }, uBow: { value: new THREE.Vector4() }, uHit: { value: Array.from({ length: HITS }, () => new THREE.Vector4()) }, uSize: { value: new THREE.Vector2(length / 2, width / 2) }, /** The sea heaped up (or sucked down) by what is under it: where, how wide, how high. */ uSwell: { value: new THREE.Vector4(0, 0, 1, 0) } };
  const material = new THREE.MeshLambertMaterial({ color: 0xeef6f8, transparent: true, depthWrite: false });
  material.customProgramCacheKey = () => "titan-wake";
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vAt; varying float vHeap; uniform vec4 uSwell;")
      .replace("#include <beginnormal_vertex>", `vec2 from_ = ( position.xz - uSwell.xy ) / uSwell.z; float heap = uSwell.w * exp( - dot( from_, from_ ) );
vec3 objectNormal = normalize( vec3( 2.0 * heap * from_.x / uSwell.z, 1.0, 2.0 * heap * from_.y / uSwell.z ) );`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvAt = position.xz; vHeap = heap; transformed.y += heap;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec2 vAt; varying float vHeap; uniform float uTime, uGone; uniform vec4 uBow, uHit[ ${HITS} ]; uniform vec2 uSize;\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
{ float w = 0.0; vec2 here = vec2( vAt.x + uGone, vAt.y ); float px = length( fwidth( vAt ) );
  float n = tFbm( vec3( here, uTime * 0.12 ), 0.09, px ), fine = tFbm( vec3( here * 1.0, uTime * 0.3 + 9.0 ), 0.6, px );
  for ( int i = 0; i < ${HITS}; i++ ) { vec4 h = uHit[ i ]; if ( h.w <= 0.0 ) continue;
    vec2 d = vAt - h.xy; float back = - d.x, off = abs( d.y ), r = length( d * vec2( 0.8, 1.0 ) ) + ( n - 0.5 ) * h.z * 1.6;
    float ring = ( 1.0 - smoothstep( h.z * 0.7, h.z * 1.9, r ) ) * 0.95;
    float to = ( off - h.z * 0.8 - back * 0.24 ) / ( h.z * 0.3 + max( back, 0.0 ) * 0.05 ), arm = back > 0.0 ? exp( - to * to ) * exp( - back / ( h.z * 13.0 ) ) : 0.0;
    float churn = back > 0.0 ? ( 1.0 - smoothstep( h.z * 0.5, h.z * 1.1, off ) ) * exp( - back / ( h.z * 8.0 ) ) * 0.75 : 0.0;
    w = max( w, max( ring, max( arm * 0.8, churn ) ) * h.w ); }
  // broken water is a net: thick where it is beaten, torn into holes as it lies
  float cell = tFbm( vec3( here * 1.0 + 40.0, uTime * 0.2 ), 0.42, px ), net = 1.0 - smoothstep( 0.02, 0.2, abs( cell - 0.5 ) ), froth = tNoise( vec3( here * 2.6, uTime * 0.8 ) );
  float lace = smoothstep( 1.0 - w, 1.32 - w, 0.62 * n + 0.55 * fine ) * mix( 0.42 + 0.58 * net, 1.0, smoothstep( 0.75, 0.95, w ) * ( 0.55 + 0.45 * froth ) );
  vec2 e = 1.0 - smoothstep( uSize * 0.7, uSize, abs( vAt ) );
  // the bow wave's two arms, whole from the shoulders back: broken water along their crests, never a gap
  float aft = uBow.x - vAt.x, wing = abs( vAt.y - uBow.y * exp( - max( aft, 0.0 ) / 30.0 ) ) - uBow.z - aft * 0.34 + ( n - 0.5 ) * 9.0, thick = 0.9 + max( aft, 0.0 ) * 0.045;
  float vee = uBow.w * smoothstep( -1.0, 5.0, aft ) * exp( - max( aft, 0.0 ) / 42.0 ) * exp( - wing * wing / ( thick * thick * ( wing > 0.0 ? 0.35 : 2.4 ) ) );
  lace = max( lace, vee * ( 0.5 + 0.7 * smoothstep( 0.3, 0.65, n ) + 0.25 * fine ) );
  // it brings its own deep: dark water spreads under it wherever it goes, so it never swims in what you could wade
  float pit = length( vAt / ( uSize * vec2( 0.66, 0.6 ) ) ) + ( n - 0.5 ) * 0.5, abyss = max( 0.8 * ( 1.0 - smoothstep( 0.45, 1.0, pit ) ), smoothstep( 0.15, 0.9, abs( vHeap ) ) * 0.97 ), white = min( lace, 1.0 ) * 0.92 * e.x * e.y;
  diffuseColor.a = white + abyss * ( 1.0 - white ); diffuseColor.rgb = mix( vec3( 0.012, 0.07, 0.1 ) * ( 0.8 + 0.9 * n ), mix( vec3( 0.36, 0.6, 0.72 ), vec3( 0.84, 0.95, 1.06 ), clamp( 0.25 + 0.5 * net + 0.45 * fine + 0.25 * froth, 0.0, 1.0 ) ), white / max( diffuseColor.a, 0.001 ) ); if ( diffuseColor.a < 0.01 ) discard; }`);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(length, width, 56, 36).rotateX(-Math.PI / 2), material);
  mesh.position.y = 0.4; mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = "wake";
  return {
    mesh,
    /** Heaps the sea `high` m over (x, z), about `wide` m across; below nought it is a hole. */
    swell(x: number, z: number, wide: number, high: number) { uniforms.uSwell.value.set(x, z, wide, high); },
    /** `bow`: where its shoulders part the water, and how hard: the V of its wake runs back from there. */
    update(dt: number, speed: number, hits: readonly Hit[], bow?: Hit) {
      if (bow) uniforms.uBow.value.set(bow.x, bow.z, bow.r, bow.push); else uniforms.uBow.value.w = 0;
      uniforms.uTime.value += dt; uniforms.uGone.value += speed * dt;
      uniforms.uHit.value.forEach((v, i) => { const h = hits[i]; if (h) v.set(h.x, h.z, h.r, h.push); else v.w = 0; });
    },
  };
}

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; from: number; to: number; fall: number; drag: number; alpha: number; wet: number }
/** Soft round clouds that grow, drift and fade: snow, dust, breath; or, `wet`, thrown water, torn into drops and strings. `throwUp` starts one. */
export function clouds(max: number, seed: number, color = 0xf2f7fa) {
  const g = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), look = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), fly = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), rnd = mulberry32(seed);
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("aAt", at); g.setAttribute("aLook", look); g.setAttribute("aFly", fly); g.instanceCount = 0; fly.setUsage(THREE.DynamicDrawUsage);
  at.setUsage(THREE.DynamicDrawUsage); look.setUsage(THREE.DynamicDrawUsage);
  const material = new THREE.MeshLambertMaterial({ color, emissive: 0x8fa0ac, emissiveIntensity: 0.15, transparent: true, depthWrite: false });
  material.customProgramCacheKey = () => "titan-clouds";
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aAt; attribute vec3 aLook, aFly; varying vec2 vUvc; varying vec3 vLook; varying float vOver, vWide;")
      .replace("#include <project_vertex>", "vUvc = position.xy; vLook = aLook; vWide = aAt.w; vOver = aAt.y / aAt.w + position.y; vec4 mvPosition = modelViewMatrix * vec4( aAt.xyz, 1.0 ); \n// thrown water is drawn out along its own flight, so a splash is all streaks and arcs\nvec2 way = ( modelViewMatrix * vec4( aFly, 0.0 ) ).xy; float rush = length( way ), wet_ = step( 0.5, aLook.z ); way = rush > 0.5 ? way / rush : vec2( 0.0, 1.0 );\nmvPosition.xy += mix( position.xy * aAt.w, ( way * position.y * ( 1.0 + min( rush * 0.055, 0.95 ) ) + vec2( way.y, - way.x ) * position.x * 0.86 ) * aAt.w, wet_ ); gl_Position = projectionMatrix * mvPosition;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec2 vUvc; varying vec3 vLook; varying float vOver, vWide;\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
float puff = tFbm( vec3( vUvc * 1.3, vLook.y ), 1.5, 0.0 ), edge = 1.0 - smoothstep( 0.15, 1.0, length( vUvc ) + ( puff - 0.5 ) * 1.1 );
diffuseColor.rgb *= 0.72 + 0.5 * puff + 0.1 * vUvc.y; diffuseColor.a = edge * vLook.x * ( 0.55 + 0.8 * puff ) * smoothstep( -0.05, 0.55, vOver ); if ( vLook.z > 0.5 ) { // water: strings and drops with sky between them, thinning toward the rim
  // a burst is hundreds of soft, thin veils: where they lie over each other it is white water, and at its edge you see through them to single drops
  float age = vLook.z - 1.0, far_ = length( vUvc ), ragged = tFbm( vec3( vUvc * vec2( 2.4, 1.5 ), vLook.y ), 1.2, 0.0 );
  float body_ = 1.0 - smoothstep( 0.05, 0.95, far_ + 1.5 * ( ragged - 0.5 ) ), rim = 1.0 - smoothstep( 0.6, 1.0, far_ );
  float torn = smoothstep( mix( 0.3, 0.52, age ), mix( 0.62, 0.74, age ), tFbm( vec3( vUvc.x * 6.0, vUvc.y * 2.6, vLook.y + 9.0 ), 1.0, 0.0 ) );
  vec2 grid_ = vUvc * vec2( 9.0, 7.0 ) + vLook.y, cell_ = floor( grid_ ), in_ = fract( grid_ ) - 0.5; float luck = tHash( vec3( cell_, floor( vLook.y ) ) ), luck2 = tHash( vec3( cell_ + 7.0, floor( vLook.y ) ) );
  float bead = ( 1.0 - smoothstep( 0.03, 0.09 + 0.12 * luck2 * luck2, length( ( in_ - 0.6 * ( vec2( luck, luck2 ) - 0.5 ) ) * vec2( 1.0, 0.7 ) ) ) ) * step( 0.5, luck ) * rim * smoothstep( 0.02, 0.35, age );
  float mass = body_ * mix( 0.3, 0.78, torn ) * ( 1.0 - 0.7 * smoothstep( 0.3, 0.85, age ) );
  // the sun is on the top of every lump of it, and the sea's own blue is in its shade
  float lit_ = clamp( 0.42 + 0.5 * ( tFbm( vec3( vUvc * 1.6 + vec2( 0.0, 0.35 ), vLook.y ), 1.2, 0.0 ) - ragged ) * 4.0 + 0.3 * smoothstep( 0.0, 5.0, vOver ) + 0.25 * torn, 0.0, 1.0 );
  diffuseColor.rgb = mix( vec3( 0.34, 0.5, 0.58 ), vec3( 1.0 ), max( lit_, bead ) );
  diffuseColor.a = max( mass, 0.75 * bead ) * min( vLook.x * 1.2, 1.0 ) * smoothstep( -0.1, 0.35, vOver ); }
if ( diffuseColor.a < 0.008 ) discard;
#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
// a lumpy ball of a depth, not a flat card's: what it meets goes into it raggedly instead of being sliced
gl_FragDepth = log2( max( vFragDepth - vWide * ( 0.5 * ( 1.0 - dot( vUvc, vUvc ) ) + 3.2 * ( tFbm( vec3( vUvc * 2.0, vLook.y + 5.0 ), 1.6, 0.0 ) - 0.5 ) ), 1e-6 ) ) * logDepthBufFC * 0.5;
#endif`)
      // Thrown water is brighter than the haze behind it whatever the hour: fogged like a hill, it read as smoke.
      .replace("#include <fog_fragment>", `#ifdef USE_FOG
if ( vLook.z > 0.5 ) { float day = dot( fogColor, vec3( 0.3, 0.5, 0.2 ) ); vec3 grey = mix( fogColor, vec3( day ), 0.75 ), own = mix( gl_FragColor.rgb, vec3( dot( gl_FragColor.rgb, vec3( 0.3, 0.5, 0.2 ) ) ), 0.6 ); gl_FragColor.rgb = max( own, grey * ( 0.45 + 0.85 * diffuseColor.r ) ); }
else {
#include <fog_fragment>
}
#endif`);
  };
  const mesh = new THREE.Mesh(g, material), bits: Bit[] = [];
  mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.name = "clouds";
  return {
    mesh, get count() { return bits.length; },
    throwUp(p: V3, v: V3, o: { life: number; from: number; to: number; fall?: number; drag?: number; alpha?: number; wet?: boolean }) {
      if (bits.length >= max) bits.shift();
      bits.push({ x: p[0], y: p[1], z: p[2], vx: v[0], vy: v[1], vz: v[2], age: 0, life: o.life, from: o.from, to: o.to, fall: o.fall ?? 0, drag: o.drag ?? 0, alpha: o.alpha ?? 0.8, wet: o.wet ? 1 : 0 });
    },
    rnd,
    /** Bits hang in the world while the titan goes on: they drift back by its own speed and turn. */
    update(dt: number, speed: number, turn: number) {
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]!;
        b.age += dt;
        if (b.age >= b.life || b.y < -3) { bits.splice(i, 1); continue; }
        const k = Math.exp(-b.drag * dt);
        b.vx *= k; b.vz *= k; b.vy = b.vy * k - b.fall * dt;
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
        carry(b, speed, turn, dt);
      }
      bits.forEach((b, i) => {
        const t = b.age / b.life;
        at.setXYZW(i, b.x, b.y, b.z, b.from + (b.to - b.from) * Math.sqrt(t));
        look.setXYZ(i, b.alpha * Math.min(1, t * 8) * (1 - t) ** (b.wet ? 0.6 : 1.3), (b.life * 731) % 50, b.wet ? 1 + t : 0);
        fly.setXYZ(i, b.vx, b.vy, b.vz);
      });
      g.instanceCount = bits.length; at.needsUpdate = look.needsUpdate = fly.needsUpdate = true;
      mesh.visible = bits.length > 0;
    },
  };
}

/** Gulls (or crows) wheeling round `centre` out to `reach` m, each with a wingspan of 1.8 to 2.4 m, flapping then gliding. */
export function gulls(n: number, centre: V3, reach: V3, seed: number, color = 0xf4f4f0) {
  const g = new THREE.InstancedBufferGeometry(), rnd = mulberry32(seed);
  // a body of two triangles and two wings of an arm and a hand each; x is forward, z out along the wing
  const P = [0.32, 0, 0, -0.3, 0.02, 0.07, -0.3, 0.02, -0.07, -0.45, 0, 0,  0.1, 0.03, 0.05, -0.12, 0.03, 0.05, 0.13, 0.03, 0.55, -0.1, 0.03, 0.5, -0.12, 0.03, 1.1,  0.1, 0.03, -0.05, -0.12, 0.03, -0.05, 0.13, 0.03, -0.55, -0.1, 0.03, -0.5, -0.12, 0.03, -1.1];
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 4, 6, 5, 6, 7, 5, 6, 8, 7, 9, 10, 11, 11, 10, 12, 11, 12, 13]);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a.set([0.35 + rnd() * 0.65, rnd() * 6.28, (rnd() - 0.5) * 2, 0.9 + rnd() * 0.3], i * 4); b.set([(rnd() < 0.3 ? -1 : 1) * (6 + rnd() * 5), rnd() * 9, rnd(), rnd() * 6.28], i * 4); }
  g.setAttribute("aWay", new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute("aGait", new THREE.InstancedBufferAttribute(b, 4));
  const uniforms = { uTime: { value: 0 }, uMid: { value: new THREE.Vector3(...centre) }, uReach: { value: new THREE.Vector3(...reach) } };
  const material = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.35, side: THREE.DoubleSide });
  material.customProgramCacheKey = () => "titan-gulls";
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aWay, aGait; uniform float uTime; uniform vec3 uMid, uReach;")
      .replace("#include <begin_vertex>", `
float far = max( uReach.x, uReach.z ) * aWay.x, w = aGait.x / far, g = aWay.y + uTime * w;
float flying = smoothstep( -0.2, 0.5, sin( uTime * 0.45 + aGait.w ) ), out_ = abs( position.z );
vec3 q = position * aWay.w; q.y += ( out_ * out_ * 0.75 * sin( uTime * 13.0 + aGait.y - out_ * 0.9 ) * flying + out_ * 0.12 ) * aWay.w;
float lean = 0.5 * sign( w ); q.yz = mat2( cos( lean ), - sin( lean ), sin( lean ), cos( lean ) ) * q.yz;
vec2 dir = vec2( - sin( g ) * uReach.x, cos( g ) * uReach.z ) * sign( w ); dir = normalize( dir );
vec3 transformed = uMid + vec3( cos( g ) * uReach.x * aWay.x, aWay.z * uReach.y + sin( uTime * 0.31 + aGait.w ) * uReach.y * 0.35, sin( g ) * uReach.z * aWay.x ) + vec3( q.x * dir.x - q.z * dir.y, q.y, q.x * dir.y + q.z * dir.x );`);
  };
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false; mesh.name = "gulls";
  return { mesh, centre: uniforms.uMid.value, update(dt: number) { uniforms.uTime.value += dt; } };
}
