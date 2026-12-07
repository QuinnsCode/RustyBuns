# Post-quantum: where RSA and elliptic curves are still used

Started 2026-12-02. That day ONCD, NSA and CISA put out a joint statement: AI companies have found things
"that impact the security of some cryptography currently in use". It names no algorithm and gives no deadline,
but it points to EO 14412 and the move to post-quantum. Cloudflare's lead is to treat everything on RSA or elliptic
curves (ECC) as already broken. This note lists where the repo still uses them and what can move.

## Two kinds of risk

- **Key exchange (encryption)** is the urgent one. Someone can record traffic today and decrypt it once a quantum
  computer (or a new attack) breaks the curve. The fix is a hybrid exchange: ML-KEM (or NTRU Prime) together with
  X25519, so it stays safe as long as either half holds.
- **Signatures** can only be forged while the attack is live, so recorded traffic doesn't help an attacker. But a
  long-lived public key, like a JWKS, is enough to rebuild the private key. Short token lifetimes don't protect against that.

## Where we stand

| Where | What | Status |
|---|---|---|
| All Workers traffic (HTTPS, WebSockets) | TLS at Cloudflare's edge | Hybrid X25519 + ML-KEM is already on for every browser that offers it. Nothing to do. |
| codeSplitter ssh gate (`apps/codesplitter/ssh`) | sshd key exchange | **Post-quantum only** (`mlkem768x25519-sha256`, `sntrup761x25519-sha512`). Alpine 3.22 gives OpenSSH 10.0. Clients need OpenSSH 9.0 or newer. |
| codeSplitter ssh gate | Host key and user keys (ed25519, ECDSA, RSA) | Waits on OpenSSH: it has no post-quantum signature keys yet. Recorded sessions stay safe because the key exchange is post-quantum. |
| eqosys sign-in tokens (`packages/util/src/token.ts`) | ES256 (ECDSA P-256) and ML-DSA-44 JWTs and the JWKS | Built (#6958): with `EQOSYS_PQ_SIGNING_KEY` set, every token carries both signatures and apps want both (`require` in the JWKS). Off until the owner sets the key, after the apps and Qlave run the new verifier. Then ES256 is dropped. |
| DPoP proof keys (`packages/util/src/secrets.ts`) | ECDSA P-256 | RFC 9449 has no post-quantum algorithm yet. Moves together with the tokens. |
| Qlave tickets (`apps/eqosys/src/qollab/qlave.ts`) | Through `token.ts` | Signed like the tokens. Qlave (qlave.dev, outside this repo) must read four-part tokens before the key is set. |
| Sign in with Apple / Google (`apps/eqosys/src/jwks.ts`, `apple.ts`, `scripts/apple-secret.ts`) | RS256 and ES256 | The provider picks the algorithm. Nothing we can change. |

## Not checked

- Outbound TLS from Bun (desktop hosts, scripts): whether Bun's BoringSSL offers X25519MLKEM768 by default.
- Deploys outside Cloudflare (Railway, Fly) and the native iOS app's TLS.
