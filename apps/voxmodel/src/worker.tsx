import { env } from "cloudflare:workers";
import { render, route } from "rwsdk/router";
import { defineApp } from "rwsdk/worker";
import { handleEngines, handleRender } from "./api.ts";
import { Document } from "./app/Document.tsx";
import { setCommonHeaders } from "./app/headers.ts";
import { Home } from "./app/pages/Home.tsx";

const app = defineApp([
  setCommonHeaders(),
  route("/api/engines", () => handleEngines(env)),
  route("/api/render", ({ request }) => handleRender(request, env)),
  render(Document, [route("/", () => <Home />)]),
]);

export default { fetch: app.fetch };
