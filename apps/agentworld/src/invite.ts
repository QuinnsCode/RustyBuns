// Invites onto the land next to yours (galaxy.ts's `Galaxy.invite`): each open plot kept for invites has one address,
// the same every time, so it can be handed out. The link is `/?invite=<address>`: it never names a room (a room's
// link is its key). The page keeps the address in this browser through signing in and making a world, sends it with
// its claim, and forgets it once a plot is held.
import { check, obj, str } from "@rustybuns/util/guard";
import { bearer } from "./account.ts";
import { ADDRESS, Invite } from "./galaxy.ts";

const KEY = "agentworld:invite";
const ErrorReply = obj({ error: str(300) });

/** Take `?invite=<address>` off this page's link and keep it for the claim. Call before anything reads the link. */
export function keepInvite() {
  const url = new URL(location.href), address = url.searchParams.get("invite");
  if (address === null) return;
  if (ADDRESS.test(address)) localStorage.setItem(KEY, address);
  url.searchParams.delete("invite");
  history.replaceState(history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

/** The invite this browser is holding for its claim, or undefined. */
export const heldInvite = (): string | undefined => {
  const address = localStorage.getItem(KEY);
  return address !== null && ADDRESS.test(address) ? address : undefined;
};

/** A plot is held: the invite has done its work, or can't any more. */
export const dropInvite = () => localStorage.removeItem(KEY);

/** Make (or read again) the invite for an open plot next to yours, the one at (x, y) when it is one, and copy its
 *  link. Answers what to tell the person. */
export async function copyInvite(at?: { x: number; y: number }): Promise<{ says: string; invite: Invite | null }> {
  const res = await fetch("/api/galaxy/invite", {
    method: "POST", headers: { ...await bearer(), "content-type": "application/json" }, body: JSON.stringify(at ?? {}),
  }).catch(() => null);
  const body: unknown = res ? await res.json().catch(() => null) : null;
  const invite = res?.ok ? check(Invite, body) : null;
  if (!invite) {
    const why = check(ErrorReply, body)?.error;
    return { says: why ?? "Couldn't make an invite: try again", invite: null };
  }
  const link = `${location.origin}/?invite=${invite.address}`;
  const says = await navigator.clipboard.writeText(link).then(
    () => "Invite copied: whoever opens it builds on the open land next to yours",
    () => `Invite: ${link}`,
  );
  return { says, invite };
}
