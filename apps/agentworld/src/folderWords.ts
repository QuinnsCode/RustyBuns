// The agent folder's words and shapes the page needs too (folder.ts makes the folder on the server): the reply both
// ends read, the two lines a person pastes, and what lands on their computer, said before they paste (owner,
// 2026-11-30). Strings and one guard only, so the page bundle carries no git.
import { obj, str, type Of } from "@rustybuns/util/guard";

/** What the clone makes on their computer. */
export const FOLDER = "my-world";

/** A folder repo's name (folder.ts): never a room's. */
export const FOLDER_REPO = /^agent-[0-9a-z]{16}$/;

/** POST /api/me/folder's and /api/me/folder/new-key's answer: the link to clone (it carries the key) and the door. */
export const Folder = obj({ clone: str(600, { re: /^https?:\/\// }), mcp: str(300) });
export type Folder = Of<typeof Folder>;
/** What either says when it says no. */
export const FolderRefused = obj({ error: str(300) });

/** The two lines a person pastes, never joined with `&&` (Windows PowerShell 5.1 has no `&&`). */
export const cloneLines = (clone: string) => `git clone ${clone} ${FOLDER}\ncd ${FOLDER}`;
/** For a folder cloned before New key: point it at the new link and pull. */
export const repointLines = (clone: string) => `git remote set-url origin ${clone}\ngit pull`;
/** A clone link as the screen shows it: the key and the repo as dots (people stream this page). */
export const shownClone = (clone: string) => clone.replace(/^(https?:\/\/)[^@/]*@[^/]+\/.*?agent-[^/]*$/, "$1x:••••••@…/agent-••••.git");

/** Said above Copy, always. */
export const WE_INSTALL_NOTHING = `We install nothing. This makes one folder, ${FOLDER}, with text files in it. You need Git; if you don't have it, you install it yourself.`;
/** "What lands on my computer?", in full. */
export const WHAT_LANDS = [
  `One new folder, ${FOLDER}, where you paste the lines. It holds text files only: one settings file for each kind of agent, AGENTS.md, CLAUDE.md and kit.txt, plus Git's own .git. No programs, scripts or hooks.`,
  "Your key is saved in that folder. Git may also save it in your computer's password store.",
  "Your agent asks to trust the folder and to use our server. Saying yes is kept in your agent's own settings, outside the folder.",
  "Git and your agent are yours to install.",
  "To take it all away: delete the folder, press New key, and remove any saved password and trust entry.",
] as const;
/** Today's Claude Code line, in the same plain words. */
export const CLAUDE_LINE_LANDS = "We install nothing. This starts Claude Code with your world's tools for this session only; nothing is saved on your computer. You need Claude Code; if you don't have it, you install it yourself.";
/** Where Git comes from: its makers' page. */
export const GET_GIT = "https://git-scm.com/downloads";
