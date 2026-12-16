// The API. GET /api/fleet: every stack and stage hemyviz can see, cut down to what is safe to draw (read.ts).
// `?since=<version>` answers 204 while nothing on disk changed, so the page can ask every couple of seconds for free.
// Read-only: hemyviz never writes state and never talks to a cloud account.
import { privateJson } from "@rustybuns/util/http";
import type { Fleet } from "./api.ts";

/**
 * Only the names this machine's loopback goes by. The server listens on 127.0.0.1, but a page on evil.example can
 * point its own name at 127.0.0.1 after it loads and then read /api/fleet as same-origin; its Host still says
 * evil.example, so it's refused here.
 */
export const loopbackHost = (host: string) =>
  host === "localhost" || host.endsWith(".localhost") || /^127(\.\d{1,3}){3}$/.test(host) || host === "[::1]";

/** The handler for /api/*, reading the fleet through `read` on each ask (a scan is a few stat calls per file). */
export function api(read: () => Fleet) {
  return (req: Request): Response => {
    const url = new URL(req.url);
    if (!loopbackHost(url.hostname)) return privateJson({ error: "hemyviz answers on localhost only" }, 403);
    if (url.pathname === "/api/health") return privateJson({ ok: true });
    if (url.pathname !== "/api/fleet" || req.method !== "GET") return privateJson({ error: "not found" }, 404);
    const fleet = read() satisfies Fleet;
    if (url.searchParams.get("since") === fleet.version) return new Response(null, { status: 204 });
    return privateJson(fleet);
  };
}
