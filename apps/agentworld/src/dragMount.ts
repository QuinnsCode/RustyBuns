// The title bar's mount: while it is on screen, its console can be moved by it (drag.ts).
import { Mount } from "@effect/ui";
import { Effect, Schema } from "effect";
import { draggable } from "./drag.ts";

export const DragConsole = Mount.make("DragConsole", { args: { room: Schema.String } }, (bar, { room }) =>
  Effect.acquireRelease(Effect.sync(() => (bar instanceof HTMLElement ? draggable(bar, `agentworld:console:${room}`) : () => {})),
    (off) => Effect.sync(off)).pipe(Effect.andThen(Effect.never)));
