// A real venue drawn round the room (#5933): the Gaussian splat ShareSplat hosts for a captured place, placed by the
// studio's `venue` (its scale, middle and turn). Spark is loaded only when a room has one, so every other room's page
// stays as small as it was. The jam room and the builder's 3D view each keep one, and `show` swaps it when the room's
// venue changes (the same file is not fetched twice).
import * as THREE from "three";
import { groundMap, type HeightMap } from "@rustybuns/gear";
import type { Venue } from "./room.ts";
import { FRAME_TURN, standUp, type SplatFrame } from "./splat-frame.ts";

type Spark = typeof import("@sparkjsdev/spark");
let spark: Promise<Spark> | null = null;

/** Whether the venue is in: none, on its way, drawn (with its points), or why it could not be read. */
export type VenueState = { state: "none" } | { state: "loading"; src: string } | { state: "drawn"; src: string; points: number } | { state: "failed"; src: string; why: string };

export class VenueSplat {
  private mesh: import("@sparkjsdev/spark").SplatMesh | null = null;
  private src = "";
  /** The middle of the file's footprint in its own x and y (its splats' bounding box): where a splat room is centred. */
  private mid: [number, number] = [0, 0];
  /** The frame the drawn file's ground was last read in, so it is read once each. */
  private landRead: string | null = null;
  private renderer: import("@sparkjsdev/spark").SparkRenderer | null = null;
  state: VenueState = { state: "none" };
  /** Called whenever the state changes (the builder's panel says when a capture is in or would not load). */
  onChange: (s: VenueState) => void = () => {};
  /** Called once a capture that came without its ground's heights is in, with the heights read off its points. */
  onLand: (src: string, land: HeightMap) => void = () => {};
  private put(s: VenueState) { this.state = s; this.onChange(s); }
  constructor(private scene: THREE.Scene, private gl: THREE.WebGLRenderer) {}

  /** Draw `venue` (or take the drawn one away when there is none). */
  async show(venue: Venue | undefined): Promise<VenueState> {
    if (!venue) { this.drop(); return this.state; }
    if (venue.src !== this.src) {
      this.drop();
      this.src = venue.src;
      this.put({ state: "loading", src: venue.src });
      try {
        const { SparkRenderer, SplatMesh } = await (spark ??= import("@sparkjsdev/spark"));
        if (!this.renderer) { this.renderer = new SparkRenderer({ renderer: this.gl }); this.scene.add(this.renderer); }
        const m = new SplatMesh({ url: venue.src });
        await m.initialized;
        if (this.src !== venue.src) { m.dispose(); return this.state; } // another venue came in while this one loaded
        this.mesh = m;
        const box = m.getBoundingBox(true);
        this.mid = [(box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2];
        this.scene.add(m);
        this.put({ state: "drawn", src: venue.src, points: m.packedSplats?.numSplats ?? 0 });
      } catch (e) {
        if (this.src === venue.src) this.put({ state: "failed", src: venue.src, why: e instanceof Error ? e.message : String(e) });
        return this.state;
      }
    }
    if (!this.mesh) return this.state;
    place(this.mesh, venue, this.mid);
    // the ground is read once per file and frame: a venue whose frame changed comes without heights, so it is read again
    const frame = venue.frame ?? "capture";
    if (!venue.land && this.landRead !== frame) { this.landRead = frame; const land = groundOf(this.mesh, frame, this.mid); if (land) this.onLand(venue.src, land); }
    return this.state;
  }

  private drop() {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.dispose(); }
    this.mesh = null; this.src = ""; this.landRead = null; this.put({ state: "none" });
  }
}

/** The venue's ground (@rustybuns/gear groundMap), stood up as `place` stands it (splat-frame.ts standUp): only the
 *  splats solid enough to be something. */
function groundOf(m: import("@sparkjsdev/spark").SplatMesh, frame: SplatFrame, mid: [number, number]): HeightMap | null {
  const xyz: number[] = [];
  m.forEachSplat((_i, c, _s, _q, opacity) => { if (opacity > 0.3) xyz.push(...standUp(frame, c.x, c.y, c.z, mid)); });
  return groundMap(xyz);
}

/** Stand the file up by its frame (splat-frame.ts), then the venue's turn; a splat room's footprint middle comes to `at`. */
function place(m: THREE.Object3D, v: Venue, mid: [number, number]) {
  const frame = v.frame ?? "capture", turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), v.yaw);
  m.quaternion.copy(turn).multiply(new THREE.Quaternion(...FRAME_TURN[frame]));
  // where the file's own origin lands: on `at` for a capture, off by the footprint's middle for a room
  const origin = new THREE.Vector3(...standUp(frame, 0, 0, 0, mid)).multiplyScalar(v.scale).applyQuaternion(turn);
  m.position.set(...v.at).add(origin);
  m.scale.setScalar(v.scale);
}
