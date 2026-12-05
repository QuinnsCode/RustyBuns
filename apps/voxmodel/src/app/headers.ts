import type { RouteMiddleware } from "rwsdk/router";

// media-src blob: lets the page play the takes it fetched.
export const setCommonHeaders = (): RouteMiddleware => ({ response, rw: { nonce } }) => {
  if (!import.meta.env.VITE_IS_DEV_SERVER) response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set(
    "Content-Security-Policy",
    `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' blob:; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none';`,
  );
};
