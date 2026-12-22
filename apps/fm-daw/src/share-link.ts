// A link handed to a friend: the phone's own share sheet where there is one (messages, AirDrop), else the clipboard.

/** Share `url`: "shared" (or the sheet was closed), "copied", or null when neither worked and the link must be shown. */
export async function shareLink(url: string, title: string): Promise<"shared" | "copied" | null> {
  if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
    try { await navigator.share({ title, url }); return "shared"; } catch (e) { if (e instanceof DOMException && e.name === "AbortError") return "shared"; }
  }
  try { await navigator.clipboard.writeText(url); return "copied"; } catch { return null; }
}
