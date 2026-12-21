// No seat: this sesh has every player it takes, every room on the edge is open (or kept), or
// the sesh's maker closed it out. Leave an email for the list, try again, or play on alone (saved in this browser).
// A private sesh asks for its code instead.
import { useState } from "react";
import type { Full } from "../project.ts";
import { savedCode, saveCode } from "./net.ts";
import { signUp as postSignup } from "../signup-wire.ts";

type CardProps = { why: Full; room: string | null; onRetry(): void; onSolo(): void };

export function FullCard(props: CardProps) {
  return props.why === "code" || props.why === "tries" ? <CodeCard {...props} /> : <SignupCard {...props} />;
}

function SignupCard(props: CardProps) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<{ busy?: boolean; place?: number; error?: string }>({});
  async function signUp(e: React.FormEvent) {
    e.preventDefault();
    setState({ busy: true });
    setState(await postSignup(email, props.room ?? ""));
  }
  return (
    <div className="gate" role="dialog" aria-modal="true" aria-labelledby="full-title">
      <div className="gate-card">
        <h2 id="full-title">{props.why === "time" ? "This sesh's time is up" : props.why === "day" ? "Today's seshes are used" : props.why === "room" ? "This sesh is full" : props.why === "closed" ? "This sesh is closed" : props.why === "blocked" ? "You can't come in here" : props.why === "over" ? "This event is over" : props.why === "busy" ? "Their other event is open" : props.why === "early" ? "The doors aren't open yet" : "Every room is taken"}</h2>
        <p>{props.why === "time" || props.why === "day"
          ? "A shared sesh runs for a set time, a few a day. The groove is kept: play on alone (saved here), or try again for another."
          : props.why === "room"
          ? "Every seat in this sesh has a player. Try again in a bit, or start your own sesh."
          : props.why === "closed"
            ? "Its maker closed it out. Play on alone (not saved), or start your own sesh. If you were in the studio, the groove is still in this page to bounce."
          : props.why === "over"
            ? "Its four hours are up. Play on alone (saved here), or start your own sesh."
          : props.why === "busy"
            ? "Whoever made this room has another event open, and it's one at a time."
          : props.why === "early"
            ? "The host opens this room, and each pass gets in at its own time. Try again nearer the start."
          : props.why === "blocked"
            ? "Someone who runs this sesh's guest list blocked you. Play on alone (saved here), or start your own sesh."
            : "FM DAW keeps a few rooms open at once while it grows. Leave your email and you're on the list for more."}</p>
        {props.why === "closed" || props.why === "blocked" || props.why === "over" || props.why === "busy" || props.why === "early" || props.why === "time" || props.why === "day" ? null : state.place
          ? <p role="status">You're on the list, number {state.place}.</p>
          : <form className="signup" onSubmit={signUp}>
              <input type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.currentTarget.value)} aria-label="Email" />
              <button className="play" disabled={state.busy}>Sign up</button>
            </form>}
        {state.error && <p className="err">{state.error}</p>}
        <div className="signup">
          {props.why !== "blocked" && <button className="ghost" onClick={props.onRetry}>Try again</button>}
          {props.why !== "rooms" && <button className="ghost" onClick={() => { location.href = "/desk"; }}>New sesh</button>}
          <button className="ghost" onClick={props.onSolo}>Play alone (saved here)</button>
        </div>
      </div>
    </div>
  );
}

function CodeCard(props: CardProps) {
  const [code, setCode] = useState("");
  const tried = savedCode(props.room) !== "";
  function join(e: React.FormEvent) {
    e.preventDefault();
    saveCode(props.room, code.trim());
    props.onRetry();
  }
  return (
    <div className="gate" role="dialog" aria-modal="true" aria-labelledby="code-title">
      <div className="gate-card">
        <h2 id="code-title">This sesh is private</h2>
        <p>{props.why === "tries" ? "Too many wrong codes from here. Wait a minute, then try again."
          : tried ? "That code isn't the one. Ask whoever made the sesh." : "Whoever made it set a code. Type it to come in."}</p>
        <form className="signup" onSubmit={join}>
          <input required minLength={4} maxLength={32} placeholder="Room code" value={code} autoFocus aria-label="Room code"
            onChange={(e) => setCode(e.currentTarget.value)} />
          <button className="play">Join</button>
        </form>
        <div className="signup">
          <button className="ghost" onClick={() => { location.href = "/desk"; }}>New sesh</button>
          <button className="ghost" onClick={props.onSolo}>Play alone (saved here)</button>
        </div>
      </div>
    </div>
  );
}
