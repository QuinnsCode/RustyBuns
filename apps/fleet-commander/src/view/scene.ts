// The view from the bridge: the battle drawn from the sim each frame. Nothing here changes the battle; it reads
// `World` and draws ships, wings, torpedoes and the fire between them (PDC streams, heavy bolts, drive plumes),
// plus your orders as lines. Two looks: "cinema" (lit hulls in black space) and "holo" (the tactical table).
import { rockBelt } from "./rocks.ts";
import * as THREE from "three";
import type { Role, Side } from "../names.ts";
import { HULL, LINE, alive, flagship, gunRange, pdRange, type Fx, type Ship, type World } from "../sim/world.ts";
import { SENSOR } from "../sim/sensors.ts";
import { craftGeometry, craftMaterial } from "./craft.ts";
import { ENGINE, dotTexture, planetTexture } from "./models.ts";
import { swapAt, wearHull } from "./hull-glb.ts";
import { Wrecks } from "./wreck.ts";
import { sheetModel } from "./ships.ts";
import { Fog } from "./fog.ts";
import { AnomalyView } from "./anomalies.ts";
import { GroundView } from "./ground.ts";
import { Blasts, CAPITAL } from "./blasts.ts";
import { Hits } from "./hits.ts";

export type Look = "cinema" | "holo";

/** How far a layer sits above (or below) the table, in world units. Under `FLAT_PX` of screen width the layers would
 *  crowd it: everything is drawn on the table, and a wing out of level wears a chevron badge instead. */
export const LIFT = 240;
const FLAT_PX = 600;

const FIRE: Record<Side, { gun: number; bolt: number; pdc: number }> = {
  navy: { gun: 0xbfe0ff, bolt: 0x7fbfff, pdc: 0xf0f7ff },
  rim: { gun: 0xff7a2a, bolt: 0xffa04a, pdc: 0xffe0b0 },
};

/** Icons far off: ours white-blue, theirs orange (the roster's colours). */
const ICON: Record<Side, number> = { navy: 0xcfeaff, rim: 0xff9a4d };
const ICONS = 512, DOTS = 4096;
/** A hull smaller than `TO_ICON` pixels across its radius turns into its icon; it comes back as a model past `TO_MODEL`.
 *  A craft the same, by its drawn length. The gap is the slack that stops one at the edge from flickering. */
/** On a call battle, how many times life size hulls and craft are drawn, and how far a wing's craft are drawn apart:
 *  the field is wide, and a unit has to look like a ship from the camera that sees all of it. Looks only. */
export const SHOWN = { flagship: 2.2, hull: 5.5, craft: 9, apart: 2.2 };
export const SWITCH = { toIcon: 6, toModel: 9, craftToDot: 5, craftToModel: 7 };
/** An icon's length on screen, in pixels: bigger hulls a little bigger. */
export const iconPx = (r: number) => 6 + 3 * Math.sqrt(r / 40);
/** Whether a hull `px` pixels across its radius is drawn as an icon, given whether it is one now. */
export const asIcon = (px: number, now: boolean) => (now ? px < SWITCH.toModel : px < SWITCH.toIcon);

