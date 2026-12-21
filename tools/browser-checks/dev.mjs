// Entwicklungsmodus: startet selbst «next dev», klickt sich einmal durch die App und prüft,
// dass weder der Server noch der Browser etwas meldet. Next.js zeigt manche Probleme nur hier
// oder nur in der Ausgabe des Servers (z. B. beim Vorab-Rendern) – der Build läuft trotzdem durch.
// Es darf kein anderer «next dev» für dieses Projekt laufen.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { EMAIL, PASSWORD, check, launchBrowser, phone, serverComplaints, sleep, summary } from "./lib.mjs";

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
  const page = await (await browser.newContext(phone())).newPage();
  const messages = [];
  page.on("pageerror", (error) => messages.push(String(error)));
  page.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) messages.push(message.text());
  });
  // Das Dev-Werkzeug von Next.js sitzt unten links über dem Tab «Keller».
  // Es bleibt sichtbar, soll aber keine Klicks abfangen.
  const releaseDevTools = () =>
    page.evaluate(() => {
      const portal = document.querySelector("nextjs-portal");
      if (portal) portal.style.pointerEvents = "none";
    });

  // Erster Aufruf übersetzt die Seiten – darum die langen Wartezeiten.
  const patient = { timeout: 120_000 };
  await page.goto(`${base}/login`, patient);
  await page.getByLabel("E-Mail-Adresse").fill(EMAIL);
  await page.getByLabel("Passwort", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await page.waitForURL(`${base}/`, patient);
  await page.getByText("Uetikon").waitFor(patient);

  for (const label of ["Merkliste", "Glas-Finder", "Einstellungen", "Keller"]) {
    await releaseDevTools();
    await page.locator("nav").getByRole("link", { name: label }).click();
    await page.getByRole("heading", { level: 1, name: label }).waitFor(patient);
    await sleep(1.5);
  }
  await page.goto(`${base}/einstellungen`, patient);
  await page.getByText(EMAIL).waitFor(patient);
  await sleep(2);
  check("Login und alle vier Tabs im Entwicklungsmodus", true);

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
