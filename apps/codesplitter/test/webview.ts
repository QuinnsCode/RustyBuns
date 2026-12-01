// A Bun.WebView for a page test that survives a browser dying on a loaded CI runner (#6716). There `navigate`
// can hang forever on a WebView that is gone, and `close()` throws "WebView closed", so the hook timed out at
// 30 s and the teardown threw. Each try gets `ms`, and a dead view is swapped for a fresh one once. A live page
// on a loaded runner can take over 8 s, so a try gets 20 s and the callers' beforeAll gets 60 s for both.
type View = InstanceType<typeof Bun.WebView>;

export async function openView(url: string, ms = 20_000, tries = 2): Promise<View> {
  for (let i = 1; ; i++) {
    const view = new Bun.WebView({ width: 1100, height: 800 });
    let timer: Timer | undefined;
    const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`the page did not load in ${ms} ms: ${url}`)), ms); });
    try {
      await Promise.race([view.navigate(url), late]);
      return view;
    } catch (err) {
      closeView(view);
      if (i >= tries) throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** Close a view that may already be gone; a dead browser must not stop the rest of the teardown. */
export function closeView(view: View | undefined) {
  try { view?.close(); } catch { /* already closed */ }
}
