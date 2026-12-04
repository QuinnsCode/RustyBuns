"use client";

import { useEffect, useMemo, useState } from "react";
import { addCommands, type Command } from "@rustybuns/util/commands";
import { check, oneOf } from "@rustybuns/util/guard";
import { getJson, readJson } from "@rustybuns/util/http";
import { mountPalette } from "@rustybuns/util/palette";
import { Zone } from "@rustybuns/util/zone";
import { Booked, Slots, type BookBody } from "../booking-shapes.ts";
import { ErrorReply } from "../env.ts";
import { Icon, iconSvg } from "./icons.tsx";

// A booking link's page (/book/:token): the rep's open slots on the visitor's own clock, pick one, say who you
// are, and it lands on the rep's CRM as a meeting (src/booking.ts). Every time on the wire is UTC ms.
// ?look=a|b|c picks one of three takes on the layout while the owner chooses (a: a week of columns, b: one list,
// c: a strip of days, then that day's times). ?tz=Asia/Tokyo shows another clock than the browser's.

const LOOKS = ["a", "b", "c"] as const;
type Look = (typeof LOOKS)[number];

const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const param = (k: string) => (typeof location === "undefined" ? null : new URLSearchParams(location.search).get(k));

/** The slots by the visitor's calendar day, in order. */
function byDay(slots: number[], tz: string) {
  const key = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const days = new Map<string, number[]>();
  for (const t of slots) { const k = key.format(t); days.set(k, [...(days.get(k) ?? []), t]); }
  return [...days.entries()].map(([k, ts]) => ({ key: k, slots: ts }));
}

export function Booking({ token }: { token: string }) {
  const [look, setLook] = useState<Look>("a");
  const [tz, setTz] = useState("UTC");
  const [data, setData] = useState<Slots | null>(null);
  const [msg, setMsg] = useState("");
  const [pick, setPick] = useState<number | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [done, setDone] = useState<Booked | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => getJson(`/api/book/${encodeURIComponent(token)}`, Slots).then((s) => (s ? setData(s) : setMsg("This booking link isn't open. Ask whoever sent it for a new one.")));
  useEffect(() => {
    setLook(check(oneOf(LOOKS), param("look")) ?? "a");
    setTz(check(Zone, param("tz")) ?? browserZone());
    void load();
  }, [token]);

  const days = useMemo(() => byDay(data?.slots ?? [], tz), [data, tz]);
  const fmt = useMemo(() => ({
    day: new Intl.DateTimeFormat(undefined, { timeZone: tz, weekday: "short", day: "numeric", month: "short" }),
    time: new Intl.DateTimeFormat(undefined, { timeZone: tz, hour: "numeric", minute: "2-digit" }),
  }), [tz]);
  const shownDay = day ?? days[0]?.key ?? null;

  useEffect(() => { mountPalette({ icon: iconSvg }); }, []);
  useEffect(() => addCommands([
    { name: "book_first_slot", title: "Pick the first open slot", icon: "clock", group: "Book", description: "Select the soonest open slot so the person can fill in their name and email.",
      execute: () => { if (data?.slots[0] !== undefined) setPick(data.slots[0]); } },
    ...LOOKS.map((l): Command => ({ name: `book_look_${l}`, title: `Look ${l.toUpperCase()}`, icon: "layout-grid", group: "Look", description: `Show the slots in layout ${l}.`, execute: () => setLook(l) })),
  ]), [data]);

  const submit = async (form: HTMLFormElement) => {
    if (pick === null) return;
    const f = new FormData(form);
    const body: BookBody = { start: pick, name: String(f.get("name") ?? ""), email: String(f.get("email") ?? ""), tz, message: String(f.get("message") ?? "") || undefined };
    setBusy(true); setMsg("");
    const res = await fetch(`/api/book/${encodeURIComponent(token)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    setBusy(false);
    if (!res) return setMsg("No connection: try again.");
    if (res.ok) { const b = await readJson(res, Booked); if (b) setDone(b); return; }
    setMsg((await readJson(res, ErrorReply))?.error ?? "That didn't work: try again.");
    if (res.status === 409) { setPick(null); void load(); }
  };

  const slot = (t: number) => (
    <button key={t} type="button" data-slot={t} className={pick === t ? "primary" : ""} aria-pressed={pick === t} onClick={() => setPick(t)}>{fmt.time.format(t)}</button>
  );

  if (done) return (
    <main className="wrap book" data-look={look}>
      <div className="card book-done" data-booked={done.start}>
        <h1><Icon name="check" size={22} /> You're booked</h1>
        <p><b>{done.title}</b>, {done.minutes} minutes, {fmt.day.format(done.start)} at {fmt.time.format(done.start)}.</p>
        <p className="muted"><Icon name="globe" /> Your clock: {tz}</p>
      </div>
    </main>
  );

  return (
    <main className="wrap book" data-look={look}>
      <header className="book-head">
        <span className="tag"><Icon name="calendar" /> Book a time</span>
        <h1>{data?.title ?? "Loading…"}</h1>
        {data && <p className="muted"><Icon name="clock" /> {data.minutes} minutes · <Icon name="globe" /> times on your clock ({tz})</p>}
        {data?.preview && <p className="pill">A preview: picking a slot here books nothing.</p>}
      </header>
      {msg && <p className="err" role="alert">{msg}</p>}
      {data && !days.length && <p className="muted">No open slots right now. Try again in a few days.</p>}

      {look === "a" && <div className="book-week">{days.slice(0, 7).map((d) => (
        <section key={d.key} className="book-day"><h3>{fmt.day.format(d.slots[0]!)}</h3>{d.slots.map(slot)}</section>))}</div>}

      {look === "b" && <div className="book-list">{days.map((d) => (
        <section key={d.key} className="book-row"><h3>{fmt.day.format(d.slots[0]!)}</h3><div className="book-chips">{d.slots.map(slot)}</div></section>))}</div>}

      {look === "c" && <div className="book-strip-wrap">
        <div className="book-strip" role="tablist">{days.map((d) => (
          <button key={d.key} type="button" role="tab" aria-selected={shownDay === d.key} className={shownDay === d.key ? "primary" : ""} onClick={() => setDay(d.key)}>
            {fmt.day.format(d.slots[0]!)}<span className="muted">{d.slots.length}</span></button>))}</div>
        <div className="book-chips">{days.find((d) => d.key === shownDay)?.slots.map(slot)}</div>
      </div>}

      {pick !== null && (
        <form id="book-form" className="card book-form" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
          <h3><Icon name="calendar" /> {fmt.day.format(pick)} at {fmt.time.format(pick)}</h3>
          <input name="name" placeholder="Your name" aria-label="Your name" required maxLength={200} autoComplete="name" />
          <input name="email" type="email" placeholder="Your email" aria-label="Your email" required maxLength={254} autoComplete="email" />
          <textarea name="message" placeholder="Anything they should know (optional)" aria-label="A note" maxLength={1000} rows={3} />
          <button className="primary" type="submit" disabled={busy || !!data?.preview}><Icon name="check" /> Book it</button>
        </form>
      )}
    </main>
  );
}
