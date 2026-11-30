// The links at the bottom of the landing (ProfilePage.ts) and of the About, Your data and Privacy pages (about.ts): one
// list for all.
export const FOOT_LINKS: readonly (readonly [string, string])[] = [
  ["Home", "/"],
  ["About", "/about"],
  ["Your data", "/your-data"],
  ["Privacy", "/privacy"],
  ["Source on GitHub", "https://github.com/QuinnsCode/RustyBuns/tree/main/apps/agentworld"],
  ["Rusty Buns", "https://github.com/QuinnsCode/RustyBuns"],
];
export const MAKER = { name: "QNTBR", href: "https://qntbr.com" };
/** The owner's contact, as plain words to put off scanners: never a mailto link or an @-joined address (owner). */
export const CONTACT = "theqntbr@gmail dot com";
export const TAGLINE = "You connect. Your AI is the artist.";
/** Always this year. */
export const copyright = () => `© ${new Date().getFullYear()}`;
