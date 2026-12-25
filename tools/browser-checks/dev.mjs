// Entwicklungsmodus: startet selbst «next dev», klickt sich einmal durch die App und prüft,
// dass weder der Server noch der Browser etwas meldet. Next.js zeigt manche Probleme nur hier
// oder nur in der Ausgabe des Servers (z. B. beim Vorab-Rendern) – der Build läuft trotzdem durch.
// Es darf kein anderer «next dev» für dieses Projekt laufen.
//
// Zwei Konten: das leere (TEST_EMAIL) für die Tabs und das Formular, das mit den Beispielweinen
// aus «npm run seed» (SEED_EMAIL) für Keller, Wein und Bearbeiten. Gespeichert wird nichts.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  EMAIL,
  PASSWORD,
  answer,
  cellarReady,
  check,
  launchBrowser,
  phone,
  serverComplaints,
  sleep,
  summary,
} from "./lib.mjs";

const CELLAR_EMAIL = process.env.SEED_EMAIL ?? "keller@example.com";
const CELLAR_PASSWORD = process.env.SEED_PASSWORD ?? "nur-lokal-zum-testen";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const port = process.env.DEV_PORT ?? "3210";
const base = `http://localhost:${port}`;

let output = "";
const server = spawn(
  process.execPath,
  [path.join(root, "node_modules", "next", "dist", "bin", "next"), "dev", "-p", port],
  { cwd: root, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } },
);
server.stdout.on("data", (chunk) => (output += chunk));
server.stderr.on("data", (chunk) => (output += chunk));

