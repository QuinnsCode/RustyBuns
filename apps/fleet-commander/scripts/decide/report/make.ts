// Puts the real minds (types stripped, nothing rewritten) into the page.
const W = new URL("../", import.meta.url).pathname;
const strip = (t: string) => new Bun.Transpiler({ loader: "ts" }).transformSync(t).replace(/^import .*$/gm, "").replace(/^export \{[\s\S]*?\};?$/gm, "").replace(/^export /gm, "");
const wings = await Bun.file(W + "wings.ts").text();
const rules = wings.slice(wings.indexOf("const BOMBS ="), wings.indexOf("export const byHand")), reads = wings.slice(wings.indexOf("const KINDS ="), wings.indexOf("const THINK ="));
const nets: Record<string, unknown> = {};
for (const [k, f] of [["rules", "rules.json"], ["net", "net.json"]] as const) { const at = Bun.file(new URL(f, import.meta.url).pathname); if (await at.exists()) nets[k] = await at.json(); }
const code = strip(await Bun.file(W + "decide.ts").text()) + "\n" + strip(reads) + "\n" + strip(rules) + `\nconst TRAINED = ${JSON.stringify(nets)};`;
const page = await Bun.file(new URL("page.html", import.meta.url).pathname).text();
if (!page.includes("/*MINDS*/")) throw new Error("no place for the minds");
await Bun.write(new URL("index.html", import.meta.url).pathname, page.replace("/*MINDS*/", () => code.replaceAll("</", "<\\/")));
console.log("minds", code.length, "bytes; trained:", Object.keys(nets).join(", ") || "none");
