// QDAW's desk drawn again as its stacks change. Apart from the pump (stack-pump.ts), so the 3D studio's page plays stacks without React.
import { useSyncExternalStore } from "react";
import type { DeviceShown, StackPump } from "./stack-pump.ts";

const NONE: ReadonlyMap<string, DeviceShown> = new Map();
/** The desk drawn again when a device's sliders or its trouble change. */
export function useStacks(pump: StackPump | null): ReadonlyMap<string, DeviceShown> {
  return useSyncExternalStore((f) => pump?.subscribe(f) ?? (() => {}), () => pump?.state ?? NONE);
}
