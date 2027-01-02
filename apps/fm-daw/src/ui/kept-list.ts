// A list you keep by name: in this browser, and signed in, on your account too (src/kept.ts), so it's on your other
// computers. The newer of two with one name is the one you see. Pedalboards and amps (setups.ts) and instruments
// (my-instruments.ts) are each one of these.
import { useSyncExternalStore } from "react";
import { arr, check, type Guard } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import type { Item } from "../kept.ts";

/** `at`: when it was saved, 0 for one kept before that was noted. */
interface Named { name: string; at: number }
/** The account's side (src/kept-page.ts). */
interface Account<B> {
  list(): Promise<Item<B>[] | null>; keep(i: Item<B>): Promise<Item<B>[] | null>; bin(id: string): Promise<Item<B>[] | null>;
  /** Whether a call that came back empty had an account to ask. */
  signedIn(): boolean;
}

export function keptList<T extends Named, B>(o: {
  /** Where this browser keeps it, and the most it reads back. */
  key: string; max: number; one: Guard<T>;
  account(): Account<B>;
  same(a: T, b: T): boolean;
  /** Its id on the account: from its whole name, so two long names, or two with no Latin letters, never land on each other. */
  id(x: T): Promise<string>;
  body(x: T): B; from(i: Item<B>): T;
}) {
  const All = arr(o.one, o.max, { drop: true });
  const read = (): T[] => { try { return check(All, parseJson(localStorage.getItem(o.key) ?? "[]")) ?? []; } catch { return []; } };
  let here: T[] | null = null, account: T[] = [], shown: T[] | null = null, asked = false;
  const subs = new Set<() => void>();
  const local = () => (here ??= read());
  const now = () => {
    if (shown) return shown;
    const mine = local().filter((s) => !account.some((a) => o.same(a, s) && a.at >= s.at));
    return (shown = [...mine, ...account.filter((a) => !mine.some((s) => o.same(a, s)))]);
  };
  const changed = () => { shown = null; for (const f of subs) f(); };
  function keepHere(next: T[]): boolean {
    try { localStorage.setItem(o.key, JSON.stringify(next)); } catch { return false; }
    here = next;
    return true;
  }
  let client: Account<B> | null = null;
  const mine = () => (client ??= o.account());
  const take = (l: Item<B>[] | null) => { if (l) { account = l.map(o.from); changed(); } return !!l; };

  const watch = (f: () => void) => {
    subs.add(f);
    if (!asked) { asked = true; void mine().list().then(take); }
    return () => { subs.delete(f); };
  };
  return {
    /** The list as it is now, and `f` called when it changes (the account's half comes a moment after the first ask). */
    now, watch,
    /** Saves `x` over the one it is the `same` as, and says where it went. */
    async save(x: T): Promise<string> {
      const kept = keepHere([...local().filter((s) => !o.same(s, x)), x]);
      if (kept) changed();
      if (take(await mine().keep({ id: await o.id(x), name: x.name, at: x.at, body: o.body(x) }))) return `Saved as ${x.name}, on your account`;
      if (!kept) return "This browser wouldn't keep it";
      return mine().signedIn() ? `Saved as ${x.name}, in this browser only. Your account didn't take it: it may be full or this one too big` : `Saved as ${x.name}, in this browser`;
    },
    /** Takes a saved one off this browser and your account, and says so. */
    async forget(x: T): Promise<string> {
      keepHere(local().filter((s) => !o.same(s, x)));
      changed();
      const gone = take(await mine().bin(await o.id(x)));
      return gone || !mine().signedIn() ? `${x.name} isn't saved any more` : `${x.name} is off this browser. Your account didn't answer, so it's still there`;
    },
    /** The one with this id on your account, or null when it isn't there or you're signed out. */
    async onAccount(id: string): Promise<T | null> {
      const l = await mine().list();
      take(l);
      const i = l?.find((x) => x.id === id);
      return i ? o.from(i) : null;
    },
    use: (): T[] => useSyncExternalStore(watch, now),
  };
}
