import { createRoot } from "react-dom/client";
import { eqosys } from "@rustybuns/util/eqosys";
import { App } from "./App.tsx";
import { followTheme } from "./theme.ts";
import { APP, EQOSYS, SIGN_IN_FROM } from "../account.ts";
import { keepScheme } from "../scheme-client.ts";
followTheme();
// your colour scheme (src/scheme.ts): this browser's at once, your account's once eqosys says who you are
const eq = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio" });
const scheme = keepScheme({ token: () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; }, ready: eq.ready });
createRoot(document.getElementById("root")!).render(<App scheme={scheme} />);
