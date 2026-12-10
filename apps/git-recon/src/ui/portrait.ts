// Your soldier on the menu: the same clay figure the battlefield draws (figure.ts, through a one-figure Crowd), in
// your build and head, standing on a moulded olive base and turning slowly, like a toy on the box's window. It only
// renders while the menu shows, and redraws when you pick another build or head.
import * as THREE from "three";
import { buildFigure, createCrowd, pose, setHead, type BuildId, type Figure } from "./figure.ts";
import { buildHead, HEADS, type HeadDef } from "./heads.ts";

const INK = 0x1f1f1f, GLOSS = 0.22, TURN = 0.45; // rad/s

export function mountPortrait(canvas: HTMLCanvasElement, showing: () => boolean) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff6dc, 0x3d4229, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.4);
  key.position.set(-2, 4, 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xd9e6a8, 1.2);
  rim.position.set(2, 2, -3);
  scene.add(rim);
  // The moulded base: a squat olive disc with a bevelled lip.
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.08, 40), new THREE.MeshStandardMaterial({ color: 0x5d6b35, roughness: 0.45 }));
  base.position.y = -0.04;
  scene.add(base);
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  cam.position.set(0, 1.25, 4.4);
  cam.lookAt(0, 0.9, 0);
  const crowd = createCrowd();
  scene.add(crowd.root);
  let fig: Figure | null = null, last = 0, raf = 0;

  function size() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    if (canvas.width !== Math.round(w * r.getPixelRatio()) || canvas.height !== Math.round(h * r.getPixelRatio())) {
      r.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
    return true;
  }
  function frame(t: number) {
    raf = requestAnimationFrame(frame);
    if (!fig || !showing() || !size()) { last = t; return; }
    const dt = Math.min(0.1, (t - (last || t)) / 1000);
    last = t;
    fig.root.rotation.y += dt * TURN;
    pose(fig, { pose: "stand", speed: 0, dt, roll: 0, pitch: 0 });
    crowd.update();
    r.render(scene, cam);
  }
  return {
    /** Stand this build, with this head, on the base. */
    show(build: BuildId, head: HeadDef) {
      const yaw = fig?.root.rotation.y ?? -0.5;
      if (fig) scene.remove(fig.root), crowd.remove(fig);
      fig = buildFigure(INK, GLOSS, build);
      setHead(fig, buildHead(head, fig.root.userData.mat, fig.head.userData.size));
      fig.root.rotation.y = yaw;
      scene.add(fig.root);
      crowd.add(fig);
      if (!raf) raf = requestAnimationFrame(frame);
    },
  };
}

/** The open heads' tiles as mugshots (round 30): your clay soldier's head on its neck (round 31 cropped the chest),
 *  turned a little off the lens, against a booking room's height lines. One offscreen renderer draws them all, once. */
export function mugshots(heads: HeadDef[], px = 112): Map<string, HTMLCanvasElement> {
  const out = new Map<string, HTMLCanvasElement>();
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(1);
  r.setSize(px, px, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfff6dc, 0x3d4229, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(2, 3, -4); // the figure faces -z: light it from the lens's side
  scene.add(key);
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
  const crowd = createCrowd();
  scene.add(crowd.root);
  for (const h of heads) {
    const fig = buildFigure(INK, GLOSS, "average");
    fig.joints.hand!.clear(); // no gun in a mugshot (setHead below recounts the parts)
    setHead(fig, buildHead(h, fig.root.userData.mat, fig.head.userData.size));
    fig.root.rotation.y = 0.35;
    scene.add(fig.root);
    crowd.add(fig);
    pose(fig, { pose: "stand", speed: 0, dt: 0, roll: 0, pitch: 0 });
    scene.updateMatrixWorld(true);
    crowd.update();
    // Head and neck only (round 31): at 46px a chest blurs into one smudge, so the head's bigger side fills most of
    // the tile (toy and logo heads are wider than the ball) and the neck runs out of its foot.
    const box = new THREE.Box3().setFromObject(fig.head), at = box.getCenter(new THREE.Vector3()), dim = box.getSize(new THREE.Vector3());
    // Round 32: a little wider and the aim a tenth of the frame lower, so the head sits above the ID plate.
    const tall = dim.y, span = Math.max(tall, dim.x, dim.z) * 1.25, aim = at.y - tall * 0.05 - span * 0.1;
    cam.position.set(at.x, aim + tall * 0.06, at.z - span / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)));
    cam.lookAt(at.x, aim, at.z);
    r.render(scene, cam);
    out.set(h.id, booking(r.domElement, px, HEADS.findIndex((x) => x.id === h.id) + 1));
    scene.remove(fig.root), crowd.remove(fig);
  }
  r.dispose();
  return out;
}

/** The booking wall behind a mugshot: paper, a height line every eighth of the tile with a heavier one each fourth.
 *  Round 32: the shot is printed in black and white, so the logo heads' own colours stop reading as app icons and the
 *  strip is one set; an inked ID plate (GR-0N, its place in HEADS) covers the neck's foot, and the photo's corners
 *  carry inked reticle brackets. The only orange is the picked tile's lock-on brackets (styles.css). */
function booking(shot: HTMLCanvasElement, px: number, n: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f4f2ec";
  g.fillRect(0, 0, px, px);
  for (let i = 1; i < 8; i++) {
    const y = Math.round((i * px) / 8) + 0.5, major = i % 4 === 0;
    g.strokeStyle = major ? "#9a988f" : "#cfccc2";
    g.lineWidth = major ? 1.5 : 1;
    g.beginPath();
    g.moveTo(0, y), g.lineTo(major ? px : px * 0.2, y);
    if (!major) g.moveTo(px * 0.8, y), g.lineTo(px, y);
    g.stroke();
  }
  g.filter = "grayscale(1) contrast(1.4) brightness(0.9)";
  g.drawImage(shot, 0, 0);
  g.filter = "none";
  // Reticle corners: an inked L in each top corner, inset like a viewfinder's frame.
  const u = px / 16, m = px * 0.07;
  g.strokeStyle = "#141414";
  g.lineWidth = Math.max(2, px / 40);
  g.beginPath();
  g.moveTo(m, m + u), g.lineTo(m, m), g.lineTo(m + u, m);
  g.moveTo(px - m - u, m), g.lineTo(px - m, m), g.lineTo(px - m, m + u);
  g.stroke();
  // The ID plate: a full-width ink band in the tile's foot, its number stencilled white.
  const h = Math.round(px * 0.24);
  g.fillStyle = "#141414";
  g.fillRect(0, px - h, px, h);
  g.fillStyle = "#fbfaf7";
  g.font = `700 ${Math.round(h * 0.78)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(`GR-${String(n).padStart(2, "0")}`, px / 2, px - h / 2 + 1);
  return c;
}
