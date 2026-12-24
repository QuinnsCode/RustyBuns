// Where a page keeps its eqosys sign-in between visits (#5892): never localStorage, and never the access token.
// What is kept is the page's own key pair (made non-extractable, so no script can read the private half out) and who
// signed in, with a refresh token eqosys bound to that key (DPoP): copied anywhere else, the refresh token spends nowhere.
// In a browser it lives in IndexedDB; with none (a test, an odd webview) in memory only, so the player signs in again
// next visit. On a desktop build the host keeps who signed in in the OS store (`hostVault`, #5886), and the key stays here.
import { Bad, check, maybe, nul, obj, type Guard, type Of } from "./guard.ts";
import { KeptLogin, type ProofAsk } from "./token.ts";

/** Who signed in, as kept: no access token (that lives in memory for its ten minutes). */
export { KeptLogin } from "./token.ts";

export interface Kept {
  /** The page's DPoP key; its private half is non-extractable. */
  key: CryptoKeyPair | null;
  login: KeptLogin | null;
}

export interface Vault {
  load(): Promise<Kept>;
  save(k: Kept): Promise<void>;
  /** A DPoP proof for this request from a key the vault holds itself (a desktop host's), so the page needs no key of its own. */
  prove?(htm: string, url: string): Promise<string>;
}

/** Where a desktop host serves its own page the sign-in it keeps in the OS store (`login` in shell-bun's `serve`). */
export const HOST_LOGIN_PATH = "/__rb/login";
/** GET HOST_LOGIN_PATH: who the OS store has, if anyone. */
export const HostLogin = obj({ login: nul(KeptLogin) });

/**
 * The desktop vault: who signed in, and the DPoP key their refresh token is bound to, live in the host's OS store
 * (macOS Keychain, Credential Manager, Secret Service), and the host signs each proof. The host listens on a new port
 * each launch, so anything in the webview's own storage (a new origin each time) would be lost on a restart.
 * Null on a page no host marked (`<meta name="rb-login">`), so the web build keeps IndexedDB. `send` is fetch; a test
 * passes one that carries the host's cookie.
 */
export function hostVault(opts: { send?: (url: string, init: RequestInit) => Promise<Response>; at?: string; marked?: boolean } = {}): Vault | null {
  const marked = opts.marked ?? (typeof document !== "undefined" && !!document.querySelector?.('meta[name="rb-login"]'));
  if (!marked) return null;
  const send = opts.send ?? fetch, at = opts.at ?? HOST_LOGIN_PATH;
  const sent = async (res: Response) => { if (!res.ok) throw new Error(`the host said ${res.status}`); return res; };
  const json = { "content-type": "application/json" };
  return {
    async load() {
      const res = await send(at, { credentials: "same-origin" });
      return { key: null, login: res.ok ? check(HostLogin, await res.json().catch(() => null))?.login ?? null : null };
    },
    async save(k) {
      await sent(await send(at, k.login
        ? { method: "PUT", credentials: "same-origin", headers: json, body: JSON.stringify(k.login) }
        : { method: "DELETE", credentials: "same-origin" }));
    },
    async prove(htm, url) {
      const ask: Of<typeof ProofAsk> = { htm, url };
      return (await sent(await send(`${at}/proof`, { method: "POST", credentials: "same-origin", headers: json, body: JSON.stringify(ask) }))).text();
    },
  };
}

/** A WebCrypto key, as IndexedDB gives it back (a structured clone keeps it a `CryptoKey`, unextractable as made). */
const Key: Guard<CryptoKey> = (v) => {
  if (typeof CryptoKey !== "undefined" && v instanceof CryptoKey) return v;
  throw new Bad("a CryptoKey");
};
/** What the vault holds: each half read on its own, so a bad key or an older login shape is nothing kept, not an error. */
const Stored = obj({ key: maybe(nul(obj({ privateKey: Key, publicKey: Key }))), login: maybe(nul(KeptLogin)) });
/** A stored value as a `Kept`: anything that isn't one (an older shape, a cleared store) is nothing kept. */
export function keptOf(v: unknown): Kept {
  const got = check(Stored, v);
  return { key: got?.key ?? null, login: got?.login ?? null };
}

