// The fonts to read the muck in: all under the SIL Open Font License, from Google Fonts, fetched only when picked.
// `em` is how wide a letter is beside its height, for fitting words into a bubble.
export const FONTS = [
  { name: "JetBrains Mono", kind: "Code", em: .6 }, { name: "Fira Code", kind: "Code", em: .6 }, { name: "IBM Plex Mono", kind: "Code", em: .6 },
  { name: "Source Code Pro", kind: "Code", em: .6 }, { name: "Space Mono", kind: "Code", em: .62 }, { name: "Martian Mono", kind: "Code", em: .7 },
  { name: "Victor Mono", kind: "Code", em: .58 }, { name: "Cascadia Code", kind: "Code", em: .59 },
  { name: "Atkinson Hyperlegible Mono", kind: "Easy to read", em: .62 }, { name: "Atkinson Hyperlegible", kind: "Easy to read", em: .58 }, { name: "Lexend", kind: "Easy to read", em: .62 }, { name: "Inter", kind: "Easy to read", em: .6 },
  { name: "VT323", kind: "Strange", em: .42 }, { name: "Creepster", kind: "Strange", em: .5 }, { name: "New Rocker", kind: "Strange", em: .56 }, { name: "Nosifer", kind: "Strange", em: 1.02 },
] as const;
export type Font = (typeof FONTS)[number];

const KEEP = "bubbling-muck.font";
export const savedFont = (): Font => {
  let was: string | null = null;
  try { was = localStorage.getItem(KEEP); } catch { /* private window */ }
  return FONTS.find((f) => f.name === was) ?? FONTS[0];
};
/** Fetches the font once and sets the page in it. Done when it can be drawn. */
export async function useFont(f: Font): Promise<void> {
  const id = `font-${f.name.replaceAll(" ", "-")}`;
  if (!document.getElementById(id)) {
    const one = f.name === "VT323" || f.name === "Creepster" || f.name === "New Rocker" || f.name === "Nosifer";
    const weights = one ? "" : f.name === "Atkinson Hyperlegible" || f.name === "Space Mono" || f.name === "IBM Plex Mono" ? ":wght@400;700" : ":wght@400..700";
    const link = Object.assign(document.createElement("link"), { id, rel: "stylesheet", href: `https://fonts.googleapis.com/css2?family=${f.name.replaceAll(" ", "+")}${weights}&display=swap` });
    await new Promise<void>((done) => { link.onload = link.onerror = () => done(); document.head.append(link); });
  }
  document.documentElement.style.setProperty("--font", `"${f.name}"`);
  try { localStorage.setItem(KEEP, f.name); } catch { /* private window */ }
  await document.fonts.load(`700 16px "${f.name}"`).catch(() => []);
}
