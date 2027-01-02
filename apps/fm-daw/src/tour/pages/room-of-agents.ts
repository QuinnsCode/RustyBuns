// Tour page "Built by a room full of agents." (#7509, brief 10): the setup that builds this app. The Learn figure
// `agent-floor` plays the repo's real history: the Tour's own PRs on the Agent Office floor, one PR's CI checks going
// green, and the RustyBuns engine underneath. The feature that landed in that PR (the robot page's `bot-jam`) and the
// amp every door shares (`amp-hear`) are the live proof.
import { pathOf, TOUR_PAGE } from "../../paths.ts";
import type { TourPage } from "../tour.ts";

const REPO = "https://github.com/QuinnsCode/RustyBuns";

export const page: TourPage = {
  id: "room-of-agents",
  order: 10,
  title: "Built by a room full of agents.",
  promise: "This app is written by a floor of AI workers, one desk and one pull request each, while a person sets the direction. Watch the day the Showcase was built.",
  description: "An office floor of AI coding agents builds Qollab Studio: one desk, one PR, checks going green, a page landing on main. Real history from the repo, played as a tune.",
  hero: {
    figure: "agent-floor",
    say: "The floor on the day the Showcase was built, from the real PRs. Tap Hear it: every PR opening is a tap, every merge a chord. Drag the clock to any moment.",
  },
  sections: [
    {
      id: "floor", kicker: "The floor", title: "One worker, one desk, one pull request", figure: "agent-floor", set: { view: "floor", at: "0.85" },
      say: [
        "Each desk is an AI agent in Agent Office (WebDevCody's app): its own copy of the code, its own branch, and one job taken from an issue.",
        "Three of these pages were open at once on three desks. A desk lights when its page is merged and drops onto main below.",
      ],
      why: "Work goes side by side, not in a queue: the Stack it page went from opened to merged in fifteen minutes.",
      more: { name: "The issue these pages came from", href: `${REPO}/issues/7509` },
    },
    {
      id: "green", kicker: "Going green", title: "Nothing lands until the checks say so", figure: "agent-floor", set: { view: "checks" },
      say: [
        "This is PR #7546, the robot page, as it really ran: the type check, the flake check, ten slices of the app's tests in parallel, then the apps check.",
        "Drag the clock or tap Hear it. Each check that passes rings a note; at nine minutes and thirty-nine seconds it merged.",
      ],
      why: "An agent can write fast. The checks are what make fast safe: a red one stops the merge, whoever wrote it.",
      more: { name: "PR #7546 on GitHub", href: `${REPO}/pull/7546` },
    },
    {
      id: "landed", kicker: "It landed", title: "That PR, live in this app", figure: "bot-jam", set: { seats: "robot,friend" },
      say: [
        "Here is what #7546 shipped: a robot drummer and a friend on bass, rendered by the desk's own engine. Tap Play with the band.",
        "Eight seconds after its last check went green, it merged onto main, and onto this page.",
      ],
      why: "What you just watched go green is not a mock-up. It's the thing you're playing.",
      more: { name: "Its own Tour page", href: `${TOUR_PAGE}?page=your-robot` },
    },
    {
      id: "engine", kicker: "The engine", title: "RustyBuns under it all", figure: "agent-floor", set: { view: "stack" },
      say: [
        "Every app in the repo stands on the same packages: shared sockets and guards, the gear models, the circuit solver, on Bun and Vite.",
        "Tap Hear it and the stack builds from the bottom, one chord a layer. The bars are the real size of each, in files.",
      ],
      why: "A part written once is in every app at once, so each new page starts from what the last one built.",
      more: { name: "The repo", href: REPO },
    },
    {
      id: "shared", kicker: "One part, every door", title: "The same amp, wherever you meet it", figure: "amp-hear", set: { knobs: "gain" },
      say: [
        "This amp head is one model in the gear package. The desk, the jam room, Learn and this Tour all play the same one.",
        "Turn the Gain and tap Play: the riff is baked through its real tube stages, right in your browser.",
      ],
      why: "When an agent fixes the amp, every room that has it sounds better the next time it loads.",
      more: { name: "Open the amp", href: pathOf("amps").href },
    },
  ],
  forWho: [
    "Builders who want to see what a floor of AI agents can ship in a day.",
    "People who like to know how the thing they play was made.",
    "Teams thinking about letting agents write code, and wondering what keeps it safe.",
    "Anyone who wants to read the code: the repo is public.",
  ],
  tryIt: {
    name: "Read the repo",
    href: REPO,
    say: "Every page, PR, check and line you saw here is in the open. Start at the issue the Showcase came from, or open any file.",
  },
};
