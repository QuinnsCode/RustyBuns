// The road's people on a plain field, drawn by the game's own road view, for scripts/people-shots.ts:
// `?crew=bus` or `?prop=person&id=hiker`, `&off=6` metres back, `&side=0.3` radians round, `&up=1.7` the eye, `&at=1.2` what it looks at.
import * as THREE from "three";
import { check, oneOf } from "@rustybuns/util/guard";
import { PROPS, VEHICLES } from "../src/road.ts";
import { roadView, type RoadThing } from "../src/world/road-view.ts";

const q = new URLSearchParams(location.search), num = (k: string, d: number) => Number(q.get(k) ?? d);
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(num("fov", 40), innerWidth / innerHeight, 0.1, 200);
gl.setPixelRatio(devicePixelRatio); gl.setSize(innerWidth, innerHeight); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFSoftShadowMap; gl.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(gl.domElement);
scene.background = new THREE.Color(0xa9bcc4); scene.add(new THREE.HemisphereLight(0xdfeaf2, 0x6a6048, 1.5));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.6); sun.position.set(6, 10, 9); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7d8a58, roughness: 1 })); floor.receiveShadow = true; scene.add(floor);
const crew = check(oneOf(VEHICLES), q.get("crew")), prop = check(oneOf(PROPS), q.get("prop")), one: RoadThing = { id: q.get("id") ?? "crew", x: 0, z: 0, yaw: 0, name: "", sub: "", ...(crew ? { crew } : prop ? { prop } : {}) };
const off = num("off", 6.4), side = num("side", 0.18), view = roadView(scene, () => 0, eye, document.getElementById("tags")!);
eye.position.set(num("x", 0) + Math.sin(side) * off, num("up", 1.65), Math.cos(side) * off); eye.lookAt(num("x", 0), num("at", 1.15), 0);
const you = { x: eye.position.x, z: eye.position.z }, t0 = performance.now(); let frames = 0;
function draw(now: number) { view.update([one], now / 1000, you); gl.render(scene, eye); if (++frames > 30 && now - t0 > num("wait", 2500)) document.title = "drawn"; requestAnimationFrame(draw); }
requestAnimationFrame(draw);
