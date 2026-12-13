// `bun run platforms`: rewrites the tiers table between the markers in PLATFORMS.md from quality.ts. The test fails when it is stale.
import { table } from "../quality.ts";

const path = `${import.meta.dir}/../PLATFORMS.md`;
const doc = await Bun.file(path).text();
const next = doc.replace(/(<!-- tiers -->\n)[\s\S]*?(\n<!-- \/tiers -->)/, `$1${table()}$2`);
await Bun.write(path, next);
console.log(next === doc ? "PLATFORMS.md already up to date" : "PLATFORMS.md tiers table rewritten");
