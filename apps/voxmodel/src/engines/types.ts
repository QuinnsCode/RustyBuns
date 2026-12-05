// What every voice engine is to the rest of the app. The page only ever sees EngineInfo and audio bytes, so
// swapping VoxCPM2 for another model (or running several side by side) never touches the editor.
import type { EngineInfo } from "../wire.ts";

export interface Audio { bytes: Uint8Array<ArrayBuffer>; type: string }

export interface VoxEngine {
  /** Short and stable: it's saved with every take ("pacing", "voxcpm2"). */
  readonly id: string;
  readonly label: string;
  /** Whether it can render right now, why not, and its voices. Must answer fast and never throw. */
  info(): Promise<EngineInfo>;
  /** The text spoken in that voice. Throws an EngineError with a sentence a person can act on. */
  render(text: string, voice: string, signal?: AbortSignal): Promise<Audio>;
}

/** A failure to show the person as it is: "the bridge isn't running", not a stack trace. */
export class EngineError extends Error {
  constructor(message: string, readonly status = 502) { super(message); }
}
