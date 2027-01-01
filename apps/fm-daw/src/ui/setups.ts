// Your own pedalboards and amps, saved by name, to put on any track (the Stack's + menu lists them): kept in this browser,
// and signed in, on your Profile too (src/kept.ts `setups`), so they're there on your other computers and in the Green Room.
import { num, obj, str, type Of } from "@rustybuns/util/guard";
import { sha256 } from "@rustybuns/util/bytes";
import { mySetups } from "../kept-page.ts";
import { StackDevice } from "../stack.ts";
import { keptList } from "./kept-list.ts";

const Setup = obj({ name: str(40, { min: 1 }), at: num(0, 8.64e15, 0), device: StackDevice });
export type Setup = Of<typeof Setup>;

const setups = keptList<Setup, StackDevice>({
  key: "fm-daw.setups", max: 1_000, one: Setup, account: mySetups,
  same: (a, b) => a.name === b.name && a.device.kind === b.device.kind,
  id: async (s) => `${s.device.kind}-${(await sha256(s.name)).slice(0, 16)}`,
  body: (s) => s.device,
  from: (i) => ({ name: i.name.slice(0, 40), at: i.at, device: i.body }),
});

/** Saves `device` under `name`, over one of its kind with that name, and says where it went. */
export const saveSetup = (name: string, device: StackDevice) => setups.save({ name, at: Date.now(), device });
export const forgetSetup = (s: Setup) => setups.forget(s);
/** The setup with this id on your account (`/desk?setup=<id>`, from the Green Room), or null when it isn't there or you're signed out. */
export const accountSetup = setups.onAccount;
export const useSetups = setups.use;
/** The same list outside React: what it holds now, and when it changes (the 3D studio's Add). */
export const setupsNow = setups.now, watchSetups = setups.watch;
