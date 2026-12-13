// The Full Circle's two stops for a stranger (#7114, #7118), the way they meet them: a maker's deployed draft says on its own Studio row
// to send it to review and has the button there, then says it waits; once listed, a signed-out player's Play leads to a sign-up page
// that names that game and shows its card. Before it is listed, nothing signed out names it.
import { expect, setDefaultTimeout, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Home } from "../src/app/pages.tsx";
import { Login } from "../src/app/Login.tsx";
import { meOf } from "../src/auth.ts";
import { cameFor } from "../src/back.ts";
import { keepDeploy } from "../src/deploys.ts";
import { listing, review, ship } from "../src/listings.ts";
import { studiosOf } from "../src/studios.ts";
import { boot, ORIGIN, PASSWORD } from "./kit.ts";

setDefaultTimeout(30_000);

test("a deployed draft says Send it to review on its row and then waits; Play on it once listed signs up for that game by name", async () => {
  const { conf, call } = await boot();
  const { cookie } = await call("/do/signup", { form: { name: "Ada", email: "ada@example.com", password: PASSWORD } });
  const me = (await meOf(new Request(ORIGIN, { headers: { cookie } }), conf))!;
  await call("/do/studio-make", { form: { name: "Ada Works", kind: "solo" }, cookie });
  const [works] = await studiosOf(conf, me.id);
  const studio = async () => renderToStaticMarkup(<Home counts={new Map()} t0={0} me={me} mine={undefined} hub={null} everyone={null} unlocks={new Map()} tab="studio"
    studios={await studiosOf(conf, me.id)} />);
  // What a signed-out visitor's sign-in page shows, with the cookie Play on the game's page left them (worker.tsx /login).
  const signUp = async (back: string) => {
    const game = await cameFor(new Request(`${ORIGIN}/login`, { headers: { cookie: back } }), conf);
    return renderToStaticMarkup(<Login ask={null} me={null} social={[]} t0={0} opens="new" game={game ?? undefined} />);
  };

  // New game keeps a draft with no site yet: the row says to deploy it first.
  await call("/do/new-game", { form: { studio: works!.id, starter: "comet-cup", title: "Comet Cup" }, cookie });
  expect(await studio()).toContain("Next: deploy it, then send it to review.");

  // codeSplitter reports its first deploy (eq_listing_ship): the row says so and has the button, outside Change it.
  expect((await ship(conf, me.id, "comet-cup", "https://comet-cup.example")).ok).toBe(true);
  await keepDeploy(conf, { app: "comet-cup", stage: "production", version: "0.0.1", at: Date.now() });
  const deployed = await studio();
  expect(deployed).toContain("Deployed. Next: send it to review, so everyone can find it in the Library.");
  // React 19 writes a form's method and action after its other attributes: each is looked for anywhere in the tag.
  expect(deployed).toMatch(/<form(?=[^>]*\smethod="post")(?=[^>]*\saction="\/do\/listing-send")(?=[^>]*\saria-label="Send Comet Cup to review")[^>]*>.*?<button[^>]*>Send it to review<\/button><\/form><\/div>/);

  // A draft's name never shows signed out, even to a hand-made way back.
  const shut = await call("/app/comet-cup/signin");
  expect(shut.cookie).toBe("");
  expect(await signUp("eqosys.back=/app/comet-cup")).not.toContain("Comet Cup");

  // Pressed: the row waits for review, and still says nothing signed out.
  expect((await call("/do/listing-send", { form: { studio: works!.id, id: "comet-cup" }, cookie })).to).toBe("/?tab=studio");
  const waiting = await studio();
  expect(waiting).toContain("Waiting for review.");
  expect(waiting).not.toContain(">Send it to review<");
  expect(await signUp("eqosys.back=/app/comet-cup")).not.toContain("Comet Cup");

  // Listed: the row says where players find it, and Play on its page leads to a sign-up that names it, with its card, not four others.
  // Listing takes the `at` the reviewer read, so a game changed after the read is not listed unread.
  expect((await review(conf, "comet-cup", "list", "", (await listing(conf, "comet-cup"))?.at)).ok).toBe(true);
  expect(await studio()).toContain('Listed: players find it in the Library and on <a href="/app/comet-cup">its page</a>.');
  const play = await call("/app/comet-cup/signin");
  const page = await signUp(play.cookie);
  expect(page).toContain("Sign up to play Comet Cup.");
  expect(page).toContain("One account for every QNTBR app, starting with <b>Comet Cup</b>.");
  expect(page).toMatch(/<a class="came" href="\/app\/comet-cup" aria-label="The game you came for: Comet Cup">/);
  expect(page).not.toContain('aria-label="What eqosys is"');
  // Someone who came to eqosys itself still gets the house games to play first.
  expect(await signUp("")).toContain('aria-label="What eqosys is"');
});
