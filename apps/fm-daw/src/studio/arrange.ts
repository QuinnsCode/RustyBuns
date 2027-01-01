// Arranging the room by hand: right-click, Ctrl-click or hold a finger on something added (addables.ts) and it's picked,
// with a small bar over it: move, turn, lift, copy, remove. Picked, it also just drags across the floor, and a scroll
// turns it. The same on bare floor offers to add something right there. You can still walk while a thing is picked. A
// drag moves the model on this page alone, and the room gets one edit when you let go. arrange-plan.ts does the sums.
import * as THREE from "three";
import "./arrange.css";
import { icon } from "../amp/icons.ts";
import { ADDABLES, type Added } from "./addables.ts";
import { copied, nextTurn, posed, poseOf, samePose, settle, type Bounds, type Pose } from "./arrange-plan.ts";

export interface ArrangeDeps {
  canvas: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  /** The models of what's added, each with its key in userData.added. */
  group: THREE.Object3D;
  added(): readonly Added[];
  bounds(): Bounds;
  /** Null when you may change the room, else why not. */
  barred(): string | null;
  /** The room holds these now, for everyone in it. */
  change(list: Added[]): void;
  /** Take back the last thing you did here that still stands: why not, or null. */
  undo(): string | null;
  undoable(): boolean;
  /** Open the shop, the next thing going in here. */
  addAt(at: [number, number]): void;
  /** Change the place itself (build-mode.ts), or null when it isn't yours to change. */
  rebuild(): (() => void) | null;
  /** Look about by a drag, px. */
  look(dx: number, dy: number): void;
  say(text: string): void;
  /** Something was picked (the mouse is needed), or let go of; `back`: straight back to looking about. */
  onToggle(on: boolean, back: boolean): void;
}

type Hold = "floor" | "turn" | "lift" | "look";
interface Drag {
  hold: Hold; pointer: number;
  /** Where it was pressed, where it was last, and the furthest it has been from the press, px. */
  x: number; y: number; lastX: number; lastY: number; far: number;
  from: Pose | null;
  /** Picked up by a press of Move: it follows the mouse until the next press. */
  carry?: boolean;
}
/** How far a press may wander and still be a press, px. */
const PRESS_PX = 6;
/** How far off a thing or a bit of floor can be reached, metres. */
const REACH_M = 25;
const ARROWS: Partial<Record<string, readonly [number, number]>> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

