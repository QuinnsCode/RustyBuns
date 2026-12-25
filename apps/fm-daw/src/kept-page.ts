// The pages that keep pedal boards, speaker stacks and sets on your Profile (#6741), signed in the way the front door is.
import { eqosys } from "@rustybuns/util/eqosys";
import { APP, EQOSYS, SIGN_IN_FROM } from "./account.ts";
import { keptClient } from "./kept-client.ts";
import { InstrumentsReply, PedalsReply, SetsReply, SetupsReply, StacksReply } from "./kept.ts";

/** The shared sign-in on a page that has none of its own (the one the front door and the studio keep). */
export function signIn() {
  const eq = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio" });
  return { ready: eq.ready, token: () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; } };
}

/** This page's pedal boards, speaker stacks or sets. */
export const myPedals = () => { const s = signIn(); return keptClient("pedals", PedalsReply, location.origin, s.token, s.ready); };
export const myStacks = () => { const s = signIn(); return keptClient("stacks", StacksReply, location.origin, s.token, s.ready); };
export const mySets = () => { const s = signIn(); return keptClient("sets", SetsReply, location.origin, s.token, s.ready); };
/** The instruments you kept in QDAW, with `signedIn` as below. */
export const myInstruments = () => { const s = signIn(); return { ...keptClient("instruments", InstrumentsReply, location.origin, s.token, s.ready), signedIn: () => s.token() !== null }; };
/** QDAW's saved pedalboards and amps; `signedIn` says whether a call that came back empty had an account to ask. */
export const mySetups = () => { const s = signIn(); return { ...keptClient("setups", SetupsReply, location.origin, s.token, s.ready), signedIn: () => s.token() !== null }; };