let browser;
try {
  for (let waited = 0; !output.includes("Ready in"); waited++) {
    if (waited > 60 || server.exitCode !== null) {
      throw new Error(`«next dev» ist nicht gestartet:\n${output}`);
    }
    await sleep(1);
  }

  browser = await launchBrowser();
  const messages = [];
  // Erster Aufruf übersetzt die Seiten – darum die langen Wartezeiten.
  const patient = { timeout: 120_000 };

  /** Neues Handy, angemeldet mit dem angegebenen Konto. Meldungen des Browsers werden gesammelt. */
  async function signedIn(email, password) {
    const page = await (await browser.newContext(phone())).newPage();
    page.setDefaultTimeout(patient.timeout);
    page.on("pageerror", (error) => messages.push(String(error)));
    page.on("console", (message) => {
      if (["error", "warning"].includes(message.type())) messages.push(message.text());
    });
    await page.goto(`${base}/login`, patient);
    await page.getByLabel("E-Mail-Adresse").fill(email);
    await page.getByLabel("Passwort", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Anmelden" }).click();
    await page.waitForURL(`${base}/`, patient);
    await cellarReady(page, patient);
    return page;
  }
  // Das Dev-Werkzeug von Next.js sitzt unten links über dem Tab «Keller».
  // Es bleibt sichtbar, soll aber keine Klicks abfangen.
  const releaseDevTools = (target) =>
    target.evaluate(() => {
      const portal = document.querySelector("nextjs-portal");
      if (portal) portal.style.pointerEvents = "none";
    });
  // Next behält verlassene Seiten unsichtbar im Dokument. Gesucht wird nur, was zu sehen ist.
  const seen = (locator) => locator.filter({ visible: true });

  const page = await signedIn(EMAIL, PASSWORD);

  for (const [tab, label] of [["Merkliste", "Merkliste"], ["Gläser", "Glas-Finder"], ["Mehr", "Einstellungen"], ["Keller", "Keller"]]) {
    await releaseDevTools(page);
    await page.locator("nav").getByRole("link", { name: tab, exact: true }).click();
    await page.getByRole("heading", { level: 1, name: label }).waitFor(patient);
    await sleep(1.5);
  }
  await page.goto(`${base}/einstellungen`, patient);
  await page.getByText(EMAIL).waitFor(patient);
  await sleep(2);
  check("Login und alle vier Tabs im Entwicklungsmodus", true);

  // Wein erfassen: vom Keller aus ins Formular, Empfehlung beim Tippen, Entwurf, abbrechen.
  // («Abbrechen» führt dorthin zurück, woher man kam – darum nicht per Direktaufruf.)
  await releaseDevTools(page);
  await page.locator("nav").getByRole("link", { name: "Keller" }).click();
  // Der Scan-Knopf steht immer da: erst antippen, wenn der Keller wirklich offen ist.
  await page.waitForURL(`${base}/`, patient);
  await cellarReady(page, patient);
  await page.getByRole("link", { name: "Scan: Wein erfassen", exact: true }).click();
  await page.getByRole("heading", { level: 1, name: "Wein erfassen" }).waitFor(patient);
  // Seit Phase 4 beginnt «Wein erfassen» mit dem Foto.
  await seen(page.getByRole("button", { name: "Ohne Foto erfassen", exact: true })).click(patient);
  await seen(page.getByLabel("Name des Weins", { exact: true })).fill("Nur zum Prüfen");
  await seen(page.locator("label").filter({ hasText: /^Rot$/ })).click();
  await page.getByText("Nicht auf Riedels Liste. Beim Speichern sucht die App das ähnlichste Glas.").first().waitFor(patient);
  await sleep(1);
  await releaseDevTools(page);
  await page.getByRole("button", { name: "Abbrechen", exact: true }).click();
  await answer(page.getByRole("button", { name: "Ja, verwerfen", exact: true }));
  await page.waitForURL(`${base}/`, patient);
  // Ein Wein, den es nicht gibt
  await page.goto(`${base}/wein/00000000-0000-4000-8000-000000000000`, patient);
  await page.getByRole("heading", { level: 1, name: "Diesen Wein gibt es nicht mehr" }).waitFor(patient);
  await sleep(1.5);
  check("Formular «Wein erfassen» und ein Wein, den es nicht gibt", true);

  // Keller mit Weinen, ein Wein, entnehmen und zurücklegen, bearbeiten
  const cellar = await signedIn(CELLAR_EMAIL, CELLAR_PASSWORD);
  const cards = cellar.getByRole("main").getByRole("listitem").getByRole("link");
  if ((await cards.count()) === 0) {
    check(`Das Konto ${CELLAR_EMAIL} hat die Beispielweine (sonst: npm run seed -- --reset)`, false);
  } else {
    await releaseDevTools(cellar);
    await cards.first().click({ position: { x: 32, y: 32 } });
    // Ohne Flasche am ersten Lagerort ist dessen «−» gesperrt: das erste bedienbare nehmen.
    const minus = cellar.getByRole("button", { name: /^Eine Flasche in .+ entnehmen$/, disabled: false }).first();
    await minus.waitFor(patient);
    await releaseDevTools(cellar);
    const booked = async (act) => {
      const reply = cellar.waitForResponse((response) => response.request().method() === "POST", patient);
      await act();
      await (await reply).finished();
    };
    await booked(() => minus.click());
    await booked(() => cellar.getByRole("button", { name: "Rückgängig", exact: true }).click());
    await releaseDevTools(cellar);
    await cellar.getByRole("link", { name: "Bearbeiten", exact: true }).click();
    await cellar.getByRole("heading", { level: 1, name: "Wein bearbeiten" }).waitFor(patient);
    await seen(cellar.getByLabel("Jahrgang", { exact: true })).waitFor(patient);
    await sleep(1.5);
    await releaseDevTools(cellar);
    await cellar.getByRole("button", { name: "Abbrechen", exact: true }).click();
    await minus.waitFor(patient);
    await sleep(1.5);
    check("Keller mit Weinen, ein Wein, «−» und «Rückgängig», Bearbeiten", true);
  }

  check("Browser meldet nichts", messages.length === 0, messages.slice(0, 3).join(" | ").slice(0, 600));
  const complaints = serverComplaints(output);
  check("«next dev» meldet nichts", complaints.length === 0, complaints.slice(0, 3).join(" | ").slice(0, 600));
} catch (error) {
  check("Ablauf im Entwicklungsmodus", false, String(error).slice(0, 1200));
} finally {
  await browser?.close();
  server.kill();
}
summary();
