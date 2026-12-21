// The owner's one sitting before a release with new @rustybuns packages (#3392). npm only lets a trusted
// publisher be set on a package that already exists, and a new one expires unless a publish uses it within
// 2 days. So, for each package in the release set (check-release.ts --list) that isn't on npm yet:
//   1. publish a 0.0.0 placeholder (a package.json and a README, no code) from this machine, to claim the name;
//   2. `npm trust github` it to .github/workflows/npm-publish.yml in the `npm` environment.
// A name still at 0.0.0 only gets step 2, so running this again finishes a half-done sitting.
// Then push the release tag within 2 days; the workflow publishes the real versions with provenance.
//
//   bun scripts/npm-claim.ts            do it (needs `npm login` and 2FA on the account; asks for 2FA in the browser)
//   bun scripts/npm-claim.ts --dry-run  only say which names are new and what it would run
// It never reads or prints a token. Packages with a real release on npm are left alone (their trust is already set).
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { help } from "./help.ts";

help(import.meta.path);
const dry = process.argv.includes("--dry-run");
const REPO = "QuinnsCode/RustyBuns";
// `npm trust` needs npm 11.15.0 or later; run that npm whatever the machine has.
const NPM = ["npx", "-y", "npm@11.15.0"];

const sh = (cmd: string[], quiet = false) => Bun.spawnSync(cmd, { stdio: quiet ? ["ignore", "pipe", "pipe"] : ["inherit", "inherit", "inherit"] });
const text = (cmd: string[]) => { const r = sh(cmd, true); return r.exitCode === 0 ? String(r.stdout ?? "").trim() : null; };

const list = text(["bun", "scripts/check-release.ts", "--list"]);
if (!list) throw new Error("bun scripts/check-release.ts --list failed");
const version = text(["bun", "-p", "require('./packages/cli/package.json').version"]);
// `npm view` exits non-zero for a name npm has never seen; 0.0.0 is a name this script claimed and nothing has released yet.
const onNpm = new Map(list.split(" ").map((p) => [`@rustybuns/${p}`, text(["npm", "view", `@rustybuns/${p}`, "version"])]));
const fresh = [...onNpm].filter(([, v]) => v === null || v === "0.0.0").map(([name]) => name);
// npm refuses a trust with no permission flag; npm-publish.yml runs `npm publish`, so that is the one it gets.
const trust = (name: string) => [...NPM, "trust", "github", name, "--repo", REPO, "--file", "npm-publish.yml", "--env", "npm", "--allow-publish", "--yes"];
// The tag goes on the commit the stable ring soaked, not on main's head (#4528).
const TAG = "push the tag with the line in the newest \"stable ring taste walk\" issue (bun run manual), which names the soaked commit";

if (!fresh.length) {
  console.log(`Every package in the set is on npm already. To release, ${TAG}.`);
  process.exit(0);
}
console.log(`New on npm (${fresh.length}): ${fresh.join(" ")}`);
if (dry) {
  for (const name of fresh) {
    if (onNpm.get(name) === null) console.log(`  ${NPM.join(" ")} publish <placeholder ${name}@0.0.0> --access public`);
    console.log(`  ${trust(name).join(" ")}`);
  }
  process.exit(0);
}

const who = text([...NPM, "whoami"]);
if (!who) { console.error("Not signed in to npm. Run `npm login` (it opens the browser), then this again."); process.exit(1); }
console.log(`Signed in to npm as ${who}.`);

const failed: string[] = [];
const claim = (name: string): boolean => {
  const dir = mkdtempSync(join(tmpdir(), "rustybuns-claim-"));
  writeFileSync(join(dir, "package.json"), JSON.stringify({
    name, version: "0.0.0", license: "Apache-2.0",
    description: `Placeholder that claims the name. The first real release (${version}) comes from GitHub Actions with provenance.`,
    repository: { type: "git", url: `https://github.com/${REPO}` },
  }, null, 2));
  writeFileSync(join(dir, "README.md"), `# ${name}\n\nPlaceholder. Install ${version} or later: https://github.com/${REPO}\n`);
  console.log(`\n${name}: claiming with 0.0.0`);
  return sh([...NPM, "publish", dir, "--access", "public"]).exitCode === 0;
};
for (const name of fresh) {
  if (onNpm.get(name) === null && !claim(name)) { failed.push(`${name} (publish)`); continue; }
  await Bun.sleep(2000); // npm asks for 2 s between trust calls, and the new name needs a moment
  console.log(`${name}: trusting ${REPO} npm-publish.yml (environment npm)`);
  if (sh(trust(name)).exitCode !== 0) failed.push(`${name} (trust)`);
}

if (failed.length) {
  console.error(`\nNot done: ${failed.join(", ")}. Run this again: it only does what's left (a trust that is already set fails again, which is fine). Or set the trust on npmjs.com by hand (package Settings > Trusted publishing: GitHub Actions, ${REPO}, npm-publish.yml, environment npm, npm publish allowed).`);
  process.exit(1);
}
console.log(`\nAll ${fresh.length} claimed and trusted. Within 2 days, ${TAG}, then approve the paused npm-publish run.`);
