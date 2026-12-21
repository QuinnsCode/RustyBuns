// A Video screen in the room (#7569): a YouTube video or a video file, at the same second for everyone in it. What it
// plays is the room's (`Added.video`, through the `added` edit): the video, the room's clock when its second 0 was on,
// and where it stopped when paused, so a late arrival works out the second from the clock and seeks there.
// YouTube can't be a WebGL texture (its frames are another site's), so its player's frame is laid over the screen with
// three.js's CSS3DRenderer, on the room's camera, and hidden when the screen faces away, is out of view or something
// stands between. A video file plays as a VideoTexture on the screen itself. The sound is the player's own, its volume
// falling off with your distance from the screen; nothing sounds before your first press or key (the browser's rule,
// and ours: a file plays muted until then, YouTube waits).
import * as THREE from "three";
import { CSS3DObject, CSS3DRenderer } from "three/examples/jsm/renderers/CSS3DRenderer.js";
import { icon } from "../amp/icons.ts";
import { DRIFT_S, SETTLE_MS } from "../dj/room-tube.ts";
import { TubeDeck, videoId } from "../dj/youtube.ts";
import { ADDABLES, type Added, type ScreenVideo } from "./addables.ts";
import { VIDEO_FACE, VIDEO_SIZE } from "./added-3d.ts";

export type VideoSource = { kind: "tube"; id: string } | { kind: "file"; url: string };

/** What someone pasted for a screen: a YouTube link or id, or a video file's address (https, or this site's own path), else null. */
export function sourceOf(text: string): VideoSource | null {
  const id = videoId(text);
  if (id) return { kind: "tube", id };
  const t = text.trim();
  return /^(https:\/\/[^\s"'<>]+|\/(?!\/)[^\s"'<>]*)\.(mp4|webm|m4v|mov)(\?[^\s"'<>]*)?$/i.test(t) ? { kind: "file", url: t } : null;
}

/** Where a screen's video is at `now` on the room's clock (ms), seconds; a file of `len` seconds loops. */
export function videoAt(v: ScreenVideo, now: number, len = 0): number {
  const t = v.paused ?? Math.max(0, (now - v.from) / 1000);
  return len > 0 ? t % len : t;
}

/** Play or pause at `now`: paused keeps the spot; played again, its start moves so it carries on from there. */
export const toggled = (v: ScreenVideo, now: number): ScreenVideo =>
  v.paused === undefined ? { src: v.src, from: v.from, paused: videoAt(v, now) } : { src: v.src, from: Math.round(now - v.paused * 1000) };

/** How loud (0 to 100) a screen plays for someone `d` metres from it: full within 3 m, gone at 20. */
export const volumeAt = (d: number): number => Math.round(100 * Math.min(1, Math.max(0, (20 - d) / 17)));

/** The YouTube frame's width, px, scaled down to the screen's metres. */
const PX = 640;
/** How often (frames) a YouTube screen checks whether something stands in front of it. */
const LOOK_EVERY = 8;

interface Shown {
  key: string;
  v: ScreenVideo;
  source: VideoSource;
  middle: THREE.Vector3;
  normal: THREE.Vector3;
  w: number;
  file?: HTMLVideoElement;
  deck?: TubeDeck;
  css?: CSS3DObject;
  seekAt: number;
  askedAt: number;
  failed: string | null;
  seen: boolean;
}

/** Every video screen's player in the room, kept on what the room says it plays. */
export class VideoScreens {
  private shown = new Map<string, Shown>();
  private css = new CSS3DRenderer();
  private cssScene = new THREE.Scene();
  private ray = new THREE.Raycaster();
  private frustum = new THREE.Frustum();
  private look = new THREE.Matrix4();
  private frames = 0;

  constructor(canvas: HTMLElement, private scene: THREE.Scene) {
    const d = this.css.domElement;
    d.setAttribute("aria-hidden", "true");
    d.style.cssText = "position:fixed;inset:0;pointer-events:none;overflow:hidden";
    canvas.after(d);
  }

  resize(w: number, h: number) { this.css.setSize(w, h); }

