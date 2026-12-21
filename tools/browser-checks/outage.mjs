// Was passiert, wenn Supabase nicht erreichbar ist oder das Handy kein Netz hat?
// Stoppt dafür kurz das Gateway der lokalen Testumgebung (tools/local-supabase) und
// startet es danach wieder. Nur gegen die lokale Umgebung laufen lassen.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BASE,
  EMAIL,
  PASSWORD,
  SHOTS,
  check,
  checkRules,
  launchBrowser,
  login,
  phone,
  sessionCookie,
  sleep,
  summary,
} from "./lib.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const stackHome =
  process.env.LOCAL_SUPABASE_HOME ??
  path.join(os.homedir(), ".cache", "maurice-wein-depot", "local-supabase");
const startScript = path.join(here, "..", "local-supabase", "start.sh");

const browser = await launchBrowser();
const context = await browser.newContext(phone());
const page = await context.newPage();
await login(page);
await page.getByText("Uetikon").waitFor();
const cookieBefore = await sessionCookie(context);

console.log("— Supabase nicht erreichbar —");
let gatewayPid;
try {
  gatewayPid = Number(readFileSync(path.join(stackHome, "run", "gateway.pid"), "utf8"));
} catch {
  console.error("Die lokale Testumgebung läuft nicht. Zuerst tools/local-supabase/start.sh aufrufen.");
  process.exit(2);
}
process.kill(gatewayPid);
await sleep(1);
try {
  await page.reload();
  await page.getByRole("heading", { name: "Das hat nicht geklappt" }).waitFor({ timeout: 20_000 });
  check("Angemeldet: bleibt auf der Seite, keine Umleitung zum Login", page.url() === `${BASE}/`, page.url());
  check("Verständlicher Hinweis mit «Nochmals versuchen»", await page.getByRole("button", { name: "Nochmals versuchen" }).isVisible());
  check(
    "Kopfzeile und Tab-Leiste bleiben stehen",
    (await page.locator("header").isVisible()) && (await page.locator("nav a").count()) === 4,
  );
  await checkRules(page, "Fehleranzeige");
  await page.screenshot({ path: path.join(SHOTS, "stoerung.png") });
  check("Sitzungs-Cookie bleibt unangetastet", (await sessionCookie(context)) === cookieBefore);

  const stranger = await browser.newContext(phone());
  const strangerPage = await stranger.newPage();
  await strangerPage.goto(`${BASE}/`);
  check("Nicht angemeldet: Login-Seite erscheint", strangerPage.url() === `${BASE}/login`, strangerPage.url());
  await strangerPage.getByLabel("E-Mail-Adresse").fill(EMAIL);
  await strangerPage.getByLabel("Passwort", { exact: true }).fill(PASSWORD);
  await strangerPage.getByRole("button", { name: "Anmelden" }).click();
  await strangerPage.getByRole("alert").filter({ hasText: /Keine Verbindung zum Server/ }).waitFor({ timeout: 20_000 });
  check(
    "Anmelden während der Störung: klare Meldung, Eingabe bleibt stehen",
    (await strangerPage.getByLabel("E-Mail-Adresse").inputValue()) === EMAIL,
  );
  await strangerPage.screenshot({ path: path.join(SHOTS, "login-stoerung.png") });
  await stranger.close();

  const api = await page.request.get(`${BASE}/api/scan`);
  check("API während der Störung: 401 statt Durchlass", api.status() === 401, String(api.status()));
} finally {
  console.log("  … Gateway wieder starten");
  execFileSync(startScript, { stdio: "ignore" });
}

console.log("— Wieder erreichbar —");
await page.getByRole("button", { name: "Nochmals versuchen" }).click();
await page.getByText("Uetikon").waitFor({ timeout: 20_000 });
check("«Nochmals versuchen» lädt die Seite, weiterhin angemeldet", page.url() === `${BASE}/`);

console.log("— Handy ohne Netz —");
const offline = await browser.newContext(phone());
const offlinePage = await offline.newPage();
await offlinePage.goto(`${BASE}/login`);
await offlinePage.waitForLoadState("networkidle");
await offlinePage.getByLabel("E-Mail-Adresse").fill(EMAIL);
await offlinePage.getByLabel("Passwort", { exact: true }).fill(PASSWORD);
await offline.setOffline(true);
await offlinePage.getByRole("button", { name: "Anmelden" }).click();
await offlinePage.getByRole("alert").filter({ hasText: /Keine Verbindung/ }).waitFor({ timeout: 5_000 });
check(
  "Login ohne Netz: sofort Klartext, Eingaben bleiben stehen",
  (await offlinePage.getByLabel("E-Mail-Adresse").inputValue()) === EMAIL &&
    (await offlinePage.getByLabel("Passwort", { exact: true }).inputValue()) === PASSWORD,
);
await offline.setOffline(false);
await offlinePage.getByRole("button", { name: "Anmelden" }).click();
await offlinePage.waitForURL(`${BASE}/`, { timeout: 15_000 });
check("Netz wieder da: Anmelden klappt ohne Neueingabe", offlinePage.url() === `${BASE}/`);

await browser.close();
summary();
