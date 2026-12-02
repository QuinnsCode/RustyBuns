// A page's side of pedal boards, speaker stacks and sets on your Profile (#6741): signed in, list, keep and bin through
// the Worker (src/kept-store.ts); signed out, nothing is sent and every call answers "no account". `ready` is awaited first,
// so a page that has only just started still finds its kept sign-in.
import { getJson } from "@rustybuns/util/http";
import type { Guard } from "@rustybuns/util/guard";
import type { Item, Kind } from "./kept.ts";

export function keptClient<B>(kind: Kind, reply: Guard<Item<B>[]>, origin: string, token: () => string | null, ready: Promise<unknown> = Promise.resolve()) {
  const at = (t: string, id?: string) => `${origin}/${kind}?token=${encodeURIComponent(t)}${id === undefined ? "" : `&id=${encodeURIComponent(id)}`}`;
  const call = async (init: RequestInit | null, id?: string): Promise<Item<B>[] | null> => {
    await ready;
    const t = token();
    return t ? getJson(at(t, id), reply, init ?? undefined).catch(() => null) : null;
  };
  return {
    /** Yours, or null when signed out or the account didn't answer. */
    list: () => call(null),
    /** Keep `item` (new, or in place of the one with its id): the list as it now is, or null. */
    keep: (item: Item<B>) => call({ method: "PUT", body: JSON.stringify(item) }),
    bin: (id: string) => call({ method: "DELETE" }, id),
  };
}
