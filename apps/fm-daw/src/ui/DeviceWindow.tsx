// A device's own window over the desk, as a plugin has: QPedals' board and QAmps' amp. The desk still hears the keys, so
// Space plays and the letters play notes while it's open; Escape shuts it.
import { useEffect, useRef, useState, type ReactNode } from "react";

export function DeviceWindow(props: { title: string; /** Its name, to save it under; `onName` when it can be changed here. */ name: string; onName?: (s: string) => void; where: string; /** Saves it and says where it went. */ onSave(name: string): Promise<string>; /** Given when one by this name is saved: takes that one off. */ onForget?: (name: string) => Promise<string>; onUndo(): void; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), [said, setSaid] = useState("");
  useEffect(() => { const d = ref.current; d?.showModal(); d?.focus(); return () => { for (const w of d?.querySelectorAll<HTMLDialogElement>("dialog.plugin-window") ?? []) w.close(); d?.close(); }; }, []);
  const [name, setName] = useState(props.name);
  useEffect(() => setName(props.name), [props.name]);
  const rename = () => { const s = name.trim(); if (s && s !== props.name) props.onName?.(s); else if (props.onName) setName(props.name); };
  return (
    <dialog ref={ref} className="dev-win" tabIndex={-1} aria-label={`${props.title}, ${props.where}`} onCancel={(e) => { e.preventDefault(); props.onClose(); }}>
      <header>
        <h2>{props.title}</h2>
        <input value={name} maxLength={40} aria-label="Name" title="Its name, for when you save it" onChange={(e) => setName(e.currentTarget.value)} onBlur={rename}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") e.currentTarget.blur(); }} />
        <span className="dim">{props.where}</span>
        <span className="spacer" />
        <output className="dim" role="status">{said}</output>
        <button className="ghost" onClick={props.onUndo}>Undo</button>
        {props.onForget && <button className="ghost" title="Take the saved one off this browser and your account. The one here stays" onClick={() => { void props.onForget?.(props.name).then(setSaid); }}>Forget saved</button>}
        <button className="ghost" title="Keep it on your account (signed out, in this browser), to put on any track from the + menu" onClick={() => { void props.onSave(name.trim() || props.name).then(setSaid); }}>Save</button>
        <button className="ghost" onClick={props.onClose}>Close</button>
      </header>
      {props.children}
    </dialog>
  );
}