export type Arrange = ReturnType<typeof mountArrange>;
export function mountArrange(d: ArrangeDeps) {
  const bar = document.createElement("div");
  bar.className = "qs-arr";
  bar.hidden = true;
  bar.setAttribute("role", "toolbar");
  document.body.append(bar);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffb000", transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
  ring.visible = false;
  d.scene.add(ring);

  let picked: string | null = null, spot: [number, number] | null = null, gone: Added | null = null, goneTimer = 0;
  /** A thing just put in the room, picked once its model is up. */
  let next: string | null = null;
  let pose: Pose | null = null, drag: Drag | null = null, tall = 1, settleTimer = 0, told = false;
  const ray = new THREE.Raycaster(), v = new THREE.Vector3(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  ray.far = REACH_M;
  const on = () => picked !== null || spot !== null;
  const thing = () => d.added().find((a) => a.key === picked);
  const model = (key: string | null) => d.group.children.find((c) => c.userData.added === key);
  function aim(x: number, y: number) {
    const r = d.canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), d.camera);
  }
  /** Where a point of the room is on the page, px, or null when it's behind you. Uses `p` up. */
  function toPage(p: THREE.Vector3): [number, number] | null {
    p.project(d.camera);
    const r = d.canvas.getBoundingClientRect();
    return p.z > 1 ? null : [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
  }
  /** The added thing under the pointer: its model, else the box round it, so a mic stand or the gap under a table is no miss. */
  function thingAt(x: number, y: number): string | null {
    aim(x, y);
    for (let o: THREE.Object3D | null = ray.intersectObjects(d.group.children, true)[0]?.object ?? null; o; o = o.parent) if (typeof o.userData.added === "string") return o.userData.added;
    let best: string | null = null, near = REACH_M;
    for (const m of d.group.children) {
      const hit = ray.ray.intersectBox(new THREE.Box3().setFromObject(m), v), far = hit ? hit.distanceTo(ray.ray.origin) : Infinity;
      if (far < near) { near = far; best = String(m.userData.added); }
    }
    return best;
  }
  /** The bare floor under the pointer, in the room and within reach. */
  function floorAt(x: number, y: number): [number, number] | null {
    aim(x, y);
    if (!ray.ray.intersectPlane(floor, v) || v.distanceTo(d.camera.position) > REACH_M) return null;
    const b = d.bounds();
    return Math.abs(v.x) < b.w / 2 && Math.abs(v.z) < b.d / 2 ? [v.x, v.z] : null;
  }

  function button(name: string, glyph: string, id: string, words = ""): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button"; b.title = name; b.dataset.arr = id;
    b.setAttribute("aria-label", name);
    b.append(icon(glyph, 20), words);
    // the page keeps the keys, so you can still walk
    b.addEventListener("pointerdown", (e) => e.preventDefault());
    return b;
  }
  const act = (name: string, glyph: string, id: string, does: () => void, words = "") => { const b = button(name, glyph, id, words); b.addEventListener("click", does); return b; };
  /** A button you press, or drag from. */
  function grip(name: string, glyph: string, hold: Hold, press: () => void) {
    const b = button(name, glyph, hold);
    b.addEventListener("pointerdown", (e) => { if (e.button === 0) { b.setPointerCapture(e.pointerId); start(e, hold); } });
    b.addEventListener("pointermove", move);
    b.addEventListener("pointerup", (e) => {
      if (drag?.pointer !== e.pointerId) return;
      if (drag.far >= PRESS_PX) return end();
      if (hold === "floor" && e.pointerType === "mouse") { drag.carry = true; return; }
      cancel();
      press();
    });
    b.addEventListener("pointercancel", cancel);
    b.addEventListener("click", (e) => { if (e.detail === 0) press(); }); // from the keyboard
    return b;
  }

  function draw() {
    const a = thing(), rebuild = spot ? d.rebuild() : null, undoes = d.undoable() ? [act("Undo (Cmd or Ctrl Z)", "undo-2", "undo", undo)] : [];
    bar.hidden = !a && !spot && !gone;
    bar.setAttribute("aria-label", a ? ADDABLES[a.id].name : spot ? "This spot" : "Removed");
    bar.replaceChildren(...(a ? [
      grip("Move: drag, or press and it follows the mouse", "move", "floor", () => d.say("Drag it across the floor")),
      grip("Turn: press for an eighth, or drag", "rotate-ccw", "turn", () => alter((p) => ({ ...p, yaw: nextTurn(p.yaw) }))),
      grip("Lift: press to raise it, or drag up and down", "arrow-up-down", "lift", () => alter((p) => ({ ...p, y: p.y + 0.25 }))),
      act("Duplicate", "copy", "copy", copy),
      act("Remove", "trash-2", "remove", remove),
      ...undoes,
    ] : spot ? [
      act("Add something here", "plus", "add", () => { const at = spot; close(false); if (at) d.addAt(at); }, "Add here"),
      ...(rebuild ? [act("Change the place", "layout-template", "rebuild", () => { close(false); rebuild(); }, "Change place")] : []),
      ...undoes,
    ] : gone ? [act("Put it back", "rotate-ccw", "undo", undo, "Undo")] : []));
  }

  function pick(key: string) {
    const was = on(), m = model(key), a = d.added().find((x) => x.key === key);
    if (!a || !m) return;
    flush();
    spot = gone = next = null;
    picked = key; pose = poseOf(a);
    const box = new THREE.Box3().setFromObject(m);
    tall = box.max.y - m.position.y;
    ring.scale.setScalar(Math.max(0.35, Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2));
    draw();
    if (!was) d.onToggle(true, false);
    if (!told) { told = true; d.say(matchMedia("(pointer: coarse)").matches ? "Drag it to move it" : "Drag it to move it. Scroll turns it"); }
  }
  /** What can be done here: the thing under the pointer is picked, or the floor gets its own two buttons. True for a thing. */
  function open(x: number, y: number): boolean {
    const no = d.barred();
    if (no) { d.say(no); return false; }
    cancel();
    const key = thingAt(x, y);
    if (key) { pick(key); return true; }
    const at = floorAt(x, y), was = on();
    if (!at) { close(true); return false; }
    flush();
    picked = pose = gone = null;
    spot = at;
    ring.scale.setScalar(0.35);
    draw();
    if (!was) d.onToggle(true, false);
    return false;
  }
  function close(back: boolean) {
    if (!on()) return;
    cancel();
    flush();
    picked = spot = pose = null;
    draw();
    frame();
    d.onToggle(false, back);
  }

  // ---- changing it: `pose` is where it's shown; the room is told once it's settled ----
  function commit() {
    clearTimeout(settleTimer); settleTimer = 0;
    const a = thing(), p = pose;
    if (!a || !p || samePose(p, poseOf(a))) return;
    const no = d.barred();
    if (no) { pose = poseOf(a); return d.say(no); }
    d.change(posed(d.added(), a.key, p));
    if (!bar.querySelector('[data-arr="undo"]')) draw(); // the first edit brings Undo
  }
  /** Tell the room now of a scroll's or a key's change still waiting. */
  function flush() { if (settleTimer) commit(); }
  /** Change how it stands; `soon`: one of a run of them, told once they stop. */
  function alter(by: (p: Pose) => Pose, soon = false) {
    if (!pose) return;
    pose = settle(by(pose), d.bounds());
    if (!soon) return commit();
    clearTimeout(settleTimer);
    settleTimer = window.setTimeout(commit, 250);
  }
  /** Do something to the thing picked, if you still may. */
  function onPicked(does: (a: Added) => void) {
    if (drag?.carry) end(); else cancel();
    flush();
    const a = thing(), no = d.barred();
    if (no) return d.say(no);
    if (a) does(a);
  }
  function copy() {
    onPicked((a) => {
      const r = copied(d.added(), a.key, `${a.id.slice(0, 20)}-${Date.now().toString(36)}`, d.bounds());
      if ("why" in r) return d.say(r.why);
      d.change(r.list);
      next = r.copy.key; // the copy is the one in hand, so another press makes a row
    });
  }
  function remove() {
    onPicked((a) => {
      d.change(d.added().filter((x) => x.key !== a.key));
      picked = pose = null;
      gone = a;
      clearTimeout(goneTimer);
      goneTimer = window.setTimeout(() => { if (gone) { gone = null; draw(); } }, 6000);
      draw();
      d.onToggle(false, false);
    });
  }
  function undo() {
    if (drag) cancel();
    flush();
    const why = d.undo(), back = gone;
    if (why) return d.say(why);
    gone = null;
    if (back && d.added().some((x) => x.key === back.key)) next = back.key;
    const a = thing();
    if (a) pose = poseOf(a);
    draw();
  }

  // ---- the pointer ----
  function start(e: { pointerId: number; clientX: number; clientY: number }, hold: Hold) {
    if (drag?.carry) end();
    flush();
    drag = { hold, pointer: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, far: 0, from: pose };
  }
  function move(e: PointerEvent) {
    if (!drag || (drag.pointer !== e.pointerId && !drag.carry)) return;
    const { from, hold } = drag, dx = e.clientX - drag.x, dy = e.clientY - drag.y, stepX = e.clientX - drag.lastX, stepY = e.clientY - drag.lastY;
    drag.far = Math.max(drag.far, Math.hypot(dx, dy));
    drag.lastX = e.clientX; drag.lastY = e.clientY;
    if (drag.far < PRESS_PX) return;
    if (hold === "look") return d.look(stepX, stepY);
    if (!from) return;
    const show = (p: Pose) => { pose = settle(p, d.bounds()); };
    if (hold === "turn") return show({ ...from, yaw: from.yaw + dx * 0.012 });
    if (hold === "lift") {
      const far = Math.max(1, Math.hypot(from.at[0] - d.camera.position.x, from.at[1] - d.camera.position.z));
      return show({ ...from, y: from.y - (dy * 2 * far * Math.tan(THREE.MathUtils.degToRad(d.camera.fov / 2))) / d.canvas.clientHeight });
    }
    // it moves by as much floor as the pointer crosses, from where it stands: wherever you grabbed it, it stays in hand
    const foot = toPage(v.set(from.at[0], 0, from.at[1]));
    if (!foot) return;
    aim(foot[0] + dx, foot[1] + dy);
    if (ray.ray.intersectPlane(floor, v) && v.distanceTo(d.camera.position) < REACH_M) show({ ...from, at: [v.x, v.z] });
  }
  /** Let go: the room is told where it ended up. */
  function end() {
    const looked = drag?.hold === "look";
    drag = null;
    if (!looked) commit();
  }
  /** Let go with nothing changed. */
  function cancel() {
    if (drag?.from && drag.hold !== "look") pose = drag.from;
    drag = null;
  }

  // ahead of the room's own listeners: while something is picked, the canvas is for arranging
  d.canvas.addEventListener("pointerdown", (e) => {
    if (!on() || e.button !== 0 || e.ctrlKey) return;
    if (drag?.carry) { e.stopImmediatePropagation(); return end(); }
    const key = thingAt(e.clientX, e.clientY);
    // a finger on bare floor still looks about, and its tap lets go (main.ts tapRoom)
    if (!key && e.pointerType === "touch") return;
    e.stopImmediatePropagation();
    if (e.pointerType === "touch") e.preventDefault(); // no mousedown after it
    d.canvas.setPointerCapture(e.pointerId);
    if (key && key !== picked) pick(key);
    start(e, key ? "floor" : "look");
  }, true);
  // a carried thing follows the mouse over anything; a drag from a button is the button's own
  document.addEventListener("pointermove", (e) => { if (drag && (drag.carry || e.target === d.canvas)) move(e); });
  d.canvas.addEventListener("pointerup", (e) => {
    if (drag?.pointer !== e.pointerId || drag.carry) return;
    if (drag.hold === "look" && drag.far < PRESS_PX) return close(true);
    end();
  });
  d.canvas.addEventListener("pointercancel", (e) => { if (drag?.pointer === e.pointerId) cancel(); });
  d.canvas.addEventListener("wheel", (e) => {
    if (!picked || drag) return;
    e.preventDefault();
    alter((p) => ({ ...p, yaw: p.yaw + e.deltaY * 0.003 }), true);
  }, { passive: false });
  document.addEventListener("keydown", (e) => {
    if (e.target instanceof Element && e.target.closest("input, textarea, select, dialog, [contenteditable]")) return;
    if (e.code === "KeyZ" && (e.metaKey || e.ctrlKey) && !e.shiftKey && d.undoable()) { e.preventDefault(); e.stopImmediatePropagation(); return undo(); }
    if (!picked) return;
    const by = ARROWS[e.code];
    if (by) {
      // along the wall nearest the way you look, so an arrow keeps to a straight line
      const turn = Math.round(new THREE.Euler().setFromQuaternion(d.camera.quaternion, "YXZ").y / (Math.PI / 2)) * (Math.PI / 2), c = Math.cos(turn), s = Math.sin(turn);
      alter((p) => ({ ...p, at: [p.at[0] + 0.1 * (by[0] * c + by[1] * s), p.at[1] + 0.1 * (by[1] * c - by[0] * s)] }), true);
    } else if (e.code === "Delete" || e.code === "Backspace") remove();
    else if (e.code === "KeyD" && (e.metaKey || e.ctrlKey)) copy();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  /** Each frame, after the camera: the model where it's held, and the bar and the ring with it. */
  function frame() {
    if (next && model(next)) pick(next);
    const a = thing(), m = model(picked);
    if (picked && !a) return close(false); // someone else took it away
    // not in hand, it stands wherever the room says
    if (a && !drag && !settleTimer) pose = poseOf(a);
    if (m && pose) { m.position.set(pose.at[0], pose.y, pose.at[1]); m.rotation.y = pose.yaw; }
    const at = pose?.at ?? spot;
    ring.visible = !!at;
    if (at) ring.position.set(at[0], 0.03, at[1]);
    if (bar.hidden) return;
    for (const b of bar.querySelectorAll<HTMLElement>("[data-arr]")) b.classList.toggle("on", b.dataset.arr === drag?.hold);
    const over = at ?? gone?.at;
    if (!over) return;
    const p = toPage(v.set(over[0]!, pose ? pose.y + tall + 0.1 : 0.6, over[1]!));
    bar.style.visibility = p ? "" : "hidden";
    if (!p) return;
    const w = bar.offsetWidth, h = bar.offsetHeight;
    bar.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - w - 8, p[0] - w / 2)))}px, ${Math.round(Math.max(76, Math.min(innerHeight - h - 100, p[1] - h - 8)))}px)`;
  }

  return {
    on, open, close, pick, frame,
    /** A finger held still: the thing under it is picked and in hand, so the same touch drags it. True: the finger is ours now. */
    hold(x: number, y: number, pointer: number): boolean {
      if (!open(x, y)) return false;
      navigator.vibrate?.(12);
      start({ pointerId: pointer, clientX: x, clientY: y }, "floor");
      return true;
    },
    /** For the harness: what's picked, the bare spot, how it stands, what's in hand, and an added thing's place on the page. */
    state: () => ({ picked, spot, pose, undo: !!gone, drag: drag?.hold ?? null }),
    onPage(key: string): [number, number] | null {
      const m = model(key);
      return m ? toPage(new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3())) : null;
    },
  };
}
