// The page's one eqosys sign-in, for whatever needs it and wasn't handed the page's own: the session the front door and
// the studio keep. Made once, however many ask.
import { eqosys } from "@rustybuns/util/eqosys";
import { APP, EQOSYS, SIGN_IN_FROM } from "./account.ts";

let made: ReturnType<typeof eqosys> | null = null;
export const pageEqosys = () => (made ??= eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio" }));

/** When the kept sign-in is back, and its token while it is good (null: signed out). */
export function signIn() {
  const eq = pageEqosys();
  return { ready: eq.ready, token: () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; } };
}
