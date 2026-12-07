// Post-quantum tokens (#6958): ES256 and ML-DSA-44 both on a token while eqosys signs with both, then ES256 dropped.
import { expect, test } from "bun:test";
import { check, obj, str } from "../src/guard.ts";
import { Jwks, jwksOf, newKey, newPqKey, sign, TokenChecker, TOKEN, verify, type Handoff } from "../src/token.ts";

const ISS = "https://eqosys.test", want = { iss: ISS, aud: "park" };
const who: Handoff = { user: { id: "u1", email: "ada@example.com", name: "Ada" }, app: "park", source: "park", access: ["play"] };
const Ec = obj({ kty: str(), crv: str(), x: str(), y: str() }), Pq = obj({ kty: str(), alg: str(), pub: str(2000), priv: str() });
const pubOf = (priv: string) => check(Ec, JSON.parse(priv));
const pqOf = (priv: string) => check(Pq, JSON.parse(priv))!;

test("signed with both: an app wants both signatures, so a token with only the EC one, or a changed ML-DSA one, is refused", async () => {
  const ec = await newKey(), pq = await newPqKey(), both = { EQOSYS_SIGNING_KEY: ec, EQOSYS_PQ_SIGNING_KEY: pq };
  const jwks = await jwksOf(both);
  expect(jwks.require).toEqual(["ES256", "ML-DSA-44"]);
  const token = (await sign(both, ISS, who))!;
  expect(token.split(".")).toHaveLength(4);
  expect(TOKEN.test(token)).toBe(true);
  expect(await verify(token, jwks, want)).toMatchObject({ sub: "u1", access: ["play"] });

  // What someone who rebuilt the EC key from the JWKS can make: an ES256-only token. Refused while ML-DSA is required.
  const ecOnly = (await sign({ EQOSYS_SIGNING_KEY: ec }, ISS, who))!;
  expect(await verify(ecOnly, jwks, want)).toBeNull();
  const [h, p, s, m] = token.split(".");
  const flipped = `${m!.slice(0, 10)}${m![10] === "A" ? "B" : "A"}${m!.slice(11)}`;
  for (const bad of [`${h}.${p}.${s}`, `${h}.${p}.${s}.${flipped}`, `${h}.${p}.${s}.${s}`]) expect(await verify(bad, jwks, want)).toBeNull();
});

test("ES256 dropped: the EC key retired, an old two-signature token still verifies and a new ML-DSA-only one does too", async () => {
  const ec = await newKey(), pq = await newPqKey();
  const old = (await sign({ EQOSYS_SIGNING_KEY: ec, EQOSYS_PQ_SIGNING_KEY: pq }, ISS, who))!;
  const after = { EQOSYS_PQ_SIGNING_KEY: pq, EQOSYS_PREVIOUS_KEYS: JSON.stringify([pubOf(ec)]) };
  const jwks = await jwksOf(after);
  expect([jwks.keys.map((k) => k.kty), jwks.require]).toEqual([["AKP", "EC"], ["ML-DSA-44"]]);
  const fresh = (await sign(after, ISS, who))!;
  expect(fresh.split(".")).toHaveLength(3);
  // An app's checker, fetching the JWKS the way it does from eqosys.
  const checker = new TokenChecker(ISS, "park", async () => Response.json(jwks));
  expect(await checker.check(old)).toMatchObject({ sub: "u1" });
  expect(await checker.check(fresh)).toMatchObject({ sub: "u1" });
  expect(await checker.check((await sign({ EQOSYS_SIGNING_KEY: ec }, ISS, who))!)).toBeNull();
});

test("a JWKS with a wrong-shape ML-DSA key is not a JWKS: a short public key, another size or type, a stray character", async () => {
  const good = (await jwksOf({ EQOSYS_PQ_SIGNING_KEY: await newPqKey() })).keys[0]!;
  expect(check(Jwks, { keys: [good] })).not.toBeNull();
  if (good.kty !== "AKP") throw new Error("expected an ML-DSA key");
  for (const bad of [{ ...good, pub: good.pub.slice(1) }, { ...good, alg: "ML-DSA-65" }, { ...good, kty: "OKP" }, { ...good, pub: `${good.pub.slice(1)}!` }])
    expect(check(Jwks, { keys: [bad] })).toBeNull();
  // A private key whose seed doesn't make its public key signs nothing.
  const { pub } = pqOf(await newPqKey()), { priv } = pqOf(await newPqKey());
  expect(await sign({ EQOSYS_PQ_SIGNING_KEY: JSON.stringify({ kty: "AKP", alg: "ML-DSA-44", pub, priv }) }, ISS, who)).toBeNull();
});
