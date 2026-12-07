import { expect, setDefaultTimeout, test } from "bun:test";
import { openViewWith } from "./webview.ts";

setDefaultTimeout(10_000);

// A stand-in view: `navigate` does what the test says; `close` and the browser's restarts are counted.
const fake = (navigate: () => Promise<void>) => {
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
  expect(made).toEqual({ views: 2, closed: 2, restarts: 2 });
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
  expect(made).toEqual({ views: 2, closed: 1, restarts: 1 });
});
