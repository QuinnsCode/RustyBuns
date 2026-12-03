// The shapes of the two reads a browser module also makes, a folder's listing and a file's lines, in a file that
// imports only the guards, so the page (terminal.ts) checks them with the same guard the Worker writes against.
import { arr, bool, int, nul, obj, opt, str, type Of } from "@rustybuns/util/guard";

/** One row of a tree listing: what GET /api/repos/:o/:r/tree answers in `entries`, and what `listDir` builds. */
export const TreeItem = obj({ name: str(4096), path: str(4096, { min: 0 }), type: str(16) });
export type TreeItem = Of<typeof TreeItem>;
/** What GET /api/repos/:o/:r/tree answers: the tip it read (null on an empty repo) and the folder's entries. */
export const TreeReply = obj({ commit: nul(obj({ hash: str(100) })), entries: arr(TreeItem, 100_000) });

/** A line as `/file` shows it to a reader; a private one is a placeholder (empty text) unless the reader is crew. */
export const FileLine = obj({ id: str(200), text: str(Infinity, { min: 0 }), by: str(200, { min: 0 }), rev: int(0, Number.MAX_SAFE_INTEGER), private: opt(bool()) });
export type FileLine = Of<typeof FileLine>;
/** What `/file` answers, read by `fileLines` in archive.ts. */
export const FileReply = obj({ lines: arr(FileLine, Infinity) });
