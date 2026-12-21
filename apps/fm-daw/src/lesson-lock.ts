// Which Learn lessons are open to whom, as a newspaper does it: anyone may look inside TASTES lessons of their own
// choosing, about half the steps of each, then a card asks what they want to learn and for an email
// (src/ask-lessons.ts). Every lesson opens whole to an eqosys account the owner gave a role in OPEN_ROLES on eqosys's
// People tab (it rides in the token's `access`, as src/tiers.ts reads it). The repo is public and the count is kept in
// the browser, so this is the app's door, not a vault. A locked lesson's link goes to /learn.html?lesson=<id>, whose
// page asks who is signed in and shows the card, or sends you on to the lesson.
import { check } from "@rustybuns/util/guard";
import { peek } from "@rustybuns/util/token";
import { DoneList } from "./lessons-done.ts";
import type { Lesson } from "./paths.ts";

/** A role on the account (eqosys's People tab, app FM DAW) that opens every lesson. */
export const OPEN_ROLES: readonly string[] = ["learn", "alpha"];
/** How many lessons anyone may look inside. */
export const TASTES = 3;
export const TASTED_KEY = "qollab-studio:lessons-tasted";

type Roles = readonly string[] | null;
/** The lessons this browser has looked inside without a role, TASTES at most. */
export function tasted(store: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): string[] {
  let saved: unknown = [];
  try { saved = JSON.parse(store?.getItem(TASTED_KEY) ?? "[]"); } catch { /* not JSON: none yet */ }
  return (check(DoneList, saved) ?? []).slice(0, TASTES);
}
/** Count a look inside `id` (once each). */
export function taste(id: string, store: Pick<Storage, "getItem" | "setItem"> | undefined = globalThis.localStorage): void {
  const had = tasted(store);
  if (had.includes(id) || had.length >= TASTES) return;
  try { store?.setItem(TASTED_KEY, JSON.stringify([...had, id])); } catch { /* storage full or off: this one isn't counted */ }
}

const allOpen = (roles: Roles) => !!roles?.some((r) => OPEN_ROLES.includes(r));
/** What someone with these roles (null: signed out, or not known yet) gets of a lesson: all of it, its first half, or the card. */
export const lessonDoor = (id: string, roles: Roles, had: readonly string[] = tasted()): "open" | "taste" | "locked" =>
  allOpen(roles) ? "open" : had.includes(id) || had.length < TASTES ? "taste" : "locked";
/** Whether there is anything of this lesson for them to open. */
export const lessonOpen = (id: string, roles: Roles) => lessonDoor(id, roles) !== "locked";
/** How many of a lesson's `n` steps a look inside shows. */
export const tasteSteps = (n: number) => Math.ceil(n / 2);
/** Where a lesson's link goes for them: the lesson, or the page that says it is locked. */
export const lessonHref = (l: Lesson, roles: Roles) => (lessonOpen(l.id, roles) ? l.href : `/learn.html?lesson=${encodeURIComponent(l.id)}`);
/** The line under a path's lessons for them, or null with every lesson open. */
export function lockSay(roles: Roles): string | null {
  if (allOpen(roles)) return null;
  const left = TASTES - tasted().length;
  return left ? `Look inside any ${TASTES} lessons for free: ${left} left.` : `You have looked inside your ${TASTES} free lessons. Open any other to ask for the rest.`;
}
// lucide (ISC): lock
export const LOCK = '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>';

/** The dev server has no eqosys to sign in to, so every lesson is open there unless this key says "on" (the lock's own test). */
export const LOCK_KEY = "qollab-studio:lesson-lock";
const unlockedHere = () => !!import.meta.env?.DEV && globalThis.localStorage?.getItem(LOCK_KEY) !== "on";
let known: Roles = null, read = false;
/** The roles of whoever is on this page, as far as it knows. */
export const roles = (): Roles => (unlockedHere() ? OPEN_ROLES : known);
/** Whether the sign-in has answered, so `roles` is the last word. */
export const rolesRead = () => read || unlockedHere();
/** Read the roles off this page's sign-in once it is back from the vault; a vault or an eqosys that never answers reads as signed out. */
export async function rolesFrom(eq: { ready: Promise<void>; login(): { token: string } | null }): Promise<Roles> {
  await Promise.race([eq.ready, new Promise((r) => setTimeout(r, 8000))]);
  known = peek(eq.login()?.token ?? "")?.access ?? null;
  read = true;
  return roles();
}
let asking: Promise<Roles> | null = null;
/** The same for a page that holds no sign-in of its own (a lesson's page, the lesson card): asked once. */
export const whoHere = (): Promise<Roles> => rolesRead() ? Promise.resolve(roles()) : asking ??= (async () => {
  const [{ eqosys }, { APP, EQOSYS, SIGN_IN_FROM }] = await Promise.all([import("@rustybuns/util/eqosys"), import("./account.ts")]);
  return rolesFrom(eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio" }));
})();
