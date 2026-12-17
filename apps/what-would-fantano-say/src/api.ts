// POST /api/review. In order: size cap, per-address rate limit, Turnstile, the edge
// cache, the daily budget, then one Clef-omni call (~$0.00005). Anything missing or
// failing falls back to the free estimate, so nothing here can run up a bill.

import { boxById, pickBoxes } from "./boxes.ts";
import { turnstileOk, youtubeId, youtubeTitle } from "./guard.ts";
import { clefRequest, estimate, MODEL, parseClef, Verdict } from "./judge.ts";
import { MAX_CLIP, parseRequest } from "./review.ts";
import { cameo, writeReview } from "./write.ts";
import { remember, reviewId, type Kv } from "./board.ts";
import { sha256 } from "@rustybuns/util/bytes";
import { privateJson as json, readJson } from "@rustybuns/util/http";

export interface ReviewEnv {
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  BUDGET?: { take(cap: number): Promise<boolean> };
  DAILY_REVIEWS?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  REVIEW_LIMIT?: { limit(o: { key: string }): Promise<{ success: boolean }> };
  /** Where reviews are kept by id, so one can be shared (src/board.ts). */
  REVIEWS?: Kv;
}

const MAX_BODY = MAX_CLIP + 8 * 1024;

/**
 * The Turnstile site key the page should show, or "" when this deploy can't make a live review anyway (local dev never
 * has the secret or the AI). Then the page shows no human check, which would fail off the widget's own hostnames and
 * leave Judge me dead, and its reviews are the free estimate.
 */
export const humanCheckKey = (e: Pick<ReviewEnv, "AI" | "BUDGET" | "TURNSTILE_SECRET" | "TURNSTILE_SITE_KEY">) =>
  e.AI && e.BUDGET && e.TURNSTILE_SECRET && e.TURNSTILE_SITE_KEY ? e.TURNSTILE_SITE_KEY : "";

export async function handleReview(request: Request, env: ReviewEnv, cache?: Cache): Promise<Response> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return json({ error: "too big" }, 413);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return json({ error: "too big" }, 413);

  let req;
  try { req = parseRequest(JSON.parse(raw)); } catch (e) { return json({ error: e instanceof Error ? e.message : "that's not a review request" }, 400); }

  const ip = request.headers.get("cf-connecting-ip") ?? "";
  if (env.REVIEW_LIMIT && !(await env.REVIEW_LIMIT.limit({ key: ip || "anon" })).success) {
    return json({ error: "slow down. even he only drops one review a day." }, 429);
  }

  const live = !!(humanCheckKey(env) && req.clip);
  if (live && !(await turnstileOk(env.TURNSTILE_SECRET!, req.turnstile, ip))) return json({ error: "turnstile said no: the human check expired or didn't match. Wait for the check to finish again and retry." }, 403);

  if (req.youtube) {
    const id = youtubeId(req.youtube);
    if (!id) return json({ error: "that's not a YouTube link" }, 400);
    req.title = (await youtubeTitle(id).catch(() => null)) ?? req.title;
  }

  // The numbers narrow twelve boxes to six, so Clef reads (and bills) fewer options.
  const boxes = pickBoxes(req.features, `${req.hint} ${req.title}`, 6);
  let verdict: Verdict = estimate(req.features, boxes);

  if (live) {
    const input = clefRequest(req.clip, boxes, req.title, req.hint);
    const key = cache && new Request(`https://review.cache/${await sha256(JSON.stringify(input))}`);
    const hit = key && (await cache!.match(key));
    const kept = hit ? await readJson(hit, Verdict) : null;
    if (kept) verdict = kept;
    else if (await env.BUDGET!.take(Number(env.DAILY_REVIEWS) || 0)) {
      try {
        verdict = parseClef(await env.AI!.run(MODEL, input), boxes);
        if (key) await cache!.put(key, Response.json(verdict, { headers: { "Cache-Control": "max-age=86400" } }));
      } catch (e) {
        console.error("clef failed", e);
      }
    }
  }

  const review = cameo(verdict, req.title, req.hint) ?? writeReview(verdict, boxById(verdict.box) ?? boxes[0]!, req.features, req.title);
  if (!env.REVIEWS) return json(review);
  // Kept a day by the hash of what was judged, so the card can share it; a link-only review is judged on its link.
  const id = await reviewId(req.clip || req.youtube, req.hint, req.title);
  // A review already shared under this id comes back as it was shared, so the card and its link say the same.
  const kept = await remember(env.REVIEWS, id, review).catch((e) => (console.error("keeping the review failed", e), null));
  return json(kept ? { ...kept, id } : review);
}
