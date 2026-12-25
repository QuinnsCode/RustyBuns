// The flagship's power, small in the corner: shield, drive, guns and air all asking for what her reactors make.
// Only the Commander's own ship shows it. Everyone else's trade is seen in her drives, her shield and her lamps.
import * as THREE from "three";
import { sideOf } from "./hull.ts";
import { powerOf, shareOf, type Actor } from "./staging.ts";

const W = 400, H = 176, INKS = { navy: "#a9d2ff", rim: "#ffb768" } as const;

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
  /** Drawn for `a` at second `t`, `k` of the way up, on a picture this wide for its height: small and faint, low at the left, where the consoles are. */
  draw(a: Actor, t: number, k: number, aspect: number) {
    const p = this.pen;
    if (!p || !a.power) return;
    const ink = INKS[sideOf(a.kind)], now = shareOf(a.power, t), out = t > (a.trips ?? a.dark ?? Infinity);
    const wide = 0.24 * Math.min(1, aspect), high = (wide * aspect * H) / W;
    this.quad.scale.set(wide, high, 1); this.quad.position.set(-1 + wide / 2 + 0.05, -1 + high / 2 + 0.2, 0); this.quad.material.opacity = 0.6 * k;
    p.clearRect(0, 0, W, H); p.font = "600 24px Figtree, system-ui, sans-serif"; p.textBaseline = "middle";
    ([["Shield", out ? 0 : now.shield], ["Drive", out ? 0 : now.drive], ["Guns", out ? 0 : now.guns], ["Air", powerOf(a, t).lights]] as const).forEach(([name, v], row) => {
      const y = 26 + row * 42, x0 = 96, long = W - x0 - 8;
      p.fillStyle = ink; p.globalAlpha = v < 0.12 ? 0.45 : 0.85; p.fillText(name, 4, y);
      p.globalAlpha = 0.2; p.fillRect(x0, y - 2, long, 4); p.globalAlpha = 1; p.fillRect(x0, y - 2, long * Math.min(1, v), 4);
    });
    this.face.needsUpdate = true;
  }
}
