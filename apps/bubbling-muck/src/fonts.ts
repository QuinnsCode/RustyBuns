// The fonts to read the muck in: all under the SIL Open Font License, from Google Fonts, fetched only when picked.
export const FONTS = [
  { name: "JetBrains Mono", kind: "Code" }, { name: "Fira Code", kind: "Code" }, { name: "IBM Plex Mono", kind: "Code" },
  { name: "Source Code Pro", kind: "Code" }, { name: "Space Mono", kind: "Code" }, { name: "Martian Mono", kind: "Code" },
  { name: "Victor Mono", kind: "Code" }, { name: "Cascadia Code", kind: "Code" },
  { name: "Atkinson Hyperlegible Mono", kind: "Easy to read" }, { name: "Atkinson Hyperlegible", kind: "Easy to read" }, { name: "Lexend", kind: "Easy to read" }, { name: "Inter", kind: "Easy to read" },
  { name: "VT323", kind: "Strange" }, { name: "Creepster", kind: "Strange" }, { name: "New Rocker", kind: "Strange" }, { name: "Nosifer", kind: "Strange" },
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