/** Kept for as long as the page is open. */
export function memoryVault(): Vault {
  let held: Kept = { key: null, login: null };
  return { load: async () => held, save: async (k) => { held = k; } };
}

/**
 * IndexedDB database `eqosys`, one entry per `name` (the client's prefix); null where the page has no IndexedDB.
 * An open that hasn't answered in `wait` ms fails (#7443), so the sign-in goes on from memory for this page and the next
 * call tries again. A page kept in the back/forward cache keeps its connection and its unanswered opens, so every later
 * open waits behind a page that never runs again (#7372, #7373). So the page lets go as it hides (`pagehide`), opens
 * nothing while hidden, and opens again on its next call once it is back.
 * An open that is to create the database can't be called off before its upgrade starts (#8196): it has no transaction to
 * abort yet. So the database is created from a frame of the page's own, and taking the frame away ends its open.
 */
export function idbVault(name: string, { wait = 3_000 }: { wait?: number } = {}): Vault | null {
  if (typeof indexedDB === "undefined") return null;
  let db: Promise<IDBDatabase> | null = null, held: IDBDatabase | null = null, hidden = false;
  /** The opens not answered yet, each as what calls it off. */
  const asked = new Set<() => void>();
  const left = () => new Error("the page was hidden while IndexedDB opened");
  const letGo = () => {
    db = null;
    for (const callOff of asked) callOff();
    asked.clear();
    held?.close();
    held = null;
  };
  if (typeof addEventListener === "function") {
    addEventListener("pagehide", () => { hidden = true; letGo(); });
    addEventListener("pageshow", () => { hidden = false; });
  }
  const ask = (idb: IDBFactory, frame?: HTMLIFrameElement) => new Promise<IDBDatabase>((ok, no) => {
    const r = idb.open("eqosys", 1);
    const callOff = () => {
      try { r.transaction?.abort(); } catch { /* the creation already ended */ }
      frame?.remove();
      no(left());
    };
    asked.add(callOff);
    r.onupgradeneeded = () => r.result.createObjectStore("kept");
    r.onsuccess = () => { if (asked.delete(callOff)) ok(r.result); else r.result.close(); };
    r.onerror = () => { asked.delete(callOff); no(r.error); };
  });
  /** Makes the database if this browser has none yet, from a frame that can be taken away mid-way. */
  const make = async () => {
    const all = "databases" in indexedDB ? await indexedDB.databases().catch(() => []) : [];
    if (all.some((d) => d.name === "eqosys" && d.version)) return;
    if (hidden) throw left();
    const frame = document.createElement("iframe");
    frame.hidden = true;
    document.documentElement.append(frame);
    try { (await ask(frame.contentWindow!.indexedDB, frame)).close(); } finally { frame.remove(); }
  };
  const open = (): Promise<IDBDatabase> => {
    if (hidden) return Promise.reject(left());
    if (db) return db;
    const mine: Promise<IDBDatabase> = db = new Promise((ok, no) => {
      const fail = (e: unknown) => { clearTimeout(late); if (db === mine) db = null; no(e); };
      const late = setTimeout(() => fail(new Error(`IndexedDB did not answer in ${wait} ms`)), wait);
      // The connection kept is the page's own, not the frame's: a key read through a frame isn't this page's `CryptoKey`.
      (typeof document === "undefined" ? ask(indexedDB) : make().then(() => ask(indexedDB))).then((d) => {
        clearTimeout(late);
        if (db !== mine) { d.close(); no(left()); return; } // given up on, or let go of, meanwhile
        held = d;
        d.onversionchange = letGo; // another page needs the database changed: never stand in its way
        ok(d);
      }, fail);
    });
    return mine;
  };
  const run = <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => open().then((d) => new Promise<T>((ok, no) => {
    const q = f(d.transaction("kept", mode).objectStore("kept"));
    q.onsuccess = () => ok(q.result);
    q.onerror = () => no(q.error);
  }));
  return {
    load: async () => keptOf(await run<unknown>("readonly", (s) => s.get(name))),
    save: async (k) => { await run("readwrite", (s) => s.put(k, name)); },
  };
}
