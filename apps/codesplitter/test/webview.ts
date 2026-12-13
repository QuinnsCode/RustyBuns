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
import { Data, Effect, Exit } from "effect";

type View = InstanceType<typeof Bun.WebView>;

export class ViewDead extends Data.TaggedError("ViewDead")<{ url: string; why: string }> {
  override get message() { return `the browser is gone (${this.why}): ${this.url}`; }
}
export class PageSlow extends Data.TaggedError("PageSlow")<{ url: string; ms: number }> {
  override get message() { return `the page did not load in ${this.ms} ms: ${this.url}`; }
}
export class PageRefused extends Data.TaggedError("PageRefused")<{ url: string; why: string }> {
  override get message() { return `the page refused to load (${this.why}): ${this.url}`; }
}

const DEAD = /closed|crash|gone|terminated|disconnect|not running|killed by signal/i;
const whyOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** One try: a new view, kept open only if it loaded. `Effect.scoped` closes it on failure, a timeout or an interrupt. */
const attempt = (make: () => View, url: string, ms: number) =>
  Effect.scoped(
    Effect.gen(function* () {
      const view = yield* Effect.acquireRelease(
        Effect.try({ try: make, catch: (e) => new ViewDead({ url, why: whyOf(e) }) }),
        (v, exit) => (Exit.isSuccess(exit) ? Effect.void : Effect.sync(() => closeView(v))),
      );
      yield* Effect.tryPromise({
        try: () => view.navigate(url),
        catch: (e) => (DEAD.test(whyOf(e)) ? new ViewDead({ url, why: whyOf(e) }) : new PageRefused({ url, why: whyOf(e) })),
      }).pipe(Effect.timeoutOrElse({ duration: ms, orElse: () => Effect.fail(new PageSlow({ url, ms })) }));
      return view;
    }),
  );

/** `openView` with the view's maker and the browser's restart passed in, so a test can hand it fakes. Retries only a
 *  slow page, restarting the browser first: a new tab in a stalled browser stalls too. */
export const openViewWith = (make: () => View, url: string, ms: number, tries: number, restart: () => void): Promise<View> =>
  Effect.runPromise(
    attempt(make, url, ms).pipe(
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
