// The pages that keep pedal boards, speaker stacks and sets on your Profile (#6741), signed in the way the front door is.
import { keptClient } from "./kept-client.ts";
import { InstrumentsReply, PedalsReply, SetsReply, SetupsReply, StacksReply } from "./kept.ts";
import { signIn } from "./sign-in.ts";

/** This page's pedal boards, speaker stacks or sets. */
export const myPedals = () => { const s = signIn(); return keptClient("pedals", PedalsReply, location.origin, s.token, s.ready); };
export const myStacks = () => { const s = signIn(); return keptClient("stacks", StacksReply, location.origin, s.token, s.ready); };
export const mySets = () => { const s = signIn(); return keptClient("sets", SetsReply, location.origin, s.token, s.ready); };
/** The instruments you kept in QDAW, with `signedIn` as below. */
export const myInstruments = () => { const s = signIn(); return { ...keptClient("instruments", InstrumentsReply, location.origin, s.token, s.ready), signedIn: () => s.token() !== null }; };
/** QDAW's saved pedalboards and amps; `signedIn` says whether a call that came back empty had an account to ask. */
export const mySetups = () => { const s = signIn(); return { ...keptClient("setups", SetupsReply, location.origin, s.token, s.ready), signedIn: () => s.token() !== null }; };
