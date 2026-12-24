// A Bun.WebView for a page test that survives a browser dying on a loaded CI runner (#6716, #6800). There
// `navigate` can hang forever on a WebView that is gone, and `close()` throws "WebView closed". Each way it can
// go wrong is its own error: the browser is dead (fail at once, a retry on a dead browser only waits), the page
// is slow (a live page on a loaded runner can take over 8 s: retry with a fresh view), or the page refused to
// load (our bug: fail at once). Every try's view is closed unless the try worked, however it ended.
//
// Why a slow page restarts the browser (#7166): Bun spawns Chrome once per process and every later view is a tab in
// it, and a `bun test --parallel` worker runs file after file in one process. A Chrome that stalls on a loaded runner
// stalls every tab in it, so a retry in a fresh tab of the same Chrome hung the full 20 s again (swarm-stage serves a
// two-line page from its own process and still took 2 x 20 s). So before the next try the browser is killed
// (`Bun.WebView.closeAll()`) and the try spawns a new one; the next file in that worker gets a fresh one too.
//
// Why the next try waits after the restart (#7744): `closeAll` force-kills Chrome, but its views only learn of it on
// the next turn of the event loop. A view made before then is a tab in the dying Chrome, and its navigate rejects
// at once with "Chrome killed by signal 9". So the restart waits out that turn, and a kill by signal reads as dead.
//
// Why a slow page says what was stuck (#8348): both tries hung 20 s in CI and the error could not say on what. Now each
// slow try reads the server's log (serve the page with `pageServer`) and asks the same browser for a blank page.
import { Data, Effect, Exit } from "effect";

type View = InstanceType<typeof Bun.WebView>;

export class ViewDead extends Data.TaggedError("ViewDead")<{ url: string; why: string }> {
  override get message() { return `the browser is gone (${this.why}): ${this.url}`; }
}
export class PageSlow extends Data.TaggedError("PageSlow")<{ url: string; ms: number; stuck: readonly string[] }> {
  override get message() { return [`the page did not load in ${this.ms} ms: ${this.url}`, ...this.stuck.map((s, i) => `  try ${i + 1}: ${s}`)].join("\n"); }
}
export class PageRefused extends Data.TaggedError("PageRefused")<{ url: string; why: string }> {
  override get message() { return `the page refused to load (${this.why}): ${this.url}`; }
}

const DEAD = /closed|crash|gone|terminated|disconnect|not running|killed by signal/i;
const whyOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

interface Asked { path: string; answered: boolean }
const logs = new Map<string, { asked: Asked[]; sending: () => number }>();

/** `Bun.serve` on a free port that remembers what it was asked, so a page that hangs can say which files it waited for. */
export function pageServer(fetch: (req: Request) => Response | Promise<Response>, options: { idleTimeout?: number } = {}) {
  const asked: Asked[] = [];
  const server = Bun.serve({
    ...options,
    port: 0,
    fetch: async (req) => {
      const one: Asked = { path: new URL(req.url).pathname, answered: false };
      asked.push(one);
      try { return await fetch(req); } finally { one.answered = true; }
    },
  });
  logs.set(server.url.origin, { asked, sending: () => server.pendingRequests });
  return server;
}

/** What the page's server saw since its `from`th request. */
function serverSaw(url: string, from: number): string {
  const log = logs.get(new URL(url).origin);
  if (!log) return "its server keeps no log (serve it with pageServer)";
  const asked = log.asked.slice(from), waiting = asked.filter((a) => !a.answered).map((a) => a.path);
  if (!asked.length) return "the server never saw a request";
  if (waiting.length) return `of ${asked.length} asked for, the server had not answered ${waiting.join(", ")}`;
  return `the server answered all ${asked.length} requests (${log.sending()} still being sent), the last for ${asked.at(-1)!.path}`;
}

/** One load: a new view, kept open only if it loaded. `Effect.scoped` closes it on failure, a timeout or an interrupt. */
const load = (make: () => View, url: string, ms: number) =>
  Effect.scoped(
    Effect.gen(function* () {
      const view = yield* Effect.acquireRelease(
        Effect.try({ try: make, catch: (e) => new ViewDead({ url, why: whyOf(e) }) }),
        (v, exit) => (Exit.isSuccess(exit) ? Effect.void : Effect.sync(() => closeView(v))),
      );
      yield* Effect.tryPromise({
        try: () => view.navigate(url),
        catch: (e) => (DEAD.test(whyOf(e)) ? new ViewDead({ url, why: whyOf(e) }) : new PageRefused({ url, why: whyOf(e) })),
      }).pipe(Effect.timeoutOrElse({ duration: ms, orElse: () => Effect.fail(new PageSlow({ url, ms, stuck: [] })) }));
      return view;
    }),
  );

/** Whether the browser can still load a page that needs no server. */
const browserUp = (make: () => View, ms: number) =>
  load(make, "about:blank", ms).pipe(Effect.match({
    onSuccess: (v) => { closeView(v); return "the browser was up (it loaded a blank page)"; },
    onFailure: (e) => (e._tag === "PageSlow" ? `the browser was stuck (no blank page in ${ms} ms either)` : e.message),
  }));

/** One try. A slow one adds what was stuck to `stuck`, so the last error tells every try's story. */
const attempt = (make: () => View, url: string, ms: number, stuck: string[]) =>
  Effect.suspend(() => {
    const from = logs.get(new URL(url).origin)?.asked.length ?? 0;
    return load(make, url, ms).pipe(Effect.catchTag("PageSlow", () => {
      const saw = serverSaw(url, from); // read before the blank page takes its time
      return browserUp(make, Math.min(ms, 3_000)).pipe(Effect.flatMap((up) => {
        stuck.push(`${saw}; ${up}`);
        return Effect.fail(new PageSlow({ url, ms, stuck: [...stuck] }));
      }));
    }));
  });

/** `openView` with the view's maker and the browser's restart passed in, so a test can hand it fakes. Retries only a
 *  slow page, restarting the browser first: a new tab in a stalled browser stalls too. */
export const openViewWith = (make: () => View, url: string, ms: number, tries: number, restart: () => void): Promise<View> =>
  Effect.runPromise(
    attempt(make, url, ms, []).pipe(
      Effect.tapError((e) => (e._tag === "PageSlow" ? Effect.sync(restart).pipe(Effect.andThen(Effect.sleep(50))) : Effect.void)),
      Effect.retry({ while: (e) => e._tag === "PageSlow", times: Math.max(0, tries - 1) }),
    ),
  );

/** The tests' API stays plain: a promise of a view that is loaded, or a rejection naming the failure. */
export const openView = (url: string, ms = 20_000, tries = 2): Promise<View> =>
  openViewWith(() => new Bun.WebView({ width: 1100, height: 800 }), url, ms, tries, () => Bun.WebView.closeAll());

/** Close a view that may already be gone; a dead browser must not stop the rest of the teardown. */
export function closeView(view: View | undefined) {
  try { view?.close(); } catch { /* already closed */ }
}
