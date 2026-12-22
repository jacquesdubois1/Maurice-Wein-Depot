// Zugang zur lokalen Umgebung für die Skripte unter tools/: liest die Schlüssel, die
// start.sh abgelegt hat, und meldet sich als ein Test-Konto an. Arbeitet nur gegen
// 127.0.0.1 bzw. localhost – bei jeder anderen Adresse bricht es ab.
import { execFileSync } from "node:child_process";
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

/**
 * SQL direkt in der lokalen Datenbank, ohne Row Level Security – für das, was die App
 * selbst nicht darf (Zähler des Tageslimits stellen, Dateien im Storage zählen). Werte
 * gehen als psql-Variablen mit (:'name'), nie als Text im SQL. Gibt die Zeilen zurück
 * (eine Spalte, als Text).
 */
export function sql(statements, variables = {}) {
  const args = ["-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1"];
  for (const [name, value] of Object.entries(variables)) args.push("-v", `${name}=${value}`);
  args.push(env.LOCAL_SUPABASE_DB_URL);
  const output = execFileSync("psql", args, { input: statements, encoding: "utf8" });
  return output.split("\n").filter((line) => line !== "");
}

/** Die Fotos des Kontos im Bucket `labels` (Pfade), gelesen an der App vorbei. */
export function storedPhotos(userId) {
  return sql(
    `select name from storage.objects where bucket_id = 'labels' and name like :'prefix' order by name;`,
    { prefix: `${userId}/%` },
  );
}

/** Stellt den Zähler der KI-Aufrufe von heute (über alle Konten) auf `count`. */
export function setAiCalls(userId, count) {
  sql(
    `delete from public.ai_usage where day = (now() at time zone 'Europe/Zurich')::date;
     insert into public.ai_usage (user_id, day, call_count)
     select :'user'::uuid, (now() at time zone 'Europe/Zurich')::date, :'count'::integer
     where :'count'::integer > 0;`,
    { user: userId, count: String(count) },
  );
}

/** KI-Aufrufe von heute über alle Konten. */
export function aiCalls() {
  const rows = sql(
    `select coalesce(sum(call_count), 0) from public.ai_usage where day = (now() at time zone 'Europe/Zurich')::date;`,
  );
  return Number(rows[0] ?? 0);
}

/**
 * Löscht alle Weine (samt Bestand), die Merkliste, alle Glas-Regeln und alle Fotos des
 * angemeldeten Kontos.
 */
export async function wipe(client) {
  const wines = await client.from("wines").delete().not("id", "is", null);
  if (wines.error) fail("Weine nicht gelöscht", wines.error);
  const wishes = await client.from("wishlist").delete().not("id", "is", null);
  if (wishes.error) fail("Merkliste nicht geleert", wishes.error);
  const rules = await client.from("glass_rules").delete().not("id", "is", null);
  if (rules.error) fail("Regeln nicht gelöscht", rules.error);

  const { data } = await client.auth.getUser();
  const photos = data.user ? storedPhotos(data.user.id) : [];
  if (photos.length > 0) {
    const removed = await client.storage.from("labels").remove(photos);
    if (removed.error) fail("Fotos nicht gelöscht", removed.error);
  }
}
