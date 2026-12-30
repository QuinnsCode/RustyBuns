// The person you make is the person in the room: a figure (src/studio/figure.ts) wears the very body the character maker
// shows (@rustybuns/models `avatarBody`), painted, its face from the avatar and not from the name over its head.
import { afterAll, beforeAll, expect, test } from "bun:test";
import * as THREE from "three";
import { defaultAvatar } from "@rustybuns/util/avatar";
import { avatarBody } from "@rustybuns/models/human";
import { figure } from "../src/studio/figure.ts";

// a name tag is drawn on a canvas; with no page, one that draws nothing
const had = globalThis.document;
beforeAll(() => { Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => null }) } }); });
afterAll(() => { Object.assign(globalThis, { document: had }); });

test("the room's figure is the maker's, whatever its name, and a change to its face shows on both", () => {
  const skins = (o: THREE.Object3D) => { const all: THREE.SkinnedMesh[] = []; o.traverse((x) => { if (x instanceof THREE.SkinnedMesh) all.push(x); }); return all; };
  const ada = { ...defaultAvatar("Ada"), nose: "button", face: "round" }, other = { ...ada, nose: "pointy", face: "long" };
  const bodies = [ada, other].map((a) => {
    const [made, ink] = skins(avatarBody(a).root);
    for (const name of ["Ada", "Somebody else", null]) {
      const worn = skins(figure(a, name).group).filter((m) => m.geometry.getAttribute("position") === made!.geometry.getAttribute("position"));
      // the body and its ink line, in the same paint, down to the colour of each point (the eyes' too)
      expect(worn.map((m) => m.material)).toEqual([made!.material, ink!.material]);
      expect(worn[0]!.geometry.getAttribute("color").array).toEqual(made!.geometry.getAttribute("color").array);
    }
    return made!.geometry.getAttribute("position");
  });
  expect(bodies[0]!.array).not.toEqual(bodies[1]!.array);
});
