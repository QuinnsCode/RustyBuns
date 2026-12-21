// The card where a free look inside a lesson ends (src/lesson-lock.ts): tick what you want to learn, say what you want
// to make, leave an email. It goes on the Lobby's "learn" list (src/signup-wire.ts) for the owner to read and answer
// by hand. On the lesson page (src/learn/page.ts) and in the lesson card on the gear (src/studio/lesson-card.ts).
import "./ask-lessons.css";
import { signUp, WANTS, type Want } from "./signup-wire.ts";

/** The card, from lesson `id`; `more` is false once the free lessons are used up. */
export function askForLessons(id: string, path: string | null, more: boolean): HTMLElement {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  };
  const card = el("section", "ask-lessons"), form = el("form"), picks = el("fieldset"), chips = el("div", "ask-chips");
  picks.append(el("legend", undefined, "What do you want to learn?"), chips);
  const boxes = WANTS.map(([want, name]) => {
    const label = el("label"), box = el("input");
    box.type = "checkbox"; box.name = "want"; box.value = want; box.checked = want === path;
    label.append(box, name); chips.append(label);
    return { want, box };
  });
  const note = el("textarea"), email = el("input"), go = el("button", undefined, "Ask for access"), err = el("p", "ask-err"), row = el("div", "ask-row");
  note.name = "note"; note.maxLength = 500; note.rows = 2; note.placeholder = "What do you want to make or fix? (optional)"; note.setAttribute("aria-label", "What do you want to make or fix?");
  email.name = "email"; email.type = "email"; email.required = true; email.autocomplete = "email"; email.placeholder = "you@example.com"; email.setAttribute("aria-label", "Email");
  go.type = "submit"; err.setAttribute("role", "alert");
  row.append(email, go);
  form.append(picks, note, row, err);
  // the studio's keys (walk, sit, play) must not take what is typed here
  for (const k of ["keydown", "keyup"] as const) form.addEventListener(k, (e) => e.stopPropagation());
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    go.disabled = true; err.textContent = "";
    const wants: Want[] = boxes.filter((b) => b.box.checked).map((b) => b.want);
    void signUp(email.value, `lesson:${id}`, "learn", { wants, note: note.value.trim() }).then((r) => {
      go.disabled = false;
      if ("error" in r) { err.textContent = r.error; return; }
      const done = el("p", "ask-done", "Thank you. We read every one, and we will write back to you.");
      done.setAttribute("role", "status");
      form.replaceWith(done);
    });
  });
  card.append(el("h2", undefined, more ? "Want the rest of this lesson?" : "Want more lessons?"),
    el("p", undefined, `${more ? "This is as far as the free look goes." : "You have used your free looks."} Tell us what you want to learn, and we will write back about access.`), form,
    el("p", "ask-in", "Do you have access? Sign in from the front page, then open this lesson again."));
  return card;
}
