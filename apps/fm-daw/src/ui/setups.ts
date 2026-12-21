// Your own pedalboards and amps, saved by name in this browser, to put on any track (the Stack's + menu lists them).
import { useSyncExternalStore } from "react";
import { arr, check, obj, str, type Of } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { StackDevice } from "../stack.ts";

const KEY = "fm-daw.setups";
const Setup = obj({ name: str(40, { min: 1 }), device: StackDevice });
export type Setup = Of<typeof Setup>;
const Setups = arr(Setup, 1_000, { drop: true });

const read = (): Setup[] => { try { return check(Setups, parseJson(localStorage.getItem(KEY) ?? "[]")) ?? []; } catch { return []; } };
let kept: Setup[] | null = null;
const subs = new Set<() => void>();
const now = () => (kept ??= read());

/** Saves `device` under `name`, over one of its kind with that name. False when the browser wouldn't keep it. */
export function saveSetup(name: string, device: StackDevice): boolean {
  const next = [...now().filter((s) => s.name !== name || s.device.kind !== device.kind), { name, device }];
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { return false; }
  kept = next;
  for (const f of subs) f();
  return true;
}
export const useSetups = (): Setup[] => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, now);
