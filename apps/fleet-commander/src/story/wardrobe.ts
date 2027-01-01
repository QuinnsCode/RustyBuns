// The wardrobe (wardrobe.json): one uniform per rank per side, and who wears which. No DOM and no three.js, so the
// stage, `bun run scene check`, `bun run wardrobe` and the tests ask the same questions.
import { arr, bool, num, obj, oneOf, opt, rec, str, type Of } from "@rustybuns/util/guard";
import FILE from "./wardrobe.json";

const side = oneOf(["navy", "rim"]);
const colour = str(7, { re: /^#[0-9a-f]{6}$/i });
const id = str(60, { min: 1 });

/** How a person is built and what's on their head, for the figure the stage draws (crew.ts). */
const body = obj({
  /** One of `HEROES` in @rustybuns/models/human (crew.ts holds the two together). */
  build: oneOf(["leanTall", "slimUpright", "broadBurly", "compactWiry", "heavySet"]),
  /** Metres, and the build's own frame and bust where theirs differ. */
  height: opt(num(1.4, 2.2)), frame: opt(num(-1, 1)), bust: opt(num(0, 1)),
  skin: colour, hair: oneOf(["bald", "short", "curly", "long"]), hairColor: colour,
  hat: opt(oneOf(["cap", "helmet", "hood"])),
  /** Which face: the same number, the same face. */
  seed: num(0, 1e6),
  /** How they stand when they aren't walking (stances.ts). */
  stance: opt(oneOf(["attention", "imperious", "behindBack", "clasped", "fistsOnHips", "folded", "thumbInBelt", "oneHip",
    "listening", "salute", "handsTogether", "signalling", "helmetUnderArm", "braced", "openHands",
    "fistOnHeart", "thumbsInBelt", "handToChin", "datapadUnderArm", "cocky", "toolInHand"])),
  /** What marks them out across a room, and what they carry (faces.ts). */
  marks: opt(arr(oneOf(["beard", "shaggyBeard", "browScar", "burn", "soot", "grease", "glasses", "glassesUp", "goggles",
    "monocle", "circlet", "bandana", "earDefenders", "headset", "weldingMask", "braid", "wands",
    "helmetInHand", "datapad", "torch"]), 6)),
});
export type Body = Of<typeof body>;

export const wardrobeFile = obj({
  styles: obj({ navy: str(300), rim: str(300) }),
  departments: rec(obj({ word: str(40), color: colour })),
  /** An asset id that stands for whoever fills it, and who that is until the game says. */
  slots: rec(id),
  uniforms: arr(obj({
    id, side, rank: str(60), insignia: num(0, 4), kit: bool(), text: str(600),
    /** The placeholder figure: a long coat or not, its colour, and the tab or armband's. */
    coat: bool(), body: colour, mark: colour,
  }), 100),
  people: arr(obj({ id, name: str(80), side, wears: id, dept: opt(str(40)), bust: opt(bool()), body, look: str(400) }), 200),
});
export type Wardrobe = Of<typeof wardrobeFile>;
export type Uniform = Wardrobe["uniforms"][number];
export type Person = Wardrobe["people"][number];
export const wardrobe = wardrobeFile(FILE);

/** Which person fills each slot. */
export type Slots = { [slot: string]: string };

export const personOf = (w: Wardrobe, asset: string, slots: Slots = {}): Person | undefined => {
  const who = slots[asset] ?? w.slots[asset] ?? asset;
  return w.people.find((p) => p.id === who);
};
export const uniformOf = (w: Wardrobe, uniform: string): Uniform | undefined => w.uniforms.find((u) => u.id === uniform);
const deptOf = (w: Wardrobe, p: Person) => w.departments[p.dept ?? "tactical"];

/** What a person's placeholder is drawn in; none when their uniform is unknown. */
export function dressOf(w: Wardrobe, p: Person): { uniform: Uniform; body: Person["body"]; band?: string | undefined } | undefined {
  const uniform = uniformOf(w, p.wears);
  return uniform && { uniform, body: p.body, band: uniform.text.includes("{dept}") ? deptOf(w, p)?.color : undefined };
}

/** What's wrong with who wears what, one line each. */
export function faults(w: Wardrobe): string[] {
  const out: string[] = [];
  for (const p of w.people) {
    const u = uniformOf(w, p.wears);
    if (!u) out.push(`wardrobe ${p.id}.wears: there is no uniform "${p.wears}"`);
    else if (u.side !== p.side) out.push(`wardrobe ${p.id}.wears: "${u.id}" is a ${u.side} uniform and they are ${p.side}`);
    if (p.dept && !w.departments[p.dept]) out.push(`wardrobe ${p.id}.dept: there is no department "${p.dept}"`);
  }
  for (const [slot, who] of Object.entries(w.slots)) if (!w.people.some((p) => p.id === who)) out.push(`wardrobe slots.${slot}: there is no person "${who}"`);
  return out;
}

/** The Meshy prompts: a person in a uniform (their own unless named), and that uniform on a mannequin. */
export function prompts(w: Wardrobe, who: string, uniform?: string): { person: string; mannequin: string } {
  const p = personOf(w, who) ?? personOf(w, `cast.${who}`);
  if (!p) throw new Error(`no person "${who}": ${w.people.map((x) => x.id).join(", ")}`);
  const u = uniformOf(w, uniform ?? p.wears);
  if (!u) throw new Error(`no uniform "${uniform ?? p.wears}": ${w.uniforms.map((x) => x.id).join(", ")}`);
  const style = w.styles[u.side], words = u.text.replace("{dept}", deptOf(w, p)?.word ?? "");
  return {
    person: `${style}. ${p.bust ? "Bust and shoulders" : "Full body, A-pose"}. ${p.look.charAt(0).toUpperCase()}${p.look.slice(1)}, wearing the ${words}.`,
    mannequin: `${style}. Full body, A-pose. A faceless smooth grey mannequin wearing the ${words}. Uniform reference.`,
  };
}
