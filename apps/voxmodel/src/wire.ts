// The shapes that cross the wire, one guard each, imported by the Worker and the page alike.
import { arr, bool, check, num, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";

/** The longest text one render takes: a few sentences, about a minute of speech. */
export const MAX_RENDER_CHARS = 1500;

/** One block of a script, as the friend's JSON already has it. v1 keeps these three fields and drops any others. */
export const Segment = obj({ text: str(8000), pauseAfter: num(0, 600, 0), tone: opt(str(60)) });
export type Segment = Of<typeof Segment>;

/** A script file: a bare array of segments, or `{ segments: [...] }`. */
export const ScriptArray = arr(Segment, 1000);
export const ScriptObject = obj({ segments: arr(Segment, 1000) });

export const Voice = obj({ id: str(80), label: str(120) });
export type Voice = Of<typeof Voice>;

/** What /api/engines says about one engine. */
export const EngineInfo = obj({ id: str(40), label: str(80), ready: bool(), why: opt(str(400)), voices: arr(Voice, 100) });
export type EngineInfo = Of<typeof EngineInfo>;

export const EngineList = obj({ engines: arr(EngineInfo, 20) });
export type EngineList = Of<typeof EngineList>;

/** POST /api/render. The answer is the audio itself, or an ErrorReply. */
export const RenderRequest = obj({ engine: str(40, { min: 1 }), voice: str(80), text: str(MAX_RENDER_CHARS, { min: 1 }) });
export type RenderRequest = Of<typeof RenderRequest>;

export const ErrorReply = obj({ error: str(400) });
export type ErrorReply = Of<typeof ErrorReply>;

export type Shape = "array" | "object";

/** A script file in either shape, or null when it's neither. */
export function readScript(text: string): { segments: Segment[]; shape: Shape } | null {
  const v = parseJson(text);
  const a = check(ScriptArray, v);
  if (a) return { segments: a, shape: "array" };
  const o = check(ScriptObject, v);
  return o ? { segments: o.segments, shape: "object" } : null;
}
