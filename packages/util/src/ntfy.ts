// A push to the owner's phone through ntfy: one POST to a private topic URL (https://ntfy.sh/<a long private topic>).
// Cron Swanson's reminders and FM DAW's usage alerts go out this way. The topic is a secret: whoever has it reads the pushes.

/** Send `title` and `body` to an ntfy topic. "" when it went, else what went wrong, in a line. `tags` picks ntfy's icon. */
export async function push(topic: string, title: string, body: string, o: { tags?: string; agent?: string } = {}): Promise<string> {
  try {
    const res = await fetch(topic, {
      method: "POST",
      // A header is ASCII; ntfy reads an RFC 2047 encoded word, so a name with an accent or an emoji arrives whole.
      headers: { title: `=?UTF-8?B?${btoa(String.fromCharCode(...new TextEncoder().encode(title.slice(0, 200))))}?=`, tags: o.tags ?? "bell", "user-agent": o.agent ?? "rustybuns" },
      body: body || title,
      signal: AbortSignal.timeout(10_000),
    });
    await res.body?.cancel();
    return res.ok ? "" : `push: ${res.status}`;
  } catch (e) {
    return `push: ${e instanceof Error ? e.message : String(e)}`.slice(0, 500);
  }
}
