import { expect, setDefaultTimeout, test } from "bun:test";
import { openViewWith, pageServer } from "./webview.ts";

setDefaultTimeout(10_000);

// A stand-in view: `navigate` does what the test says; `close` and the browser's restarts are counted. After a slow
// load the helper asks for a blank page in one more view, to tell a stuck browser from a stuck page (#8348).
const fake = (navigate: (url: string) => Promise<void>) => {
  const made = { views: 0, closed: 0, restarts: 0 };
  const make = () => { made.views++; return { navigate, close: () => { made.closed++; } } as unknown as InstanceType<typeof Bun.WebView>; };
  const restart = () => { made.restarts++; };
  return { made, make, restart };
};

test("a dead browser fails at once with ViewDead, and its view is closed", async () => {
  const { made, make, restart } = fake(() => Promise.reject(new Error("WebView closed")));
  const t = Date.now();
  const err = await openViewWith(make, "http://x/", 5_000, 3, restart).catch((e) => e);
  expect(err._tag).toBe("ViewDead");
  expect(Date.now() - t).toBeLessThan(1_000);
  expect(made).toEqual({ views: 1, closed: 1, restarts: 0 });
});

test("a slow page is retried with a fresh view in a restarted browser, then fails with PageSlow; every view is closed", async () => {
  const { made, make, restart } = fake(() => new Promise(() => {}));
  const err = await openViewWith(make, "http://x/", 30, 2, restart).catch((e) => e);
  expect(err._tag).toBe("PageSlow");
  expect(made).toEqual({ views: 4, closed: 4, restarts: 2 });
});

test("a refused page fails at once with PageRefused", async () => {
  const { made, make, restart } = fake(() => Promise.reject(new Error("net::ERR_CONNECTION_REFUSED")));
  const err = await openViewWith(make, "http://x/", 5_000, 3, restart).catch((e) => e);
  expect(err._tag).toBe("PageRefused");
  expect(made).toEqual({ views: 1, closed: 1, restarts: 0 });
});

test("a page that loads on the second try returns its view, still open", async () => {
  let n = 0;
  const { made, make, restart } = fake(() => (++n === 1 ? new Promise(() => {}) : Promise.resolve()));
  await openViewWith(make, "http://x/", 30, 2, restart);
  expect(made).toEqual({ views: 3, closed: 2, restarts: 1 });
});

test("the retry after a restart waits for the old browser to die, so its view isn't a tab in the killed one (#7744)", async () => {
  // Like Bun.WebView.closeAll(): Chrome is killed now, and a view made before the next event-loop turn is in it.
  let dying = false;
  let n = 0;
  const made = { views: 0, closed: 0, restarts: 0 };
  const make = () => {
    made.views++;
    const inDying = dying;
    const navigate = () => (inDying ? Promise.reject(new Error("Chrome killed by signal 9")) : ++n === 1 ? new Promise<void>(() => {}) : Promise.resolve());
    return { navigate, close: () => { made.closed++; } } as unknown as InstanceType<typeof Bun.WebView>;
  };
  const restart = () => { made.restarts++; dying = true; setTimeout(() => { dying = false; }, 0); };
  await openViewWith(make, "http://x/", 30, 2, restart);
  expect(made).toEqual({ views: 3, closed: 2, restarts: 1 });
});

// A stand-in browser that loads a page the way a real one does: the page, then its script, over HTTP.
const loads = async (url: string) => {
  if (url === "about:blank") return;
  const page = await (await fetch(url)).text();
  for (const [, src] of page.matchAll(/src="([^"]+)"/g)) await (await fetch(new URL(src!, url))).text();
};
const never = () => new Promise<never>(() => {});
const PAGE = '<script src="/app.js"></script>';
const stalls: [what: string, answer: (path: string) => Response | Promise<Response>, navigate: (url: string) => Promise<void>, says: string][] = [
  ["the server", never, loads, "of 1 asked for, the server had not answered /; the browser was up (it loaded a blank page)"],
  ["a file", (path) => (path === "/" ? new Response(PAGE) : never()), loads, "of 2 asked for, the server had not answered /app.js; the browser was up (it loaded a blank page)"],
  ["the browser", () => new Response(PAGE), never, "the server never saw a request; the browser was stuck (no blank page in 500 ms either)"],
];
test.each(stalls)("when %s stalls, both tries say so (#8348)", async (_what, answer, navigate, says) => {
  const server = pageServer((req) => answer(new URL(req.url).pathname));
  try {
    const { make, restart } = fake(navigate);
    const err = await openViewWith(make, `${server.url.origin}/#/u/ana`, 500, 2, restart).catch((e) => e);
    expect(err._tag).toBe("PageSlow");
    expect(err.message.split("\n").slice(1)).toEqual([`  try 1: ${says}`, `  try 2: ${says}`]);
  } finally { server.stop(true); }
});
