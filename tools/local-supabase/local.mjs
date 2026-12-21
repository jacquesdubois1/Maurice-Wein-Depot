// Zugang zur lokalen Umgebung für die Skripte unter tools/: liest die Schlüssel, die
// start.sh abgelegt hat, und meldet sich als ein Test-Konto an. Arbeitet nur gegen
// 127.0.0.1 bzw. localhost – bei jeder anderen Adresse bricht es ab.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const envFile =
  process.env.LOCAL_SUPABASE_ENV ??
  `${process.env.LOCAL_SUPABASE_HOME ?? `${process.env.HOME}/.cache/maurice-wein-depot/local-supabase`}/env`;

let env;
try {
  env = Object.fromEntries(
    readFileSync(envFile, "utf8")
      .split("\n")
      .filter((line) => line.includes("="))
      .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
  );
} catch {
  console.error(`${envFile} fehlt. Läuft die lokale Umgebung? Siehe tools/local-supabase/README.md.`);
  process.exit(2);
}

export const url = env.NEXT_PUBLIC_SUPABASE_URL;
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url ?? "")) {
  console.error(`Dieses Skript ist nur für die lokale Umgebung gedacht, nicht für ${url}.`);
  process.exit(2);
}

const options = { auth: { persistSession: false, autoRefreshToken: false } };

export function fail(what, error) {
  console.error(`${what}: ${error?.code ?? ""} ${error?.message ?? error}`.trim());
  process.exit(1);
}

/**
 * Meldet sich als das Konto an und legt es vorher an, falls es fehlt (wie im Dashboard:
 * «Add user» mit bestätigter E-Mail). Gibt einen Client zurück, der wie die App unter
 * Row Level Security arbeitet, und die Standard-Lagerorte des Kontos nach Namen.
 */
export async function account(email, password) {
  const admin = createClient(url, env.LOCAL_SUPABASE_SERVICE_KEY, options);
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error && created.error.code !== "email_exists") fail("Konto nicht angelegt", created.error);

  const client = createClient(url, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, options);
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) fail(`Anmeldung als ${email} fehlgeschlagen`, login.error);

  const locations = await client.rpc("ensure_default_locations");
  if (locations.error) fail("Lagerorte nicht angelegt", locations.error);
  const place = Object.fromEntries(locations.data.map((location) => [location.name, location.id]));
  return { client, place };
}

/** Löscht alle Weine (samt Bestand) und alle Glas-Regeln des angemeldeten Kontos. */
export async function wipe(client) {
  const wines = await client.from("wines").delete().not("id", "is", null);
  if (wines.error) fail("Weine nicht gelöscht", wines.error);
  const rules = await client.from("glass_rules").delete().not("id", "is", null);
  if (rules.error) fail("Regeln nicht gelöscht", rules.error);
}
