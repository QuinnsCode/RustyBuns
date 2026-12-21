// Which Learn lessons are open to whom. The first lesson of each Learn path is free to everyone; the rest open to an
// eqosys account the owner gave a role in OPEN_ROLES on eqosys's People tab (it rides in the token's `access`, as
// src/tiers.ts reads it). The repo is public, so this is the app's door, not a vault. A locked lesson's link goes to
// /learn.html?lesson=<id>, whose page asks who is signed in and shows the lock, or sends you on to the lesson.
import { peek } from "@rustybuns/util/token";
import { LEARN_PATHS, type Lesson, pathLessons } from "./paths.ts";

/** A role on the account (eqosys's People tab, app FM DAW) that opens every lesson. */
export const OPEN_ROLES: readonly string[] = ["learn", "alpha"];
/** The free lessons: each path's first, in LEARN_PATHS order. */
export const FREE_LESSONS: readonly string[] = LEARN_PATHS.flatMap((p) => pathLessons(p).slice(0, 1).map((l) => l.id));

/** Whether this lesson is open to an account with these roles (null: signed out, or not known yet). */
export const lessonOpen = (id: string, roles: readonly string[] | null) => FREE_LESSONS.includes(id) || !!roles?.some((r) => OPEN_ROLES.includes(r));
/** Where a lesson's link goes for them: the lesson, or the page that says it is locked. */
export const lessonHref = (l: Lesson, roles: readonly string[] | null) => (lessonOpen(l.id, roles) ? l.href : `/learn.html?lesson=${encodeURIComponent(l.id)}`);
export const LOCKED_SAY = "The first lesson of each path is free. The rest are locked for now.";
// lucide (ISC): lock
export const LOCK = '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>';

/** The dev server has no eqosys to sign in to, so every lesson is open there unless this key says "on" (the lock's own test). */
export const LOCK_KEY = "qollab-studio:lesson-lock";
const unlockedHere = () => !!import.meta.env?.DEV && globalThis.localStorage?.getItem(LOCK_KEY) !== "on";
let known: readonly string[] | null = null;
/** The roles of whoever is on this page, as far as it knows. */
export const roles = (): readonly string[] | null => (unlockedHere() ? OPEN_ROLES : known);
/** Read the roles off this page's sign-in once it is back from the vault; a vault or an eqosys that never answers reads as signed out. */
export async function rolesFrom(eq: { ready: Promise<void>; login(): { token: string } | null }): Promise<readonly string[] | null> {
  await Promise.race([eq.ready, new Promise((r) => setTimeout(r, 8000))]);
  known = peek(eq.login()?.token ?? "")?.access ?? null;
  return roles();
}
