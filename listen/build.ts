// Builds hear-the-sounds.html, one file that needs nothing else, from the exact code on each piece's branch.
//   bun listen/build.ts
const dir = import.meta.dir;
const FROM = {
  sound: "origin/office/byte-1068-sound-effects:packages/util/src/sound.ts", "git-recon": "origin/office/byte-1068-sound-effects:apps/git-recon/src/ui/audio.ts",
  dread: "origin/office/byte-1068-dread:packages/util/src/dread.ts", throat: "origin/office/byte-1068-voices:packages/util/src/throat.ts",
  ambience: "origin/main:apps/mythic-masters/src/world/ambience.ts",
};
for (const [name, at] of Object.entries(FROM)) await Bun.write(`${dir}/src/${name}.ts`, (await Bun.$`git show ${at}`.quiet().text()).replace("\"@rustybuns/util/sound\"", "\"./sound.ts\"").replace("\"./index.ts\"", "\"../../packages/util/src/index.ts\""));
const built = await Bun.build({ entrypoints: [`${dir}/page.ts`], target: "browser", minify: true });
if (!built.success) throw new AggregateError(built.logs, "build failed");
const js = (await built.outputs[0]!.text()).replaceAll("</script", "<\\/script");
await Bun.write(`${dir}/hear-the-sounds.html`, (await Bun.file(`${dir}/page.html`).text()).replace("/*PAGE*/", () => js));
console.log(`${dir}/hear-the-sounds.html`);
