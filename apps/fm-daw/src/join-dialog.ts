// Event's Join on the door's #join dialog (door.html): a code or a link in (join.ts), that room or listen page out; a bad
// entry says why and stays on the page. The front door's Event card and the level select's Event landing both open it.
import { joinTarget } from "./join.ts";

export function joinDialog(d = document.querySelector<HTMLDialogElement>("#join")!) {
  const why = d.querySelector(".why")!;
  /** Opens the dialog, empty of any old reason. */
  const ask = () => { why.textContent = ""; d.showModal(); };
  /** Goes where `entry` (a code or a link) says, or says why not. */
  const go = (entry: string) => {
    const to = joinTarget(entry, location.host);
    if (to.ok) location.assign(to.href);
    else why.textContent = to.why;
    return to;
  };
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); // a click on the dark around it
  d.querySelector(".back")!.addEventListener("click", () => d.close());
  d.querySelector("form")!.addEventListener("submit", (e) => { e.preventDefault(); go(d.querySelector("input")!.value); });
  return { ask, go };
}
