import { defineConfig } from "@rustybuns/cli/config";

// qCRM: one Worker, one D1 database per deployment, a queue for webhook deliveries.
// Every org's rows carry its id (a hash of the owner's account id, src/orgs.ts), so one
// database serves every org and no query runs without an org in its WHERE.
//
// Secrets (see .env.schema): BETTER_AUTH_SECRET signs sessions and salts org ids;
// SUPER_ADMIN_EMAIL names the one account above every org. Both resolve through varlock.
// Account email (verification and password reset) is opt-in, once the sender's domain is onboarded
// to Cloudflare Email Sending (Workers Paid): QCRM_MAIL_FROM=accounts@your-domain binds EMAIL and sends from it.
const mailFrom = process.env.QCRM_MAIL_FROM;

export default defineConfig({
  name: "qcrm",
  worker: {
    main: "src/worker.tsx",
    builtMain: "dist/worker/index.js",
    assets: "dist/client",
    compatibilityDate: "2026-09-01",
    compatibilityFlags: ["nodejs_compat"],
    build: "bun run build",
    desktopOpenPaths: ["/api/mcp"],
    // Hourly: webhook retries that fell out of the queue window, and stale sync cursors.
    crons: ["0 * * * *"],
  },
  bindings: {
    // Accounts, orgs, memberships, contacts, companies, deals, activities, webhooks, the change log.
    DB: { type: "d1", databaseName: "qcrm-db", protect: true, migrationsDir: "migrations" },
    // The demo's one shared dataset, gzipped JSON, built on first need (src/demo-snapshot.ts). Without it the snapshot is built in memory.
    DEMO: { type: "r2", bucketName: "qcrm-demo" },
    // Files on contacts, companies and deals, under <org>/<entity>/<row>/<file> (src/files.ts). A trial org holds 5 small ones.
    FILES: { type: "r2", bucketName: "qcrm-files" },
    // Webhook deliveries, one message each, retried with a delay (src/webhooks.ts).
    // Stored scripts run in a dynamic Worker of their own, no network, one service binding back to the API (src/scripts.ts).
    LOADER: { type: "worker_loader" },
    HOOKS: { type: "queue", queueName: "qcrm-hooks", consumer: { batchSize: 10, maxWaitTimeMs: 1000 } },
    // Sign-in attempts: 20 a minute per IP, counted by Cloudflare rather than in each isolate (src/api.ts).
    AUTH_LIMIT: { type: "ratelimit", namespaceId: "8201", simple: { limit: 20, period: 60 } },
    BETTER_AUTH_SECRET: { type: "secret", op: "op://qcrm/better-auth/password" },
    BETTER_AUTH_URL: { type: "var", value: "https://qcrm.qntbr.com" },
    // Sign in with eqosys: eqosys sends people back only to https://qcrm.qntbr.com/api/auth/callback/eqosys (its apps.ts).
    EQOSYS_URL: { type: "var", value: "https://eqosys.qntbr.com" },
    // eqosys over a service binding when it is deployed beside this app, else over the internet.
    EQOSYS: { type: "service", app: "eqosys", optional: true },
    // Optional social sign-in: a button shows once both halves of a provider are set (src/auth.ts).
    GITHUB_CLIENT_ID: { type: "secret", op: "op://qcrm/github-client-id/password", optional: true },
    GITHUB_CLIENT_SECRET: { type: "secret", op: "op://qcrm/github-client-secret/password", optional: true },
    GOOGLE_CLIENT_ID: { type: "secret", op: "op://qcrm/google-client-id/password", optional: true },
    GOOGLE_CLIENT_SECRET: { type: "secret", op: "op://qcrm/google-client-secret/password", optional: true },
    // Optional: without it there is no super admin, and the first org owner is on their own.
    SUPER_ADMIN_EMAIL: { type: "secret", op: "op://qcrm/admin/password", optional: true },
    // The sealed engine asks artstewengine "have you paid?" with this license (src/seal.ts). Either unset: the engine stays locked.
    ARTSTEW_URL: { type: "var", value: "https://artstewengine.qntbr.com" },
    // The lease over a service binding when artstewengine is deployed beside this app, else over the internet.
    ARTSTEW: { type: "service", app: "artstewengine", optional: true },
    QCRM_LICENSE: { type: "secret", op: "op://qcrm/engine-license/password", optional: true },
    ...(mailFrom ? {
      EMAIL: { type: "send_email", allowedSenderAddresses: [mailFrom] } as const,
      EMAIL_FROM: { type: "var", value: mailFrom } as const,
    } : {}),
  },
  experimental: { wheel: "human" },
  targets: {
    // qcrm.qntbr.com is BETTER_AUTH_URL above and the MCP URL in the README: the deploy attaches it as a custom domain (#3340).
    edge: { provider: "cloudflare", domain: "qcrm.qntbr.com" },
    // The desktop app: the same Worker on Bun with sqlite for D1 and an in-process queue, data in ~/.qcrm.
    desktop: { mode: "worker", window: "app", dataDir: "~/.qcrm" },
  },
});
