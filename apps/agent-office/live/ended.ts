// #4663: a worker's agent can be gone while the office still holds its terminal and shows it `done`, and a prompt typed
// to it then goes nowhere. The patched worker manager (scripts/ended.ts) asks this before it types into a terminal.

/** Whether process `pid` has gone. 0 (not known yet) and one that belongs to another user (EPERM) count as running. */
export function gone(pid: number | undefined): boolean {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (e) {
    return e instanceof Error && "code" in e && e.code === "ESRCH";
  }
}

/**
 * What's typed into an agent's terminal, less Ctrl+Z. Claude Code takes Ctrl+Z as "suspend me, the shell will `fg` me", but
 * a worker's agent has no shell around it: it stopped reading keys for good, still alive and not even in state T, so
 * neither `gone` nor the reaper saw it. Ctrl+Z sends SIGCONT instead, which does nothing to a running agent and brings
 * back one that was suspended before this fix.
 */
export function noSuspend(data: string, pid: number | undefined): string {
  if (!data.includes("\x1a")) return data;
  if (pid) try { process.kill(pid, "SIGCONT"); } catch {}
  return data.replaceAll("\x1a", "");
}
