// The motion lab: every creature through every move of the studio, on the real sim and Puppet, scored on what an eye catches.
//
//   bun scripts/motion.ts                 a dozen creatures, one or more of each kind of body, through the moves that matter
//   bun scripts/motion.ts --all           every creature through every move (minutes)
//   bun scripts/motion.ts hodag yeti      just those, a line a move
//   bun scripts/motion.ts --clip run,back only those moves
//   bun scripts/motion.ts --save <file>   keep the rows as JSON; --against <file> prints what changed since
//
// A row: `into` how far one part of the body sinks into another past where it rests (of its height), and which; `under` how far
// skin goes through the floor; `slide` how far standing feet drift, of the ground covered; `pop` the hardest jerk of any joint
// (its turn's change of pace, radians a frame a frame); `still` 1 when nothing but the clock moves.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as THREE from "three";
import { arr, check, num, obj, opt, str } from "@rustybuns/util/guard";
import { rigFromWire } from "@rustybuns/rig";
import { loadGlb } from "@rustybuns/rig/model";
import { BeastRig, type Beast } from "../src/beasts.ts";
import { jointed } from "../src/knees.ts";
import { ROSTER } from "../src/roster.ts";
import { near, owners, solidOf, type Solid } from "../src/solid.ts";
import { CLIPS } from "./studio-clips.ts";
import { bonesOf, measure, pose, record } from "./studio-take.ts";

const MODELS = join(import.meta.dir, "../public/models");
const Row = obj({ id: str(60), clip: str(40), into: num(0, 99), where: str(80, { min: 0 }), at: num(0, 9999), under: num(-99, 99), low: opt(str(60, { min: 0 })), slide: num(0, 999), pop: num(0, 99), joint: str(60, { min: 0 }) });
type Row = { id: string; clip: string; into: number; where: string; at: number; under: number; low?: string; slide: number; pop: number; joint: string };

export async function beast(id: string): Promise<Beast> {
  const sheet = check(BeastRig, JSON.parse(readFileSync(join(MODELS, `${id}.rig.json`), "utf8")));
  if (!sheet) throw new Error(`${id}: its rig sidecar doesn't read`);
  const three = (a: number[]): [number, number, number] => [a[0]!, a[1]!, a[2]!];
  return jointed({ sheet, model: await loadGlb(await Bun.file(join(MODELS, `${id}.glb`)).arrayBuffer(), id), rig: rigFromWire({ ...sheet, grid: { ...sheet.grid, dims: three(sheet.grid.dims), origin: three(sheet.grid.origin) } }) });
}

const SAMPLES = 700;
/** A few hundred spots spread over the skin, each with the bones it rides, and the body they ride on as rods. */
function sampled(b: Beast) {
  const { model, rig, sheet } = b, count = rig.skinIndex.length / 4, position = new Float32Array(count * 3);
  for (const p of model.parts) { const a = p.geometry.getAttribute("position"); for (let i = 0; i < p.count; i++) { position[(p.start + i) * 3] = a.getX(i); position[(p.start + i) * 3 + 1] = a.getY(i); position[(p.start + i) * 3 + 2] = a.getZ(i); } }
  const skin = { position, skinIndex: rig.skinIndex, skinWeight: rig.skinWeight, count }, own = owners(skin), solid = solidOf(rig.joints, rig.parents, sheet, skin);
  const soft = model.parts.filter((p) => !/horn|spike|claw|tooth|teeth|fang|tusk|eye|pupil|mane|hair|whisker|flame|glow/.test((Array.isArray(p.material) ? p.material[0] : p.material)?.name ?? ""));
  const all = soft.flatMap((p) => Array.from({ length: p.count }, (_, i) => p.start + i)), step = Math.max(1, Math.floor(all.length / SAMPLES));
  const at = all.filter((_, i) => i % step === 0);
  return { skin, own, solid, at };
}

const relaxed = (s: Solid, part: number, rod: Solid["rods"][number], j: number, parents: ArrayLike<number>) =>
  // the same part, or two that share the joint they grow from: skin there always overlaps
  s.part[j] === rod.part || rod.r <= 0 || (part === 0 ? s.root[rod.to] === j || parents[rod.j] === j || rod.j === j : (s.root[j] === rod.j || s.root[j] === rod.to || (rod.part > 0 && s.root[j] === s.root[rod.to] && parents[rod.to] === s.root[rod.to])));