interface Streak { x1: number; z1: number; x2: number; z2: number; born: number; life: number; len: number; width: number; color: THREE.Color; y: number }
interface Flash { x: number; z: number; y: number; born: number; life: number; size: number; color: THREE.Color }
const GLOW: Record<Side, number> = { navy: 0x2f8fd0, rim: 0xd06a2a };
const glowMat = (side: Side, opacity: number) => new THREE.MeshBasicMaterial({ map: dotTexture(), color: GLOW[side], transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

export interface Overlay {
  selected: Set<number>;
  target: number;
  /** Lines from a thing to where it is going, in sim coordinates, with a colour. */
  lines: { x1: number; z1: number; x2: number; z2: number; color: number }[];
  /** Rings on the table; `fade` dims one (1, or unset, is full). */
  rings: { x: number; z: number; r: number; color: number; fade?: number }[];
  /** Soft ovals on the table with no edge (a zone's field): half-lengths `along` and `across` the heading `axis`. */
  glows: { x: number; z: number; along: number; across: number; axis: number; side: Side; alt: number }[];
  /** In the theater: the Liberation ships, wings and mines your side sees. The rest are not drawn. */
  sees?: Set<number> | undefined;
  /** Behind the menu: a hit on the flagship doesn't shake the view. */
  still?: boolean;
}

export class Bridge {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 10, 40000);
  /** Where the camera looks (sim x, z) and how far out it sits. */
  view = { x: -600, z: 0, dist: 2600, tilt: 0.95, yaw: 0 };
  look: Look = "holo";
  private ships = new Map<number, THREE.Group>();
  private crafts = new Map<string, THREE.InstancedMesh>();
  private planet: THREE.Mesh;
  private atmo: THREE.Mesh;
  private grid: THREE.GridHelper;
  private stars: THREE.Points;
  private streaks: Streak[] = [];
  private flashes: Flash[] = [];
  private streakMesh: THREE.InstancedMesh;
  private flashMesh: THREE.InstancedMesh;
  private lineGeo = new THREE.BufferGeometry();
  private lineMesh: THREE.LineSegments;
  private overlayGeo = new THREE.BufferGeometry();
  private overlayMesh: THREE.LineSegments;
  private glowMeshes: THREE.Mesh[] = [];
  private glowGeo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  /** A zone's field in its own layer, and the half it lends the layers next to it. */
  private glowMat: Record<Side, [THREE.MeshBasicMaterial, THREE.MeshBasicMaterial]> = { navy: [glowMat("navy", 0.22), glowMat("navy", 0.09)], rim: [glowMat("rim", 0.14), glowMat("rim", 0.06)] };
  /** The layers drawn as heights (else flat, with badges). */
  private tall = true;
  /** A height in layers as world y. */
  private lift(alt: number) { return this.tall ? alt * LIFT : 0; }
  private seenFx = 0;
  private holoMats = new Map<string, THREE.Material>();
  private clock = 0;
  private scorches: THREE.Mesh[] = [];
  private shields = new Map<number, { mesh: THREE.Mesh }>();
  private dummy = new THREE.Object3D();
  private planetSeed: number;
  private p = { x: 0, z: 0, r: 1 };
  /** The theater's bodies (star, other planets, rift whorls), the fog laid over the table, and the visible mines. */
  private bodies: THREE.Object3D[] = [];
  private bodiesFor: World | null = null;
  private fogPlane: THREE.Mesh | null = null;
  private fogTex: THREE.CanvasTexture | null = null;
  private mineMesh: THREE.InstancedMesh;
  fog: Fog | null = null;
  /** Lane exits, mine belts, moons and blind spots. */
  readonly ground: GroundView;
  private odd: AnomalyView;
  private sky = new THREE.Group();
  /** Far off: a chevron per hull and a dot per craft, a side each. */
  private icons = {} as Record<Side, THREE.InstancedMesh>;
  private dots = {} as Record<Side, THREE.Points>;
  /** The hulls drawn as icons now (each switches with a little slack, so one at the edge doesn't flicker). */
  private iconic = new Set<number>();
  private craftDots = false;
  private craftLen = new Map<string, number>();
  /** Explosions: pooled, drawn from the sim's booms, torpedo hits and deaths. */
  readonly blasts: Blasts;
  /** Shield flares, hull sparks and ships breaking in stages. */
  private hits: Hits;
  /** A dead hull still breaking up: its model stays up, listing, until its last blast. */
  private dying = new Map<number, { from: number; until: number }>();
  private wrecks: Wrecks;
  private shake = new THREE.Vector3();
  /** The last 240 draws' cost on the main thread, in ms: the frame budget, read by the harness. */
  private cost = new Float32Array(240);
  private costN = 0;
  /** Reduced motion: no camera shake. */
  private calm = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;

  constructor(canvas: HTMLCanvasElement, seed: number) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.planetSeed = seed;
    const s = this.scene;
    s.background = new THREE.Color(0x020306);
    s.add(new THREE.AmbientLight(0x6a7890, 0.55));
    const sun = new THREE.DirectionalLight(0xfff2dc, 2.4); sun.position.set(-3000, 4000, 1500); s.add(sun);
    const rim = new THREE.DirectionalLight(0x5a7cff, 0.6); rim.position.set(3000, -1000, -2000); s.add(rim);

    // Stars on a far shell, and a faint nebula.
    const sp: number[] = [], sc: number[] = [];
    for (let i = 0; i < 4000; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = 16000;
      sp.push(Math.sqrt(1 - u * u) * Math.cos(a) * r, u * r * 0.6 - 3000, Math.sqrt(1 - u * u) * Math.sin(a) * r);
      const k = 0.5 + Math.random() * 0.5; sc.push(k, k, k * (0.9 + Math.random() * 0.2));
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute("color", new THREE.Float32BufferAttribute(sc, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true }));
    // The sky rides with the camera and grows with how far out it is, so a zoomed-out view never leaves the stars.
    this.sky.add(this.stars); s.add(this.sky);
    const dot = dotTexture();
    for (const [x, z, c, k] of [[4000, -6000, 0x3a1d5a, 9000], [-7000, 3000, 0x14304a, 11000]] as const) {
      const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: c, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
      n.position.set(x, -4000, z); n.scale.set(k, k, 1); this.sky.add(n);
    }
    // Far off, a hull is an icon and a craft a dot: one draw for every ship of a side, one for every craft.
    const chevron = new THREE.Shape([new THREE.Vector2(0.5, 0), new THREE.Vector2(-0.5, 0.36), new THREE.Vector2(-0.25, 0), new THREE.Vector2(-0.5, -0.36)]);
    const iconGeo = new THREE.ShapeGeometry(chevron).rotateX(-Math.PI / 2);
    for (const side of ["navy", "rim"] as const) {
      const icon = new THREE.InstancedMesh(iconGeo, new THREE.MeshBasicMaterial({ color: ICON[side], transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide }), ICONS);
      icon.frustumCulled = false; icon.count = 0; icon.renderOrder = 3; s.add(icon);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DOTS * 3), 3).setUsage(THREE.DynamicDrawUsage));
      const dots = new THREE.Points(g, new THREE.PointsMaterial({ color: ICON[side], size: 3, sizeAttenuation: false, depthWrite: false }));
      dots.frustumCulled = false; dots.renderOrder = 3; s.add(dots);
      this.icons[side] = icon; this.dots[side] = dots;
    }

    this.planet = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshStandardMaterial({ map: planetTexture(seed), roughness: 1 }));
    s.add(this.planet);
    this.atmo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 48, 32), new THREE.MeshBasicMaterial({ color: 0x6fb8ff, transparent: true, opacity: 0.16, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.add(this.atmo);

    this.grid = new THREE.GridHelper(20000, 100, 0x1d6f8a, 0x0b3344);
    this.grid.visible = false; s.add(this.grid);

    // Every streak (guns, bolts, tracers) is one instance of a stretched glowing plane; every flash one instance of a dot.
    const plane = new THREE.PlaneGeometry(1, 1); plane.rotateX(-Math.PI / 2);
    this.streakMesh = new THREE.InstancedMesh(plane, new THREE.MeshBasicMaterial({ map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 2400);
    this.streakMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(2400 * 3), 3);
    this.streakMesh.frustumCulled = false; s.add(this.streakMesh);
    const fplane = new THREE.PlaneGeometry(1, 1);
    this.flashMesh = new THREE.InstancedMesh(fplane, new THREE.MeshBasicMaterial({ map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 600);
    this.flashMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(600 * 3), 3);
    this.flashMesh.frustumCulled = false; s.add(this.flashMesh);

    // Thin lines: drive plumes, craft trails, and the orders overlay.
    this.lineMesh = new THREE.LineSegments(this.lineGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.lineMesh.frustumCulled = false; s.add(this.lineMesh);
    this.overlayMesh = new THREE.LineSegments(this.overlayGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false }));
    this.overlayMesh.frustumCulled = false; s.add(this.overlayMesh);
    // Drawn after the fog, so fire and your orders show through it.
    this.overlayMesh.renderOrder = 3; this.lineMesh.renderOrder = 3; this.streakMesh.renderOrder = 3; this.flashMesh.renderOrder = 3;
    this.mineMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(14), new THREE.MeshBasicMaterial({ color: 0xff7a2a, wireframe: true }), 128);
    this.mineMesh.frustumCulled = false; this.mineMesh.count = 0; s.add(this.mineMesh);
    this.blasts = new Blasts(s, dot);
    this.wrecks = new Wrecks(s);
    this.hits = new Hits(this.blasts);
    this.ground = new GroundView(s, seed);
    this.odd = new AnomalyView(s);
    this.setLook(this.look);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  setLook(look: Look) {
    this.look = look;
    this.grid.visible = look === "holo";
    this.stars.visible = look === "cinema";
    this.scene.background = new THREE.Color(look === "holo" ? 0x020b12 : 0x020306);
    for (const g of this.ships.values()) this.paint(g);
    for (const [key, m] of this.crafts) m.material = look === "holo" ? this.holo(key.startsWith("navy") ? "navy" : "rim") : craftMaterial(key.startsWith("navy") ? "navy" : "rim");
    (this.planet.material as THREE.MeshStandardMaterial).wireframe = look === "holo";
    this.blasts.setLook(look === "holo");
  }

  private holo(side: Side) {
    const k = "holo-" + side;
    if (!this.holoMats.has(k)) this.holoMats.set(k, new THREE.MeshBasicMaterial({ color: side === "navy" ? 0x63e6ff : 0xff9a4d, wireframe: true, transparent: true, opacity: 0.7 }));
    return this.holoMats.get(k)!;
  }

  private paint(g: THREE.Group) {
    const side: Side = g.userData.side;
    g.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o.userData.engine) return;
      o.userData.mat ??= o.material;
      o.material = this.look === "holo" ? this.holo(side) : o.userData.mat;
    });
  }

  /** The camera where `view` says: over (x, z), `dist` out, leaning `tilt`, turned `yaw`. Called before every draw
   *  and every pick, so a pick made right after the view moved sees the new view. */
  place() {
    const v = this.view, c = this.camera;
    const cy = Math.sin(v.tilt) * v.dist, back = Math.cos(v.tilt) * v.dist;
    c.position.set(v.x - Math.sin(v.yaw) * back, cy, v.z + Math.cos(v.yaw) * back);
    c.lookAt(v.x, 0, v.z);
    // Far enough for the whole map behind the look point and the sky shell round the camera.
    const sky = Math.max(1, (v.dist * 2.5) / 16000);
    c.near = Math.max(5, v.dist / 200); c.far = Math.max(40000, 16000 * sky * 1.3);
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.sky.position.copy(c.position); this.sky.scale.setScalar(sky);
  }

  /** Screen right and screen down, as unit steps on the table (the view turned by `yaw`). */
  axes() { const y = this.view.yaw; return { right: { x: Math.cos(y), z: Math.sin(y) }, down: { x: -Math.sin(y), z: Math.cos(y) } }; }

  /** How far out the camera must sit to see a box (half-sizes `hw` across x, `hd` across z) whole, at this tilt and turn. */
  fitDist(b: { hw: number; hd: number }, w: number, h: number) {
    const half = (this.camera.fov * Math.PI) / 360, t = Math.tan(half), c = Math.abs(Math.cos(this.view.yaw)), s = Math.abs(Math.sin(this.view.yaw));
    const across = b.hw * c + b.hd * s, deep = b.hw * s + b.hd * c;
    // Leaning, the near half of the screen sees the least of the table: fit the box's depth to that half.
    return Math.max(across / (t * (w / h)), (deep * Math.sin(this.view.tilt + half)) / Math.sin(half)) * 1.1;
  }

  /** Sim (x, z) under a screen point, on the battle plane. */
  pick(px: number, py: number, w: number, h: number): { x: number; z: number } | null {
    this.place();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((px / w) * 2 - 1, -(py / h) * 2 + 1), this.camera);
    const p = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? { x: p.x, z: p.z } : null;
  }

  /** Where a sim point lands on screen, in pixels. */
  toScreen(x: number, z: number, w: number, h: number) {
    this.place();
    const v = new THREE.Vector3(x, 0, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h, on: v.z < 1 };
  }

  /** World units per screen pixel: at a table point if given (a far point under a tilted camera is more units a
   *  pixel than the middle), else at the view centre. For click slop, so it stays the same in pixels at any zoom. */
  unitsPerPixel(h: number, at?: { x: number; z: number }) {
    let d = this.view.dist;
    if (at) { this.place(); d = Math.max(1, this.camera.position.distanceTo(new THREE.Vector3(at.x, 0, at.z))); }
    return (2 * d * Math.tan((this.camera.fov * Math.PI) / 360)) / h;
  }

  draw(w: World, alpha: number, overlay: Overlay, dtReal: number) {
    const t0 = performance.now();
    this.clock += dtReal;
    const now = this.clock;
    this.place();
    // The grid grows with the map, so a big battle has as many squares as a small one.
    this.grid.scale.setScalar(w.scale.spread);
    this.tall = this.renderer.domElement.clientWidth >= FLAT_PX;

    const p = w.planet;
    this.planet.position.set(p.x, -p.r * 0.55, p.z); this.planet.scale.setScalar(p.r);
    this.planet.rotation.y = now * 0.01;
    this.atmo.position.copy(this.planet.position); this.atmo.scale.setScalar(p.r);
    this.atmo.visible = this.look === "cinema";

    this.drawField(w, overlay, now);
    this.ground.draw(w, now, this.look === "holo");
    this.odd.draw(w, now, this.look === "holo", this.camera, !!this.calm?.matches);
    // As hard as she is near the middle of the view, and still felt when you look away.
    const fl = this.calm?.matches || overlay.still ? undefined : flagship(w);
    this.hits.look(w, now, fl ? Math.max(0.4, this.nearness(fl.x, fl.z)) : 0, overlay.sees);
    this.drawShips(w, now, overlay.sees);
    this.wrecks.draw(now, this.look === "holo");
    this.drawCraft(w, overlay.sees);
    this.p = w.planet;
    this.takeFx(w, now);
    this.drawFx(now);
    this.blasts.draw(now, this.camera, this.unitsPerPixel(Math.max(1, this.renderer.domElement.clientHeight)));
    // A capital ship's death throws the camera a moment (never under reduced motion: no shake is laid down then).
    this.camera.position.add(this.blasts.shakeAt(now, this.view.dist, this.shake));
    this.drawLines(w, overlay, now);
    this.drawGlows(overlay.glows);
    this.renderer.render(this.scene, this.camera);
    this.cost[this.costN++ % this.cost.length] = performance.now() - t0;
    void alpha;
  }

  /** The theater: build its bodies and fog once per battle, then lay the fog and the seen mines each frame. */
  private drawField(w: World, o: Overlay, now: number) {
    const f = w.field;
    if (this.bodiesFor !== w) {
      for (const b of this.bodies) this.scene.remove(b);
      this.bodies = []; this.bodiesFor = w;
      if (this.fogPlane) { this.scene.remove(this.fogPlane); this.fogPlane = null; this.fog = null; }
      if (w.call) { const rocks = rockBelt(w.ships.reduce((n, s) => n + s.x, 0) / w.ships.length); this.bodies.push(rocks); this.scene.add(rocks); }
      if (f) {
        const dot = dotTexture();
        f.wells.forEach((g, i) => {
          if (g.kind === "star") {
            const star = new THREE.Mesh(new THREE.SphereGeometry(g.core, 40, 24), new THREE.MeshBasicMaterial({ color: 0xffc070 }));
            star.position.set(g.x, -g.core * 0.4, g.z); this.bodies.push(star);
            const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xff9a40, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
            halo.position.copy(star.position); halo.scale.set(g.core * 5, g.core * 5, 1); this.bodies.push(halo);
          } else if (g.kind === "planet" && g.name !== w.planet.name) {
            const p = new THREE.Mesh(new THREE.SphereGeometry(g.core, 40, 24), new THREE.MeshStandardMaterial({ map: planetTexture(this.planetSeed + i * 31), roughness: 1 }));
            p.position.set(g.x, -g.core * 0.55, g.z); p.userData.planet = true; this.bodies.push(p);
          }
        });
        for (const b of this.bodies) this.scene.add(b);
        this.fog = new Fog(f.wide, f.deep);
        this.fogTex = new THREE.CanvasTexture(this.fog.canvas);
        const plane = new THREE.PlaneGeometry(f.wide * 2, f.deep * 2); plane.rotateX(-Math.PI / 2);
        this.fogPlane = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: this.fogTex, transparent: true, depthWrite: false, depthTest: false }));
        this.fogPlane.position.y = 40; this.fogPlane.renderOrder = 2; this.scene.add(this.fogPlane);
      }
    }
    for (const b of this.bodies) if (b.userData.planet) { b.rotation.y = now * 0.01; ((b as THREE.Mesh).material as THREE.MeshStandardMaterial).wireframe = this.look === "holo"; }
    if (this.fogTex) this.fogTex.needsUpdate = true;
    let n = 0;
    if (f) for (const m of f.mines) {
      if (n >= 128 || (o.sees && m.side === "rim" && !o.sees.has(m.id))) continue;
      this.dummy.position.set(m.x, 10, m.z); this.dummy.rotation.set(0, now + m.id, 0); this.dummy.scale.setScalar(1); this.dummy.updateMatrix();
      this.mineMesh.setMatrixAt(n++, this.dummy.matrix);
    }
    this.mineMesh.count = n; this.mineMesh.instanceMatrix.needsUpdate = true;
  }

  private drawShips(w: World, now: number, sees?: Set<number>) {
    const n = { navy: 0, rim: 0 }, d = this.dummy, eye = this.camera.position;
    const upp = (2 * Math.tan((this.camera.fov * Math.PI) / 360)) / Math.max(1, this.renderer.domElement.clientHeight);
    for (const s of w.ships) {
      let g = this.ships.get(s.id);
      if (!g) {
        g = sheetModel(s.kind); g.userData.side = s.side; g.userData.life = g.scale.x; this.paint(g);
        // The Blender hull, when it has come in, in place of the sheet-built pieces (painted for the look now on).
        const worn = g;
        void wearHull(worn, s.kind).then((ok) => ok && this.paint(worn));
        this.scene.add(g); this.ships.set(s.id, g);
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(HULL[s.kind].r * 1.15, 24, 16), new THREE.MeshBasicMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        bubble.scale.y = 0.35; this.scene.add(bubble);
        this.shields.set(s.id, { mesh: bubble });
      }
      const sh = this.shields.get(s.id)!;
      const hidden = !!sees && s.side === "rim" && !sees.has(s.id);
      // A dead hull stays up through its breakup, its shield gone.
      const dying = s.dead ? this.dying.get(s.id) : undefined;
      const size = !w.call ? 1 : s.id === w.flagship ? SHOWN.flagship : SHOWN.hull;
      if (s.dead && dying && now >= dying.until) {
        this.dying.delete(s.id);
        // Her pieces drift from here. (Far off she was only an icon, and her model was left wherever it last stood.)
        if (!g.visible) { g.position.set(s.x, 0, s.z); g.rotation.set(0, -s.a, 0); g.scale.setScalar(g.userData.life * size); }
        if (!hidden) this.wrecks.add(g, now, this.holo(s.side));
      }
      if ((s.dead && !(dying && now < dying.until)) || hidden) {
        if (g.visible) { g.visible = false; sh.mesh.visible = false; }
        continue;
      }
      // Units a pixel where the hull is: too few pixels across and it is its icon, the model not drawn at all.
      const u = upp * Math.max(1, Math.hypot(s.x - eye.x, eye.y, s.z - eye.z)), r = HULL[s.kind].r * size;
      const icon = asIcon(r / u, this.iconic.has(s.id));
      if (icon) {
        this.iconic.add(s.id);
        if (g.visible) { g.visible = false; sh.mesh.visible = false; }
        if (n[s.side] < ICONS) {
          d.position.set(s.x, 20, s.z); d.rotation.set(0, s.kind === "station" ? now * 0.05 : -s.a, 0); d.scale.setScalar(iconPx(r) * u); d.updateMatrix();
          this.icons[s.side].setMatrixAt(n[s.side]++, d.matrix);
        }
        continue;
      }
      this.iconic.delete(s.id);
      if (!g.visible) { g.visible = true; sh.mesh.visible = true; }
      swapAt(g, size, this.look === "holo");
      g.position.set(s.x, 0, s.z); g.scale.setScalar(g.userData.life * size); sh.mesh.scale.set(size, size * 0.35, size);
      // A heading along +x in the sim is the model's nose; three's y rotation turns the other way.
      g.rotation.y = -s.a;
      if (s.kind === "station") g.rotation.y = now * 0.05;
      // A slow list and bob, so a hull at rest still feels afloat.
      g.position.y = Math.sin(now * 0.4 + s.id) * 3;
      g.rotation.z = Math.sin(now * 0.3 + s.id) * 0.01;
      if (dying) { const t = now - dying.from; g.rotation.z += t * 0.12; g.rotation.x = t * 0.05; g.position.y -= t * 6; sh.mesh.visible = false; }
      sh.mesh.position.set(s.x, 0, s.z);
      this.lights(g, this.hits.dark(s));
      const m = sh.mesh.material as THREE.MeshBasicMaterial;
      m.opacity = Math.max(0, 0.22 - (now - this.hits.rang(s.id)) * 0.5) * (s.shield / s.shieldMax + 0.2);
    }
    for (const side of ["navy", "rim"] as const) { const m = this.icons[side]; m.count = n[side]; m.instanceMatrix.needsUpdate = true; }
  }

  /** A ship's lit parts, out while its engines are dead. Looked over only when that changes, or its Blender hull comes in. */
  private lights(g: THREE.Group, dark: boolean) {
    const is = `${dark}-${g.userData.from}`;
    if (g.userData.lights === is) return;
    g.userData.lights = is;
    g.traverse((o) => { if (o.userData.engine) o.visible = !dark; });
  }

  /** How much bigger craft are drawn now: bigger the further out the camera is, so a wing still reads at fleet scale. */
  private craftScale() { return Math.max(1.4, Math.min(5, this.view.dist / 1300)); }

  private drawCraft(w: World, sees?: Set<number>) {
    const counts = new Map<string, number>();
    const k = w.call ? SHOWN.craft : this.craftScale(), apart = w.call ? SHOWN.apart : 1;
    // Further still, every craft is one dot: the lines and wedges a wing flies still read, for one draw a side.
    const upp = this.unitsPerPixel(Math.max(1, this.renderer.domElement.clientHeight));
    const px = (Math.max(1, ...this.craftLen.values()) * k) / upp;
    this.craftDots = w.call ? false : this.craftDots ? px < SWITCH.craftToModel : px < SWITCH.craftToDot;
    const dots = { navy: 0, rim: 0 };
    for (const g of w.wings) {
      if (g.state !== "out" && g.state !== "returning") continue;
      if (sees && g.side === "rim" && !sees.has(g.id)) continue;
      if (this.craftDots) {
        const a = this.dots[g.side].geometry.getAttribute("position") as THREE.BufferAttribute;
        for (const c of alive(g)) if (dots[g.side] < DOTS) a.setXYZ(dots[g.side]++, c.x, 12 + this.lift(g.alt), c.z);
        continue;
      }
      const key = `${g.side}-${g.role}`;
      let m = this.crafts.get(key);
      if (!m) {
        const geo = craftGeometry(g.role as Role, g.side);
        geo.computeBoundingBox(); this.craftLen.set(key, geo.boundingBox!.getSize(new THREE.Vector3()).length());
        m = new THREE.InstancedMesh(geo, this.look === "holo" ? this.holo(g.side) : craftMaterial(g.side), 200);
        m.frustumCulled = false; this.scene.add(m); this.crafts.set(key, m);
      }
      let n = counts.get(key) ?? 0;
      for (const c of alive(g)) {
        if (n >= 200) break;
        this.dummy.position.set(g.x + (c.x - g.x) * apart, 12 + (c.id % 7) * 3 + this.lift(g.alt), g.z + (c.z - g.z) * apart);
        this.dummy.rotation.set(0, -Math.atan2(c.vz, c.vx), 0);
        this.dummy.scale.setScalar(k);
        this.dummy.updateMatrix();
        m.setMatrixAt(n++, this.dummy.matrix);
      }
      counts.set(key, n);
    }
    for (const [key, m] of this.crafts) { m.count = counts.get(key) ?? 0; m.instanceMatrix.needsUpdate = true; }
    for (const side of ["navy", "rim"] as const) {
      const g = this.dots[side].geometry;
      g.setDrawRange(0, dots[side]); g.getAttribute("position").needsUpdate = true;
    }
  }

  /** What the view draws now, for the harness and the tests: hulls as models or icons, craft as models or dots. */
  drawn() {
    let models = 0;
    for (const g of this.ships.values()) if (g.visible) models++;
    const cost = [...this.cost.subarray(0, Math.min(this.costN, this.cost.length))].sort((a, b) => a - b), at = (q: number) => Math.round((cost[Math.floor(q * (cost.length - 1))] ?? 0) * 10) / 10;
    return { models, adrift: this.wrecks.count, icons: this.icons.navy.count + this.icons.rim.count, craftDots: this.craftDots, dots: this.dots.navy.geometry.drawRange.count + this.dots.rim.geometry.drawRange.count, blasts: this.blasts.stats(), drawMs: { p50: at(0.5), p95: at(0.95), max: at(1), of: cost.length } };
  }

  /** New fire from the sim turns into streaks and flashes. */
  private takeFx(w: World, now: number) {
    for (const f of w.fx) {
      if (f.n <= this.seenFx) continue;
      this.seenFx = f.n;
      this.spawn(w, f, now);
    }
  }

  private spawn(w: World, f: Fx, now: number) {
    const c = FIRE[f.side];
    const col = (n: number) => new THREE.Color(n);
    const d = Math.hypot(f.x2 - f.x1, f.z2 - f.z1);
    const up = this.lift(f.y);
    if (f.k === "gun") this.streaks.push({ ...f, born: now, life: 0.18, len: 16, width: 2.2, color: col(c.gun), y: 14 + up });
    else if (f.k === "pdc") {
      // A PDC stream: a line of tracers walking out, one after another.
      for (let i = 0; i < 5; i++) this.streaks.push({ x1: f.x1, z1: f.z1, x2: f.x2, z2: f.z2, born: now + i * 0.04, life: Math.max(0.2, d / 900), len: 9, width: 1.6, color: col(c.pdc), y: 8 });
    } else if (f.k === "bolt") this.streaks.push({ ...f, born: now + Math.random() * 0.5, life: Math.max(0.3, d / 1800), len: 90, width: 7, color: col(c.bolt), y: 6 });
    else if (f.k === "rake") {
      this.streaks.push({ ...f, born: now + Math.random() * 0.6, life: 0.45, len: 110, width: 9, color: col(0xbfe0ff), y: 20 });
      // The surface under the shot: the planet sits half below the battle plane.
      const p = this.p, dd = Math.hypot(f.x2 - p.x, f.z2 - p.z), y = -p.r * 0.55 + Math.sqrt(Math.max(0, p.r * p.r - dd * dd));
      this.flashes.push({ x: f.x2, z: f.z2, y, born: now + 0.5, life: 2.2, size: 140, color: col(0xff7a2a) });
    } else if (f.k === "boom") this.blasts.for(f.n).pop(f.x1, 14 + up, f.z1, now, this.craftScale());
    else if (f.k === "torphit") this.blasts.for(f.n).torpedo(f.x1, f.z1, now);
    else if (f.k === "bigboom") this.breakUp(w, f, now);
    else if (f.k === "jump") {
      this.streaks.push({ x1: f.x2, z1: f.z2, x2: f.x1, z2: f.z1, born: now, life: 0.35, len: 700, width: 14, color: col(0xe8f4ff), y: 4 });
      this.flashes.push({ x: f.x1, z: f.z1, y: 4, born: now + 0.3, life: 0.8, size: 320, color: col(0xcfe8ff) });
    }
  }

  /** A hull's death (`bigboom`, at the dead hull's spot): staged blasts along it the way it lay, and for a capital
   *  ship the set piece, shaking the camera as much as the blast is near the middle of the view. */
  private breakUp(w: World, f: Fx, now: number) {
    let s: Ship | undefined;
    for (const o of w.ships) if (o.dead && o.x === f.x1 && o.z === f.z1) { s = o; break; }
    const r = s ? HULL[s.kind].r : f.x2, big = !!s && CAPITAL.has(s.kind);
    const until = this.blasts.for(f.n).hull(f.x1, f.z1, s?.a ?? 0, r, big, now, this.nearness(f.x1, f.z1), !!this.calm?.matches, s?.side);
    if (s) this.dying.set(s.id, { from: now, until });
  }

  /** How near a spot is to the middle of the view: 1 there, 0 off its edge. */
  private nearness(x: number, z: number) { return Math.max(0, 1 - Math.hypot(x - this.view.x, z - this.view.z) / (this.view.dist * 0.9)); }

  private drawFx(now: number) {
    const sm = this.streakMesh, d = this.dummy;
    let n = 0;
    this.streaks = this.streaks.filter((s) => now < s.born + s.life);
    for (const s of this.streaks) {
      if (now < s.born || n >= 2400) continue;
      const k = (now - s.born) / s.life;
      const dx = s.x2 - s.x1, dz = s.z2 - s.z1, L = Math.hypot(dx, dz) || 1;
      const x = s.x1 + dx * k, z = s.z1 + dz * k;
      d.position.set(x, s.y, z); d.rotation.set(0, -Math.atan2(dz, dx), 0); d.scale.set(Math.min(s.len, L), 1, s.width); d.updateMatrix();
      sm.setMatrixAt(n, d.matrix); sm.setColorAt(n, s.color); n++;
    }
    sm.count = n; sm.instanceMatrix.needsUpdate = true; if (sm.instanceColor) sm.instanceColor.needsUpdate = true;

    const fm = this.flashMesh;
    let m = 0;
    this.flashes = this.flashes.filter((f) => now < f.born + f.life);
    const tmp = new THREE.Color();
    for (const f of this.flashes) {
      if (now < f.born || m >= 600) continue;
      const k = (now - f.born) / f.life;
      d.position.set(f.x, f.y + 6, f.z); d.quaternion.copy(this.camera.quaternion); d.scale.setScalar(f.size * (0.4 + k * 0.9)); d.updateMatrix();
      fm.setMatrixAt(m, d.matrix); fm.setColorAt(m, tmp.copy(f.color).multiplyScalar(1 - k)); m++;
    }
    fm.count = m; fm.instanceMatrix.needsUpdate = true; if (fm.instanceColor) fm.instanceColor.needsUpdate = true;
  }

  /** The coverage cloud as three thin layers: each zone full in its own layer, half in the ones next to it. Flat, just
   *  the one on the table. */
  private drawGlows(glows: Overlay["glows"]) {
    const sheets = glows.flatMap((g) => {
      const own = Math.round(g.alt);
      return this.tall ? [-1, 0, 1].flatMap((l) => Math.abs(l - own) <= 1 ? [{ g, l, half: l !== own }] : []) : [{ g, l: 0, half: false }];
    });
    while (this.glowMeshes.length < sheets.length) { const m = new THREE.Mesh(this.glowGeo, this.glowMat.navy[0]); this.glowMeshes.push(m); this.scene.add(m); }
    this.glowMeshes.forEach((m, i) => {
      const s = sheets[i];
      m.visible = !!s;
      if (s) { m.material = this.glowMat[s.g.side][s.half ? 1 : 0]; m.position.set(s.g.x, 1 + this.lift(s.l), s.g.z); m.rotation.y = -s.g.axis; m.scale.set(s.g.along, 1, s.g.across); }
    });
  }

  private drawLines(w: World, o: Overlay, now: number) {
    const pos: number[] = [], col: number[] = [];
    const seg = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, c: THREE.Color, k = 1) => { pos.push(x1, y1, z1, x2, y2, z2); col.push(c.r * k, c.g * k, c.b * k, c.r * k * 0.1, c.g * k * 0.1, c.b * k * 0.1); };
    const eng = { navy: new THREE.Color(ENGINE.navy), rim: new THREE.Color(ENGINE.rim) }, alarm = new THREE.Color(0xff3a20);
    // Craft trails.
    const shown = (side: Side, id: number) => !o.sees || side === "navy" || o.sees.has(id);
    for (const g of w.wings) {
      if ((g.state !== "out" && g.state !== "returning") || !shown(g.side, g.id)) continue;
      const up = this.lift(g.alt);
      // Off the table: a faint drop line from the wing to its shadow on the table, where you pick it.
      if (up) seg(g.x, up, g.z, g.x, 0, g.z, eng[g.side], 0.25);
      for (const c of alive(g)) { const y = 12 + (c.id % 7) * 3 + up; seg(c.x, y, c.z, c.x - c.vx * 0.35, y, c.z - c.vz * 0.35, eng[g.side], 0.8); }
    }
    // Torpedoes: a hot point and a long drive plume.
    const torpC = new THREE.Color(0xbfe4ff);
    for (const t of w.torps) seg(t.x, 10 + this.lift(t.alt), t.z, t.x - t.vx * 0.7, 10 + this.lift(t.alt), t.z - t.vz * 0.7, t.side === "navy" ? torpC : eng.rim, 1.4);
    // Boarding shuttles: a slow, fat plume toward their ship.
    for (const b of w.boarders) {
      const s = !b.dead && !b.docked && w.ships.find((o) => o.id === b.target);
      if (!s) continue;
      const d = Math.max(1, Math.hypot(s.x - b.x, s.z - b.z));
      seg(b.x, 16, b.z, b.x - ((s.x - b.x) / d) * 40, 16, b.z - ((s.z - b.z) / d) * 40, eng.navy, 2);
    }
    // Sappers on their way: a dull red streak, blinking; clamped on, a lamp on the hull that quickens.
    for (const p of w.sappers) {
      const s = !p.dead && w.ships.find((o) => o.id === p.target);
      if (!s) continue;
      const d = Math.max(1, Math.hypot(s.x - p.x, s.z - p.z)), beat = p.until ? 9 - (p.until - w.t) * 0.7 : 2;
      if (Math.sin(w.t * beat * 3) < -0.2) continue;
      if (p.until) seg(p.x - 14, 34, p.z, p.x + 14, 34, p.z, alarm, 3);
      else seg(p.x, 16, p.z, p.x - ((s.x - p.x) / d) * 46, 16, p.z - ((s.z - p.z) / d) * 46, alarm, 2.4);
    }
    // Capital drive plumes.
    for (const s of w.ships) {
      if (s.dead || s.kind === "station" || s.v < 1 || !shown(s.side, s.id)) continue;
      const r = HULL[s.kind].r, bx = s.x - Math.cos(s.a) * r * 1.05, bz = s.z - Math.sin(s.a) * r * 1.05;
      seg(bx, 0, bz, bx - Math.cos(s.a) * s.v * 6, 0, bz - Math.sin(s.a) * s.v * 6, eng[s.side], 1);
    }
    this.lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    this.lineGeo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));

    const op: number[] = [], oc: number[] = [];
    const tc = new THREE.Color();
    const line = (x1: number, z1: number, x2: number, z2: number, c: number, y = 3, k = 1) => { tc.set(c).multiplyScalar(k); op.push(x1, y, z1, x2, y, z2); oc.push(tc.r, tc.g, tc.b, tc.r, tc.g, tc.b); };
    const ring = (x: number, z: number, r: number, c: number, k = 1) => { for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, b = ((i + 1) / 40) * Math.PI * 2; line(x + Math.cos(a) * r, z + Math.sin(a) * r, x + Math.cos(b) * r, z + Math.sin(b) * r, c, 3, k); } };
    for (const l of o.lines) line(l.x1, l.z1, l.x2, l.z2, l.color);
    for (const r of o.rings) ring(r.x, r.z, r.r, r.color, r.fade);
    // The marked target: a ring that breathes.
    const t = w.ships.find((s) => s.id === o.target && !s.dead);
    if (t) ring(t.x, t.z, HULL[t.kind].r * (1.35 + Math.sin(now * 5) * 0.05), 0xff5a4a);
    // Each wing out of level: its shadow on the table, or flat, a chevron badge over it (up for high, down for low).
    for (const g of w.wings) {
      const l = Math.round(g.alt);
      if (!l || g.state === "docked" || g.state === "launching" || !shown(g.side, g.id) || !alive(g).length) continue;
      if (this.tall) { ring(g.x, g.z, 26, g.side === "navy" ? 0x63e6ff : 0xff9a4d); continue; }
      // Two chevrons, as the HUD's icon, in white: over the wing pointing up for high, under it pointing down for low.
      const u = this.unitsPerPixel(this.renderer.domElement.clientHeight || 1) * 9, c = g.side === "navy" ? 0xffffff : 0xffd2a8;
      const ux = Math.sin(this.view.yaw), uz = -Math.cos(this.view.yaw), at = (a: number, b: number) => [g.x + ux * a + uz * -b, g.z + uz * a + ux * b] as const;
      for (const k of [0, 0.8]) {
        const base = l * u * (3 + k), tip = base + l * u;
        const [lx, lz] = at(base, -u), [tx, tz] = at(tip, 0), [rx, rz] = at(base, u);
        line(lx, lz, tx, tz, c, 40); line(tx, tz, rx, rz, c, 40);
      }
    }
    if (this.look === "holo") for (const s of w.ships) if (!s.dead && shown(s.side, s.id)) ring(s.x, s.z, HULL[s.kind].r * 1.2, s.side === "navy" ? 0x2aa8c8 : 0xc86a2a);
    // The theater: gravity contours round each well, and each strongpoint's ring with an arc for how far it is held.
    if (w.field) {
      for (const g of w.field.wells) for (const k of [1, 0.66, 0.36]) ring(g.x, g.z, g.r * k, g.kind === "rift" ? 0x3a2a66 : 0x173a52);
      for (const p of w.field.points) {
        const c = p.owner === "navy" ? 0x63e6ff : p.owner === "rim" ? 0xff9a4d : 0x8a96a3;
        ring(p.x, p.z, p.r, c); ring(p.x, p.z, p.r * 0.2, c);
        const arc = Math.abs(p.hold) * Math.PI * 2, ac = p.hold > 0 ? 0x63e6ff : 0xff9a4d;
        for (let i = 0; i < 48 && (i / 48) * Math.PI * 2 < arc; i++) { const a = (i / 48) * Math.PI * 2 - Math.PI / 2, b = a + Math.PI / 24; line(p.x + Math.cos(a) * p.r * 1.08, p.z + Math.sin(a) * p.r * 1.08, p.x + Math.cos(b) * p.r * 1.08, p.z + Math.sin(b) * p.r * 1.08, ac); }
      }
    }
    this.overlayGeo.setAttribute("position", new THREE.Float32BufferAttribute(op, 3));
    this.overlayGeo.setAttribute("color", new THREE.Float32BufferAttribute(oc, 3));
  }

  /** Drop every model (a new battle). */
  reset() {
    for (const g of this.ships.values()) this.scene.remove(g);
    for (const s of this.shields.values()) this.scene.remove(s.mesh);
    for (const m of this.scorches) this.scene.remove(m);
    this.ships.clear(); this.shields.clear(); this.iconic.clear(); this.scorches = []; this.streaks = []; this.flashes = []; this.seenFx = 0;
    this.dying.clear(); this.wrecks.clear(); this.blasts.reset(); this.hits.reset();
  }
}

