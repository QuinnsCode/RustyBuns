// A new signing key: prints one private JWK. Paste it straight into 1Password and deploy; apps pick the new kid up
// from /.well-known/jwks.json.
//   bun scripts/keygen.ts        EC P-256, for EQOSYS_SIGNING_KEY (op://eqosys/signing-key/password)
//   bun scripts/keygen.ts --pq   ML-DSA-44, for EQOSYS_PQ_SIGNING_KEY (op://eqosys/pq-signing-key/password, #6958)
import { newKey, newPqKey } from "@rustybuns/util/token";

console.log(process.argv.includes("--pq") ? await newPqKey() : await newKey());
