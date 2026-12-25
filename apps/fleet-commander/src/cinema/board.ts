// A ship's reactor board, in the corner of the picture: so many cores, and shield, drive and guns all asking for them.
// It is how anybody watching knows why a ship that is being shot at has stopped running: there wasn't enough for both.
import * as THREE from "three";
import { sideOf } from "./hull.ts";
import { powerOf, shareOf, type Actor } from "./staging.ts";

const W = 560, H = 300, INKS = { navy: "#a9d2ff", rim: "#ffb768" } as const;

export class Board {
  readonly scene = new THREE.Scene();
  private canvas = document.createElement("canvas");
  private pen = this.canvas.getContext("2d");
  private face: THREE.CanvasTexture;
  private quad: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  constructor() {
    this.canvas.width = W; this.canvas.height = H;
    this.face = new THREE.CanvasTexture(this.canvas); this.face.colorSpace = THREE.NoColorSpace;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.face, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.scene.add(this.quad);
  }
  /** Drawn for `a` at second `t`, `k` of the way up, on a picture this wide for its height. `middle`: over the glass between two people, not on the one at the left. */
  draw(a: Actor, t: number, k: number, aspect: number, middle = false) {
    const p = this.pen;
    if (!p || !a.power) return;
    const ink = INKS[sideOf(a.kind)], now = shareOf(a.power, t), soon = shareOf(a.power, t + 2), out = t > (a.trips ?? a.dark ?? Infinity), lamps = powerOf(a, t).lights;
    const wide = 0.46 * Math.min(1, aspect), high = (wide * aspect * H) / W;
    this.quad.scale.set(wide, high, 1); this.quad.position.set(middle ? 0 : -1 + wide / 2 + 0.05, 1 - high / 2 - 0.23, 0); this.quad.material.opacity = k;
    p.clearRect(0, 0, W, H); p.fillStyle = "rgba(4,6,10,.62)"; p.fillRect(0, 0, W, H); p.strokeStyle = ink; p.globalAlpha = 0.5; p.lineWidth = 2; p.strokeRect(1, 1, W - 2, H - 2); p.globalAlpha = 1;
    p.font = "600 22px Figtree, system-ui, sans-serif"; p.textBaseline = "middle"; p.fillStyle = ink; p.fillText(out ? "REACTOR DOWN" : a.power.cores > 1 ? "REACTORS" : "REACTOR", 28, 40);
    const used = out ? 0 : now.shield + now.drive + now.guns, most = a.power.cores;
    for (let i = 0; i < most; i++) {
      const x = W - 48 - (most - 1 - i) * 50, on = Math.min(1, Math.max(0, used - i)), hot = used > most - 0.06;
      p.lineWidth = 6; p.strokeStyle = "rgba(255,255,255,.16)"; p.beginPath(); p.arc(x, 40, 17, 0, 7); p.stroke();
      p.strokeStyle = hot ? "#ff5a3c" : ink; p.beginPath(); p.arc(x, 40, 17, -Math.PI / 2, -Math.PI / 2 + on * Math.PI * 2); p.stroke();
    }
    ([["SHIELD", now.shield, soon.shield], ["DRIVE", now.drive, soon.drive], ["GUNS", now.guns, soon.guns], ["AIR", lamps, lamps]] as const).forEach(([name, v, then], i) => {
      const y = 98 + i * 50, on = out && i < 3 ? 0 : v, low = on < 0.12, x0 = 158, long = W - x0 - 30;
      p.fillStyle = low ? "rgba(255,255,255,.42)" : ink; p.fillText(name, 28, y);
      const cells = 20;
      for (let c = 0; c < cells; c++) { const lit = (c + 0.5) / cells < on; p.fillStyle = lit ? (i === 3 && on < 0.35 ? "#ff5a3c" : ink) : (c + 0.5) / cells < then && !out ? "rgba(255,255,255,.3)" : "rgba(255,255,255,.1)"; p.fillRect(x0 + (c * long) / cells, y - 11, long / cells - 4, 22); }
    });
    this.face.needsUpdate = true;
  }
}