export const shipAt = (w: World, x: number, z: number, slop: number): Ship | undefined =>
  w.ships.filter((s) => !s.dead && Math.hypot(s.x - x, s.z - z) < HULL[s.kind].r + slop).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];

/** How bright a reach ring is: faint on every hull, bright on the picked. */
export const REACH_FADE = { all: 0.22, picked: 0.85 };
/** Every hull's reach on the table (#7704): its guns (`gunRange`, refit tiers and all), point defence and (in the fog)
 *  sensors, as thin concentric rings in its side's fire colour, faint for all and bright for the picked. A picked
 *  wing shows its guns' reach. Hulls hidden in the fog (`sees`) show nothing. */
export function reachRings(w: World, picked: Set<number>, sees?: Set<number>): Overlay["rings"] {
  const out: Overlay["rings"] = [];
  for (const s of w.ships) {
    if (s.dead || (sees && s.side === "rim" && !sees.has(s.id))) continue;
    const k = picked.has(s.id) ? REACH_FADE.picked : REACH_FADE.all, color = FIRE[s.side].gun;
    out.push({ x: s.x, z: s.z, r: gunRange(w, s), color, fade: k }, { x: s.x, z: s.z, r: pdRange(w, s.kind), color, fade: k * 0.8 });
    // Sensors only limit what you see in the fog (the theater); elsewhere everything is in sight, so no ring.
    if (w.field) out.push({ x: s.x, z: s.z, r: SENSOR[s.kind].range, color, fade: k * 0.5 });
  }
  for (const g of w.wings) if (picked.has(g.id) && g.state === "out" && alive(g).length) out.push({ x: g.x, z: g.z, r: LINE.gun * w.scale.craft, color: FIRE[g.side].gun, fade: REACH_FADE.picked });
  return out;
}