  /** What's added to the room changed (`group` is its fresh drawing): players come and go, a file's lands on its new screen. */
  sync(list: readonly Added[], group: THREE.Group) {
    const want = new Map(list.flatMap((a) => (ADDABLES[a.id].video && a.video ? [[a.key, a] as const] : [])));
    for (const [k, s] of this.shown) if (want.get(k)?.video?.src !== s.v.src) this.drop(k);
    for (const a of want.values()) {
      const v = a.video, size = ADDABLES[a.id].video;
      if (!v || !size) continue;
      let s = this.shown.get(a.key);
      if (!s) {
        const source = sourceOf(v.src);
        if (!source) continue;
        s = this.make(a.key, v, source, VIDEO_SIZE[size].w, VIDEO_SIZE[size].h);
      }
      s.v = v;
      const y = VIDEO_SIZE[size].y + (a.y ?? 0);
      s.normal.set(Math.sin(a.yaw), 0, Math.cos(a.yaw));
      s.middle.set(a.at[0], y, a.at[1]).addScaledVector(s.normal, 0.04);
      if (s.css) { s.css.position.copy(s.middle); s.css.rotation.set(0, a.yaw, 0); }
      // the screen's picture: the file's frames, or black under YouTube's frame
      const face = group.children.find((c) => c.userData.added === a.key)?.getObjectByName(VIDEO_FACE);
      if (face instanceof THREE.Mesh && face.material instanceof THREE.MeshBasicMaterial) {
        face.material.map?.dispose();
        face.material.map = s.file ? videoTexture(s.file) : null;
        face.material.color.set(s.file ? "#ffffff" : "#000000");
        face.material.needsUpdate = true;
      }
    }
  }

  /** Each frame: every player to the room's second (`now`, its clock, ms) and as loud as you are near; YouTube's frame shown only when you'd see the screen. */
  frame(now: number, camera: THREE.Camera, wall = performance.now()) {
    if (!this.shown.size) return;
    const mayPlay = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    const looking = ++this.frames % LOOK_EVERY === 0;
    if (looking) this.frustum.setFromProjectionMatrix(this.look.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const s of this.shown.values()) {
      const d = camera.position.distanceTo(s.middle), volume = volumeAt(d), playing = s.v.paused === undefined;
      if (s.file) {
        const vid = s.file, len = Number.isFinite(vid.duration) ? vid.duration : 0, want = videoAt(s.v, now, len);
        vid.muted = !mayPlay || volume === 0;
        vid.volume = volume / 100;
        if (vid.readyState >= 1) {
          const off = Math.abs(vid.currentTime - want), drift = len > 0 ? Math.min(off, len - off) : off;
          if (drift > (playing ? DRIFT_S : 0.05) && wall - s.seekAt > 1000) { vid.currentTime = want; s.seekAt = wall; }
        }
        if (playing && vid.paused && wall - s.askedAt > 1000) { s.askedAt = wall; vid.play().catch(() => {}); }
        if (!playing && !vid.paused) vid.pause();
        continue;
      }
      const deck = s.deck, host = s.css?.element;
      if (!deck || !host) continue;
      if (looking) s.seen = this.sees(s, camera, d);
      host.style.visibility = s.seen ? "visible" : "hidden";
      if (s.failed || !deck.isReady()) continue;
      if (deck.failed) { s.failed = deck.failed; deck.pause(); continue; }
      deck.follow(1, volume);
      const want = videoAt(s.v, now), drift = Math.abs(deck.pos() - want);
      if (drift > (playing && deck.moving ? DRIFT_S : 0.05) && wall - s.seekAt >= SETTLE_MS) { deck.seek(playing ? want + 0.25 : want); s.seekAt = wall; }
      if (playing && !deck.moving && mayPlay && wall - s.askedAt > SETTLE_MS) { deck.play(); s.askedAt = wall; }
      if (!playing && deck.isPlaying()) deck.pause();
    }
  }

  /** After the room is drawn: YouTube's frames over their screens. */
  render(camera: THREE.Camera) { if (this.cssScene.children.length) this.css.render(this.cssScene, camera); }

  /** What to tell you, or null: a screen can't play, or a press is needed before YouTube may sound. */
  note(): string | null {
    const mayPlay = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    for (const s of this.shown.values()) {
      if (s.failed) return `The video screen can't play it: ${s.failed}`;
      if (s.deck && !mayPlay && s.v.paused === undefined) return "Press anywhere to watch the video screen (YouTube)";
    }
    return null;
  }

  /** Each screen's player, for the harness: what it plays, the room's second for it and the player's, and whether it's showing. */
  state(now: number) {
    return [...this.shown.values()].map((s) => {
      const len = s.file && Number.isFinite(s.file.duration) ? s.file.duration : 0;
      return {
        key: s.key, kind: s.source.kind, src: s.v.src, playing: s.v.paused === undefined,
        want: +videoAt(s.v, now, len).toFixed(2), pos: +(s.file ? s.file.currentTime : s.deck?.pos() ?? 0).toFixed(2),
        moving: s.file ? !s.file.paused : !!s.deck?.moving, muted: s.file ? s.file.muted : null, seen: s.file ? true : s.seen, failed: s.failed,
      };
    });
  }

  /** Whether you'd see a YouTube screen from the camera, `d` metres off: its front toward you, in view, nothing in between. */
  private sees(s: Shown, camera: THREE.Camera, d: number): boolean {
    const toCam = camera.position.clone().sub(s.middle);
    if (toCam.dot(s.normal) <= 0 || d > 40) return false;
    if (!this.frustum.intersectsSphere(new THREE.Sphere(s.middle, s.w / 2))) return false;
    this.ray.set(camera.position, toCam.negate().normalize());
    this.ray.far = Math.max(0, d - 0.2);
    this.ray.camera = camera;
    return !this.ray.intersectObjects(this.scene.children, true).some((h) => shows(h.object));
  }

