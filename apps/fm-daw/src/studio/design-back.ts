// Change a studio design's layout (#6742): the Design desk's "Change layout" opens the Event Planner on
// `/rooms.html?room=<studio>&design=<id>`. Here the page joins that studio, lays the design out to change, and its one
// "Put back in the studio" button sends the changed design over the same message the desk's rename uses (`design-put`,
// keeping the id), so everyone in the studio has it live. Opened any other way, none of this runs.
import { connect } from "../ui/net.ts";
import { myKey } from "../ui/me.ts";
import { heardDesigns, type Design } from "./designs.ts";
import type { StudioDef } from "./room.ts";

/** Where the desk sends someone to change this design's layout. */
export const changeLayoutHref = (room: string, id: string) => `/rooms.html?room=${encodeURIComponent(room)}&design=${encodeURIComponent(id)}`;

export function designBack(deps: {
  id: string;
  name: string;
  token: () => string | null;
  /** The layout as it stands on the page. */
  layout(): StudioDef;
  /** Lay the studio's design out on the page. */
  take(def: StudioDef): void;
  say(words: string): void;
}) {
  let list: Design[] = [], loaded = false, sent = false;
  const button = document.createElement("button");
  button.type = "button"; button.className = "go"; button.id = "put-back"; button.hidden = true;
  button.textContent = "Put back in the studio";
  // beside the start-from line in the page's top row (the old header went into the shared bar)
  const about = document.getElementById("about");
  about?.parentElement?.insertBefore(button, about);

  const net = connect({
    onSnapshot() {}, onOp() {}, onLive() {}, onGone() {}, onTakeBytes() {},
    onChat() {},
    onStatus(s) { if (s.state === "full") deps.say("This studio is full: try again in a moment"); },
    onDesign(m) {
      list = heardDesigns(list, m);
      if (sent && m.t === "designs") { sent = false; deps.say("The leader hasn't let you change this studio's designs"); return; }
      const d = list.find((x) => x.id === deps.id);
      if (!loaded && d) { loaded = true; button.hidden = false; deps.take(d.def); }
      else if (!loaded && m.t === "designs") deps.say("That design isn't in this studio any more");
    },
    hello: () => ({ key: myKey(), name: deps.name }),
    token: deps.token,
  });

  button.addEventListener("click", () => {
    const d = list.find((x) => x.id === deps.id);
    if (!d) return;
    sent = true;
    net.design({ t: "design-put", design: { ...d, def: structuredClone(deps.layout()), at: Date.now() } });
    deps.say(`${d.name} is back in the studio`);
  });
}
