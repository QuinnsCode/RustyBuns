// Your own pedalboards and amps, saved by name, to put on any track (the Stack's + menu lists them): kept in this browser,
// and signed in, on your Profile too (src/kept.ts `setups`), so they're there on your other computers and in the Green Room.
import { useSyncExternalStore } from "react";
import { arr, check, num, obj, str, type Of } from "@rustybuns/util/guard";
import { sha256 } from "@rustybuns/util/bytes";
import { parseJson } from "@rustybuns/util/http";
import { mySetups } from "../kept-page.ts";
import { StackDevice } from "../stack.ts";

const KEY = "fm-daw.setups";
/** `at`: when it was saved (0 for one kept before that was noted). The newer of two with one name is the one you see. */
const Setup = obj({ name: str(40, { min: 1 }), at: num(0, 8.64e15, 0), device: StackDevice });
export type Setup = Of<typeof Setup>;
const Setups = arr(Setup, 1_000, { drop: true });

const read = (): Setup[] => { try { return check(Setups, parseJson(localStorage.getItem(KEY) ?? "[]")) ?? []; } catch { return []; } };
let here: Setup[] | null = null, account: Setup[] = [], shown: Setup[] | null = null;
const subs = new Set<() => void>();
const local = () => (here ??= read());
const same = (a: Setup, b: Setup) => a.name === b.name && a.device.kind === b.device.kind;
const both = (): Setup[] => {
  const mine = local().filter((s) => !account.some((a) => same(a, s) && a.at >= s.at));
  return [...mine, ...account.filter((a) => !mine.some((s) => same(a, s)))];
};
const now = () => (shown ??= both());
const changed = () => { shown = null; for (const f of subs) f(); };
function keepHere(next: Setup[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { return false; }
  here = next;
  return true;
}

let client: ReturnType<typeof mySetups> | null = null;
const mine = () => (client ??= mySetups());
type Listed = Awaited<ReturnType<ReturnType<typeof mySetups>["list"]>>;
const take = (l: Listed) => { if (l) { account = l.map((i) => ({ name: i.name.slice(0, 40), at: i.at, device: i.body })); changed(); } return !!l; };
/** Its id on the account: from its whole name, so two long names, or two with no Latin letters, never land on each other. */
const idOf = async (kind: StackDevice["kind"], name: string) => `${kind}-${(await sha256(name)).slice(0, 16)}`;

/** Saves `device` under `name`, over one of its kind with that name, and says where it went. */
export async function saveSetup(name: string, device: StackDevice): Promise<string> {
  const s: Setup = { name, at: Date.now(), device }, kept = keepHere([...local().filter((x) => !same(x, s)), s]);
  if (kept) changed();
  const id = await idOf(device.kind, name), onAccount = take(await mine().keep({ id, name, at: s.at, body: device }));
  if (onAccount) return `Saved as ${name}, on your account`;
  if (!kept) return "This browser wouldn't keep it";
  return mine().signedIn() ? `Saved as ${name}, in this browser only. Your account didn't take it: it may be full or the setup too big` : `Saved as ${name}, in this browser`;
}
/** Takes a saved one off this browser and your account, and says so. */
export async function forgetSetup(name: string, kind: StackDevice["kind"]): Promise<string> {
  keepHere(local().filter((x) => x.name !== name || x.device.kind !== kind));
  changed();
  const gone = take(await mine().bin(await idOf(kind, name)));
  return gone || !mine().signedIn() ? `${name} isn't saved any more` : `${name} is off this browser. Your account didn't answer, so it's still there`;
}
/** The setup with this id on your account (`/desk?setup=<id>`, from the Green Room), or null when it isn't there or you're signed out. */
export async function accountSetup(id: string): Promise<Setup | null> {
  const l = await mine().list();
  take(l);
  const i = l?.find((x) => x.id === id);
  return i ? { name: i.name.slice(0, 40), at: i.at, device: i.body } : null;
}

let asked = false;
export const useSetups = (): Setup[] => useSyncExternalStore((f) => {
  subs.add(f);
  if (!asked) { asked = true; void mine().list().then(take); }
  return () => { subs.delete(f); };
}, now);
