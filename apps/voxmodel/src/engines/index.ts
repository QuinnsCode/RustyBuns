// Every engine the app knows. To add a model: write it as a VoxEngine (or reuse bridgeEngine if it can sit behind
// the same two HTTP calls) and put it in this list. The page picks it up from /api/engines on its own.
import { pacing } from "./pacing.ts";
import type { VoxEngine } from "./types.ts";
import { bridgeEngine, DEFAULT_VOXCPM_URL } from "./voxcpm.ts";

export interface EngineEnv { VOXCPM_URL?: string }

export const enginesFor = (env: EngineEnv): VoxEngine[] => [
  pacing,
  bridgeEngine("voxcpm2", "VoxCPM2", env.VOXCPM_URL || DEFAULT_VOXCPM_URL),
];
