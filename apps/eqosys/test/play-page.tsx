// /play/<id>'s page as HTML, for a test that serves it without rwsdk (apps/codesplitter/test/play-rig.ts): React is this app's.
import type { ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlayPage } from "../src/app/play.tsx";

export const drawPlay = (props: ComponentProps<typeof PlayPage>) => renderToStaticMarkup(<PlayPage {...props} />);
