// The Gemini calls the Pictures step makes: one Batch API job of Nano Banana pictures (half the
// standard price). Key in the x-goog-api-key header. GEMINI_API_BASE points it elsewhere (the tests
// run a fake Gemini). Never spends Meshy credits.
import { arr, Bad, bool, obj, opt, raw, str, type Guard, type Of } from "@rustybuns/util/guard";

export const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
export const PICTURE_MODEL = "gemini-nano-banana-2.1";
/** Batch price of one 1K picture, in US dollars (half the standard $0.0336). */
export const PICTURE_PRICE = 0.0168;

export const dollars = (n: number) => `$${(n * PICTURE_PRICE).toFixed(2)}`;
export const priceLabel = (n: number) => `${n} picture${n === 1 ? "" : "s"}, ${dollars(n)}`;

const text = str(Infinity, { min: 0 });
const Part = obj({ inlineData: opt(obj({ mimeType: opt(text), data: text })), text: opt(text) });
const Reply = obj({
  candidates: opt(arr(obj({ content: opt(obj({ parts: opt(arr(Part, 100)) })), finishReason: opt(text) }), 10)),
  promptFeedback: opt(obj({ blockReason: opt(text) })),
});
const Inlined = obj({ response: opt(Reply), error: opt(obj({ message: opt(text) })), metadata: opt(obj({ key: opt(text) })) });
export type Inlined = Of<typeof Inlined>;
const List = arr(Inlined, 100_000);
/** The docs show the list both bare and wrapped once more in `{ inlinedResponses: [...] }`. */
const Responses: Guard<Inlined[]> = (v) => (Array.isArray(v) ? List(v) : obj({ inlinedResponses: List })(v).inlinedResponses);
const Holder = opt(obj({ inlinedResponses: opt(Responses) }));
/** A batch as Gemini answers a create or a poll. Its state and results sit in one of a few envelopes. */
const Batch = obj({
  name: str(300),
  state: opt(text),
  metadata: opt(obj({ state: opt(text), output: Holder })),
  dest: Holder,
  response: Holder,
  done: opt(bool()),
  error: opt(obj({ message: opt(text) })),
});

export type BatchState = "pending" | "running" | "succeeded" | "failed";
export interface BatchStatus { name: string; state: BatchState; responses: Inlined[]; error?: string }

/** JOB_STATE_SUCCEEDED or BATCH_STATE_SUCCEEDED: the docs use both prefixes. */
function stateOf(s: string | undefined, done: boolean | undefined): BatchState {
  const end = (s ?? "").replace(/^(JOB|BATCH)_STATE_/, "");
  if (end === "SUCCEEDED") return "succeeded";
  if (end === "FAILED" || end === "CANCELLED" || end === "EXPIRED") return "failed";
  if (end === "RUNNING") return "running";
  return done ? "succeeded" : "pending";
}

/** One request of the batch: keyed by the asset's file name. */
export interface PictureRequest { key: string; prompt: string; example?: { mimeType: string; data: string } }

export class GeminiError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
  get friendly(): string {
    if (this.status === 401 || this.status === 403 || /API key not valid/i.test(this.message)) return "Gemini rejected the API key.";
    if (this.status === 429) return "Gemini is rate limiting; try again shortly.";
    return this.message;
  }
}

export class Gemini {
  constructor(private key: string, private base = process.env.GEMINI_API_BASE || GEMINI_BASE) {}

  private async call<T>(method: string, url: string, body: unknown, guard: Guard<T>): Promise<T> {
    let r: Response;
    try {
      r = await fetch(url, {
        method,
        headers: { "x-goog-api-key": this.key, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(180_000),
      });
    } catch (err) {
      throw new GeminiError(0, `Could not reach Gemini: ${(err as Error).message}`);
    }
    const reply = await r.text();
    let data: unknown;
    try { data = reply ? JSON.parse(reply) : undefined; } catch { data = undefined; }
    if (!r.ok) {
      const msg = (() => { try { return obj({ error: obj({ message: text }) })(data).error.message; } catch { return reply; } })();
      throw new GeminiError(r.status, msg || `${r.status} ${r.statusText}`);
    }
    try { return guard(data); } catch (e) {
      if (e instanceof Bad) throw new GeminiError(502, `Gemini sent something this app can't read: ${e.message}`);
      throw e;
    }
  }

  /** A free call that only works with a good key: the picture model's own page. */
  async check(): Promise<void> { await this.call("GET", `${this.base}/models/${PICTURE_MODEL}`, undefined, raw); }

  async submit(requests: PictureRequest[], name: string): Promise<string> {
    const body = {
      batch: {
        display_name: name,
        input_config: {
          requests: {
            requests: requests.map((q) => ({
              request: {
                contents: [{ parts: [{ text: q.prompt }, ...(q.example ? [{ inlineData: q.example }] : [])] }],
                generation_config: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "1:1", imageSize: "1K" } },
              },
              metadata: { key: q.key },
            })),
          },
        },
      },
    };
    return (await this.call("POST", `${this.base}/models/${PICTURE_MODEL}:batchGenerateContent`, body, Batch)).name;
  }

  async get(name: string): Promise<BatchStatus> {
    if (!/^batches\/[\w-]+$/.test(name)) throw new GeminiError(400, "not a batch name");
    const b = await this.call("GET", `${this.base}/${name}`, undefined, Batch);
    return {
      name: b.name,
      state: stateOf(b.state ?? b.metadata?.state, b.done),
      responses: b.dest?.inlinedResponses ?? b.response?.inlinedResponses ?? b.metadata?.output?.inlinedResponses ?? [],
      error: b.error?.message,
    };
  }
}

/** The picture in one answer, or why there is none. */
export function pictureOf(r: Inlined): { data: string } | { why: string } {
  if (r.error) return { why: r.error.message || "Gemini refused it" };
  for (const c of r.response?.candidates ?? []) {
    for (const p of c.content?.parts ?? []) if (p.inlineData?.data && (p.inlineData.mimeType ?? "image/").startsWith("image/")) return { data: p.inlineData.data };
  }
  const blocked = r.response?.promptFeedback?.blockReason ?? r.response?.candidates?.[0]?.finishReason;
  return { why: blocked ? `no picture (${blocked})` : "no picture came back" };
}
