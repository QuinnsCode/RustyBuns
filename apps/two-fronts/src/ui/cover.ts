// The full-screen pages over the game: the dialog (the title among them), the pause menu and the vote. While one is
// up, the game under it is inert: no Tab, no screen reader and no click gets to a button nobody can see.
const COVERS = "#modal, #pause, #vote";
const UNDER = ".war-room, .battle, #controls-host";

/** Shows or hides a full-screen page. The game is live again before this returns, so focus can go straight back to it. */
export function cover(page: HTMLElement, on: boolean) {
  page.hidden = !on;
  const covered = [...document.querySelectorAll<HTMLElement>(COVERS)].some((p) => !p.hidden);
  for (const part of document.querySelectorAll<HTMLElement>(UNDER)) part.inert = covered;
}
