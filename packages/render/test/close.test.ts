import { expect, test } from "bun:test";
import { open } from "../src/index.ts";

// #7347: a page's interval (qCRM's clock re-renders every second) or a fetch still in flight ran its
// code after close() had taken `window` away, and threw "window is not defined" into whatever ran next.
test("after close, the page's timers and late fetches never run its code again", async () => {
  let answer = () => {};
  const late = new Promise<void>((r) => (answer = r));
  const server = Bun.serve({
    port: 0,
    fetch: async (req) => {
      if (new URL(req.url).pathname === "/slow") { await late; return new Response("ok"); }
      return new Response(`<!doctype html><body><script>
        setInterval(() => { window.ticks = (window.ticks || 0) + 1; window.ticked?.(); }, 2);
        setTimeout(() => { window.later = 1; }, 30);
        fetch("/slow").then(() => { window.fetched = 1; }, () => { window.failed = 1; });
      </script></body>`, { headers: { "content-type": "text/html" } });
    },
  });
  const errors: unknown[] = [];
  const ticked = new Promise<void>((r) => Reflect.set(globalThis, "ticked", r));
  const onError = (e: unknown) => errors.push(e);
  process.on("uncaughtException", onError);
  try {
    const page = await open(server.url.href);
    await ticked;
    expect(Reflect.get(globalThis, "ticks")).toBeGreaterThan(0);
    await page.close();
    answer();
    await Bun.sleep(60); // sleep: the point is that nothing fires after close: the 2 ms interval and 30 ms timer have had their chance
    expect(errors).toEqual([]);
    expect(Reflect.get(globalThis, "window")).toBeUndefined();
  } finally {
    process.off("uncaughtException", onError);
    Reflect.deleteProperty(globalThis, "ticked");
    await server.stop(true);
  }
});