  private make(key: string, v: ScreenVideo, source: VideoSource, w: number, h: number): Shown {
    const s: Shown = { key, v, source, middle: new THREE.Vector3(), normal: new THREE.Vector3(0, 0, 1), w, seekAt: -Infinity, askedAt: -Infinity, failed: null, seen: false };
    if (source.kind === "file") {
      const vid = document.createElement("video");
      vid.crossOrigin = "anonymous";
      vid.muted = true; vid.loop = true; vid.playsInline = true; vid.preload = "auto";
      vid.addEventListener("error", () => { s.failed = "the video file didn't load"; });
      vid.src = source.url;
      s.file = vid;
    } else {
      const host = document.createElement("div");
      host.style.cssText = `width:${PX}px;height:${Math.round(PX * h / w)}px;background:#000;pointer-events:none;visibility:hidden`;
      const css = new CSS3DObject(host);
      css.scale.setScalar(w / PX);
      this.cssScene.add(css);
      s.css = css;
      s.deck = new TubeDeck(source.id, host);
      s.deck.ready.catch((e: unknown) => { s.failed = e instanceof Error ? e.message : "YouTube's player didn't load"; });
    }
    this.shown.set(key, s);
    return s;
  }

  private drop(key: string) {
    const s = this.shown.get(key);
    if (!s) return;
    s.deck?.destroy();
    if (s.css) { this.cssScene.remove(s.css); s.css.element.remove(); }
    if (s.file) { s.file.pause(); s.file.removeAttribute("src"); s.file.load(); }
    this.shown.delete(key);
  }
}

function videoTexture(el: HTMLVideoElement): THREE.VideoTexture {
  const t = new THREE.VideoTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Whether an object is drawn: it and every parent visible. */
function shows(o: THREE.Object3D | null): boolean {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}

export interface VideoPanelDeps {
  /** A screen's video now, if it has one. */
  video(key: string): ScreenVideo | undefined;
  /** Put a pasted link on a screen: null when it went on, else why not. */
  set(key: string, text: string): string | null;
  /** Play or pause a screen's video: null when done, else why not. */
  toggle(key: string): string | null;
  /** The panel opened or shut (the room lets go of the mouse while it's up). */
  onToggle?(open: boolean): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/** A click on a video screen: paste a link for it, and play or pause it, for everyone in the room. */
export function mountVideoPanel(d: VideoPanelDeps) {
  const panel = el("div", "qs-add qs-video"); panel.id = "qs-video"; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Video screen");
  const head = el("div", "qs-add-head");
  const close = el("button", "qs-add-close"); close.type = "button"; close.setAttribute("aria-label", "Close"); close.append(icon("x"));
  head.append(el("h2", undefined, "Video screen"), close);
  const form = el("form", "qs-video-form");
  const link = el("input"); link.type = "text"; link.name = "link"; link.autocomplete = "off"; link.spellcheck = false;
  link.placeholder = "YouTube link, or a video file's address"; link.setAttribute("aria-label", "YouTube link, or a video file's address");
  const show = el("button", "qs-video-show"); show.type = "submit"; show.append(icon("monitor-play"), el("span", undefined, "Show it"));
  form.append(link, show);
  const play = el("button", "qs-video-play"); play.type = "button";
  const said = el("p", "qs-add-said"); said.setAttribute("aria-live", "polite");
  panel.append(head, form, play, said);
  document.body.append(panel);

  let key: string | null = null;
  const tell = (why: string | null, done: string) => { said.textContent = why ?? done; said.classList.toggle("bad", !!why); draw(); };
  function draw() {
    const v = key ? d.video(key) : undefined;
    play.hidden = !v;
    const on = v?.paused === undefined;
    play.replaceChildren(icon(on ? "pause" : "play"), el("span", undefined, on ? "Pause for everyone" : "Play for everyone"));
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); if (key) tell(d.set(key, link.value), "It's on the screen for everyone"); });
  play.addEventListener("click", () => { if (key) tell(d.toggle(key), ""); });
  function shut() { if (panel.hidden) return; panel.hidden = true; key = null; d.onToggle?.(false); }
  close.addEventListener("click", shut);
  panel.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") shut(); });

  return {
    open(k: string) {
      key = k; said.textContent = ""; link.value = "";
      const was = panel.hidden;
      panel.hidden = false; draw();
      if (was) d.onToggle?.(true);
      link.focus();
    },
    close: shut,
    isOpen: () => !panel.hidden,
    /** The screen's video changed (someone else played or paused it): the button follows. */
    refresh: () => { if (!panel.hidden) draw(); },
  };
}
