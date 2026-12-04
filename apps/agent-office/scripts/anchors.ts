// Steps 7b and 7c of rustybunsify.ts: the line in the pinned release each guard goes in front of, and what it becomes.
// The pinned tests (test/hosts.test.ts, test/env.test.ts) check each anchor is still in the release, once.

/** 7b: the Host allowlist (live/hosts.ts) in front of every request and socket. [file, anchor, patched] */
export const HOST_PATCHES = [
  ["http/router.js", "    return async (req, res) => {\n        const { cfg, auth } = ctx;\n",
    "    const __rbHost = __rbGuardHost(ctx.cfg);\n    return async (req, res) => {\n        if (__rbHost(req, res))\n            return;\n        const { cfg, auth } = ctx;\n"],
  ["ws/upgrade.js", "        socket.on('error', () => socket.destroy());\n",
    "        socket.on('error', () => socket.destroy());\n        if ((ctx.__rbHost ??= __rbGuardUpgrade(cfg))(req, socket))\n            return;\n"],
] as const;

/** 7c: workers get the office's environment less the secrets (live/env.ts). [file, anchor, patched] */
export const ENV_PATCH = ["workers/env.js", "            env[k] = v;\n    return env;\n}", "            env[k] = v;\n    return __rbWorkerEnv(env);\n}"] as const;