export function lab(b: Beast, id: string, clips = CLIPS): Row[] {
  const { skin, own, solid, at } = sampled(b), { rig, sheet } = b, J = rig.parents.length, h = sheet.height, out: Row[] = [];
  const names = sheet.names ?? [], P = new Float32Array(J * 3), M = Array.from({ length: J }, () => new THREE.Matrix4());
  const rest = (v: number, r: number) => { const rod = solid.rods[r]!; return Math.max(0, rod.r - near(skin.position[v * 3]!, skin.position[v * 3 + 1]!, skin.position[v * 3 + 2]!, rig.joints, rig.joints, rod.j * 3, rod.to * 3)[0]); };
  // which rods each spot is measured against, and how deep it already sits in each at rest
  const against = at.map((v) => solid.rods.flatMap((rod, r) => (relaxed(solid, solid.part[own[v]!]!, rod, own[v]!, rig.parents) ? [] : [{ r, was: rest(v, r) }])));
  const restInv = Array.from({ length: J }, (_, j) => new THREE.Matrix4().makeTranslation(-rig.joints[j * 3]!, -rig.joints[j * 3 + 1]!, -rig.joints[j * 3 + 2]!));
  const p = new THREE.Vector3(), q = new THREE.Vector3(), w = new THREE.Vector3();
  for (const clip of clips) {
    if (clip.draft && clip.draft.id !== id) continue;
    const m0 = ROSTER.find((x) => x.id === id); if (!m0) continue;
    const take = record(b, id, clip, false, true), me = take.pair[0], bones = bonesOf(me), grounded = clip.group !== "At the ledge";
    const row: Row = { id, clip: clip.id, into: 0, where: "", at: 0, under: 0, low: "", slide: 0, pop: 0, joint: "" };
    const last: THREE.Quaternion[] = bones.map(() => new THREE.Quaternion()), pace: number[] = bones.map(() => 0), turnWas = bones.map(() => new THREE.Vector3());
    for (let i = 0; i < take.frames; i++) {
      pose(take.me, i); me.group.updateMatrixWorld(true);
      const inner = bones[0]!.parent!, inv = inner.matrixWorld.clone().invert();
      bones.forEach((bone, j) => { M[j]!.multiplyMatrices(inv, bone.matrixWorld); p.setFromMatrixPosition(M[j]!).toArray(P, j * 3); M[j]!.multiply(restInv[j]!); });
      // every joint's turn in its own bone, and how much it changed pace since the frame before
      bones.forEach((bone, j) => {
        const d = last[j]!.clone().invert().multiply(bone.quaternion); if (d.w < 0) d.set(-d.x, -d.y, -d.z, -d.w);
        q.set(d.x, d.y, d.z).multiplyScalar(2);
        if (i > 1) { const pop = q.distanceTo(turnWas[j]!); if (pop > row.pop) { row.pop = pop; row.joint = `${names[j] ?? j}@${i}`; } }
        turnWas[j]!.copy(q); last[j]!.copy(bone.quaternion); pace[j] = 0;
      });
      if (i % 3) continue;
      at.forEach((v, n) => {
        p.set(0, 0, 0); q.fromArray(skin.position, v * 3);
        for (let k = 0; k < 4; k++) { const wt = skin.skinWeight[v * 4 + k]!; if (wt > 0) p.addScaledVector(w.copy(q).applyMatrix4(M[skin.skinIndex[v * 4 + k]!]!), wt); }
        for (const { r, was } of against[n]!) {
          const rod = solid.rods[r]!, d = rod.r - near(p.x, p.y, p.z, P, P, rod.j * 3, rod.to * 3)[0] - was;
          if (d / h > row.into) { row.into = d / h; row.at = i; row.where = `${solid.names[solid.part[own[v]!]!]} in ${solid.names[rod.part]}`; }
        }
        if (grounded) { q.copy(p).applyMatrix4(inner.matrixWorld); if (Math.hypot(q.x, q.z) < 15.5 && -q.y / me.tall > row.under) { row.under = -q.y / me.tall; row.low = `${solid.names[solid.part[own[v]!]!]}@${i}`; } }
      });
    }
    row.slide = measure(take).slide ?? 0;
    out.push(row);
    for (const x of take.pair) x.dispose();
  }
  return out;
}

