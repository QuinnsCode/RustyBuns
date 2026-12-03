/**
 * A `bun test` preload: no git a test starts may use the keychain (#5563).
 *
 * Tests clone from local servers with a throwaway token in the URL. A Mac's git has
 * `credential.helper = osxkeychain` in its system config, so after each clone it tries to
 * store that token, and macOS asks the owner, once per clone.
 *
 * An empty `credential.helper` clears the helper list. It goes in GIT_CONFIG_PARAMETERS (what
 * `git -c` uses), not GIT_CONFIG_COUNT, because code under test sets its own GIT_CONFIG_COUNT per
 * spawn (codeSplitter's mirror, shell-bun's Artifacts import) and would drop ours. The two add up.
 * Only tests load this: what users' git does is unchanged.
 *
 * Use it from an app's or package's bunfig.toml: `[test] preload = ["../../scripts/no-keychain-preload.ts"]`.
 */
const BLANK_HELPER = "'credential.helper'=''";
const had = process.env.GIT_CONFIG_PARAMETERS;
if (!had?.includes(BLANK_HELPER)) process.env.GIT_CONFIG_PARAMETERS = had ? `${had} ${BLANK_HELPER}` : BLANK_HELPER;
process.env.GIT_TERMINAL_PROMPT = "0";
