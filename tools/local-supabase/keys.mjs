// Erzeugt die beiden API-Keys (anon und service_role) als HS256-JWT.
// Aufruf: node keys.mjs <jwt-secret> <anon|service_role>
import { createHmac } from "node:crypto";

const [secret, role] = process.argv.slice(2);
if (!secret || !["anon", "service_role"].includes(role)) {
  console.error("Aufruf: node keys.mjs <jwt-secret> <anon|service_role>");
  process.exit(1);
}
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const body = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
  iss: "supabase-local",
  role,
  iat: 1700000000,
  exp: 2000000000,
})}`;
const signature = createHmac("sha256", secret).update(body).digest("base64url");
console.log(`${body}.${signature}`);