const f2 = (x: number) => x.toFixed(2).padStart(5);
const line = (r: Row) => `${r.id.padEnd(20)} ${r.clip.padEnd(12)} into ${f2(r.into)} under ${f2(r.under)} slide ${f2(r.slide)} pop ${f2(r.pop)}  ${r.where || "-"}@${r.at}  low ${r.low || "-"}  ${r.joint}`;
/** One or more of each kind of body: four feet of every kind, two, wings, none, six, and a many-headed one. */
const KINDS = ["hodag", "black-shuck", "wampus-cat", "tatzelwurm", "jackalope", "agropelter", "yeti", "squonk", "thunderbird", "roc", "hydra", "hoop-snake", "mothman", "kelpie", "boitata", "nue"];
const CORE = ["idle", "walk", "run", "back", "circle", "stop", "turn", "dash", "backstep", "sidestep", "jump", "light", "heavy", "beam", "struck"];
export const IDS = readdirSync(MODELS).filter((f) => f.endsWith(".rig.json")).map((f) => f.slice(0, -9)).filter((id) => ROSTER.some((r) => r.id === id));

if (import.meta.main) {
  const args = process.argv.slice(2), take = (k: string) => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1] ?? null; };
  const only = take("--clip")?.split(","), save = take("--save"), old = take("--against"), part = take("--part"), rows: Row[] = [], every = args.indexOf("--all") >= 0 && !!args.splice(args.indexOf("--all"), 1);
  let ids = args.length ? args : every ? IDS : KINDS.filter((k) => IDS.includes(k));
  const clips = only ? CLIPS.filter((c) => only.includes(c.id)) : every || (args.length && args.length < 4) ? CLIPS : CLIPS.filter((c) => CORE.includes(c.id));
  if (part) { const [k, n] = part.split("/").map(Number); ids = ids.filter((_, i) => i % n! === k); for (const id of ids) rows.push(...lab(await beast(id), id, clips)); console.log(JSON.stringify(rows)); process.exit(0); }
  if (ids.length < 4) for (const id of ids) rows.push(...lab(await beast(id), id, clips));
  else {
    // four at a time: a whole herd is a few minutes on one core
    const parts = await Promise.all([0, 1, 2, 3].map(async (k) => {
      const run = Bun.spawn(["bun", import.meta.path, ...args, ...(every ? ["--all"] : []), "--clip", clips.map((c) => c.id).join(","), "--part", `${k}/4`], { stdout: "pipe", stderr: "inherit" });
      const text = await new Response(run.stdout).text(), got = text.trim() ? check(arr(Row, 10000), JSON.parse(text)) : null;
      if (!got) throw new Error(`part ${k} gave no rows that read: ${text.slice(0, 300)}`);
      return got;
    }));
    rows.push(...parts.flat());
  }
  const before = old && existsSync(old) ? check(arr(Row, 10000), JSON.parse(readFileSync(old, "utf8"))) : null;
  if (save) writeFileSync(save, JSON.stringify(rows));
  if (ids.length < 4) for (const r of rows) console.log(line(r));
  const mean = (rs: Row[], k: "into" | "under" | "slide" | "pop") => rs.reduce((a, r) => a + r[k], 0) / (rs.length || 1);
  const say = (name: string, rs: Row[]) => console.log(`${name.padEnd(14)} into ${mean(rs, "into").toFixed(3)} under ${mean(rs, "under").toFixed(3)} slide ${mean(rs, "slide").toFixed(3)} pop ${mean(rs, "pop").toFixed(3)}`);
  if (ids.length >= 4) for (const k of ["into", "under", "slide", "pop"] as const) { console.log(`\nworst ${k}`); for (const r of [...rows].sort((a, b) => b[k] - a[k]).slice(0, 14)) console.log(line(r)); }
  console.log("");
  for (const c of clips) say(c.id, rows.filter((r) => r.clip === c.id));
  say("ALL", rows);
  if (before) say("ALL before", before.filter((r) => rows.some((x) => x.id === r.id && x.clip === r.clip)));
}
