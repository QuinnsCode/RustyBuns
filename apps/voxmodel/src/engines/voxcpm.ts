// VoxCPM2, running on this computer. The model lives in Python, so a small bridge (scripts/voxcpm_bridge.py) keeps
// it loaded and answers two calls:
//   GET  /voices -> [{ id, label }]           (his saved reference clips)
//   POST /render { text, voice } -> audio/wav
// Any other model that answers the same two calls works too: add it in index.ts with its own id and URL.
import { getJson } from "@rustybuns/util/http";
import { arr } from "@rustybuns/util/guard";
import { Voice, type EngineInfo } from "../wire.ts";
import { EngineError, type VoxEngine } from "./types.ts";

const Voices = arr(Voice, 100);
const MAX_AUDIO = 40 * 1024 * 1024;

/** An engine for any local bridge that speaks the two calls above. */
export function bridgeEngine(id: string, label: string, url: string): VoxEngine {
  const base = url.replace(/\/+$/, "");
  const down = `Not running at ${base}. Start it: \`bun run bridge\` (desktop app; the web can't reach your computer).`;
  return {
    id,
    label,
    async info(): Promise<EngineInfo> {
      const voices = await getJson(`${base}/voices`, Voices, { signal: AbortSignal.timeout(1500) });
      return voices ? { id, label, ready: true, voices } : { id, label, ready: false, why: down, voices: [] };
    },
    async render(text, voice, signal) {
      const res = await fetch(`${base}/render`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text, voice }),
        signal: signal ?? AbortSignal.timeout(180_000),
      }).catch(() => null);
      if (!res) throw new EngineError(down, 503);
      if (!res.ok) throw new EngineError(`${label} said ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const type = res.headers.get("content-type") ?? "";
      if (!type.startsWith("audio/")) throw new EngineError(`${label} answered ${type || "no content type"}, not audio.`);
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length > MAX_AUDIO) throw new EngineError(`${label} sent ${Math.round(bytes.length / 1e6)} MB; the most is 40.`);
      return { bytes, type };
    },
  };
}

export const DEFAULT_VOXCPM_URL = "http://127.0.0.1:8808";
