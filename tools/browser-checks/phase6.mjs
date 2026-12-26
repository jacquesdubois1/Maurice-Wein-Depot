// Phase 6 im Handy-Browser: Glas-Finder, Einstellungen (Lagerorte, Glas-Regeln,
// Schriftgrösse, CSV-Export), die installierbare App (Manifest, Service Worker, Hinweis
// ohne Verbindung) und der Keep-alive-Aufruf (SPEC §4, §8, §10).
//
// Die KI ist der lokale Stellvertreter (tools/local-gemini/server.mjs). Arbeitet im eigenen
// Konto einst@example.com (änderbar mit SETTINGS_EMAIL) und räumt es zu Beginn und am Ende
// auf. Für den Keep-alive muss die App mit CRON_SECRET laufen; derselbe Wert steht hier in
// CRON_SECRET (Standard: der Wert aus der lokalen .env.local).
// Aufruf und Voraussetzungen: siehe README.md in diesem Ordner.
import { readFileSync } from "node:fs";

import { account, setAiCalls, sql, storedPhotos, wipe } from "../local-supabase/local.mjs";
import { BAROLO_LABEL, labelPhoto } from "./labels.mjs";
import {
  BASE,
  PASSWORD,
  SCALE,
  answer,
  check,
  checkRules,
  launchBrowser,
  login,
  phone,
  screenshot,
  serverComplaints,
  sleep,
  summary,
} from "./lib.mjs";

const EMAIL = process.env.SETTINGS_EMAIL ?? "einst@example.com";
const AI = process.env.GEMINI_STANDIN ?? "http://127.0.0.1:54340";
const SECRET = process.env.CRON_SECRET ?? "nur-lokal-zum-testen-0123456789";
const SIZE_KEY = "maurice-wein-depot:schrift";

const ai = {
  async call(path, body) {
    const response = await fetch(`${AI}${path}`, { method: "POST", body: JSON.stringify(body ?? {}) });
    if (!response.ok) throw new Error(`Stellvertreter antwortet mit ${response.status}`);
  },
  reset: () => ai.call("/__reset"),
  mode: (mode) => ai.call("/__mode", mode),
  log: async () => (await fetch(`${AI}/__log`)).json(),
  calls: async (kind) => (await ai.log()).filter((entry) => entry.kind === kind).length,
};
try {
  await ai.reset();
} catch {
  console.error(`Der Stellvertreter für die KI läuft nicht (${AI}). Start: node tools/local-gemini/server.mjs`);
  process.exit(2);
}

const { client: db } = await account(EMAIL, PASSWORD);
await wipe(db);
// Die Lagerorte legt die App beim ersten Laden neu an («Uetikon» und «Bern»).
await db.from("locations").delete().not("id", "is", null);
const userId = (await db.auth.getUser()).data.user.id;
setAiCalls(userId, 0);

const browser = await launchBrowser();
const context = await browser.newContext({ ...phone(390), acceptDownloads: true });
const page = await context.newPage();
page.setDefaultTimeout(10_000);
const shot = (name) => screenshot(page, name);

let offlineExpected = false;
const unexpected = [];
page.on("pageerror", (error) => unexpected.push(String(error)));
page.on("console", (message) => {
  if (offlineExpected) return;
  if (message.type() === "error" && !/Failed to load resource/.test(message.text())) unexpected.push(message.text());
});
page.on("response", (response) => {
  if (offlineExpected) return;
  if (response.status() >= 400) unexpected.push(`${response.status()} ${new URL(response.url()).pathname}`);
});

const seen = (locator) => locator.filter({ visible: true });
const field = (label) => seen(page.getByLabel(label, { exact: true }));
const button = (name) => seen(page.getByRole("button", { name, exact: true }));
const link = (name) => seen(page.getByRole("link", { name, exact: true }));
const words = (content) => seen(page.getByText(content, { exact: true })).first();
const heading = (name, level) => seen(page.getByRole("heading", { name, exact: true, ...(level ? { level } : {}) }));
const choice = (label) => seen(page.locator("label").filter({ hasText: new RegExp(`^${label}$`) }));
const card = (title) => seen(page.locator("section.shadow-card").filter({ has: page.getByRole("heading", { name: title, exact: true }) }));

async function eventually(test, seconds = 8) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    let ok = false;
    try {
      ok = Boolean(await test());
    } catch {
      ok = false;
    }
    if (ok) return true;
    if (Date.now() > end) return false;
    await sleep(0.1);
  }
}
const shows = (locator, seconds) => eventually(() => locator.first().isVisible(), seconds);
const gone = (locator, seconds) => eventually(async () => (await locator.count()) === 0, seconds);

async function locations() {
  const { data, error } = await db.from("locations").select("id, name, sort_order").order("sort_order").order("name");
  if (error) throw new Error(`Lagerorte nicht lesbar: ${error.message}`);
  return data;
}
const locationNames = async () => (await locations()).map((location) => location.name);
async function rules() {
  const { data, error } = await db.from("glass_rules").select("*");
  if (error) throw new Error(`Regeln nicht lesbar: ${error.message}`);
  return data;
}
const rootPx = () => page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
const pingCount = () => Number(sql("select ping_count from public.keepalive where id = 1;")[0] ?? -1);

async function openSettings() {
  await page.goto(`${BASE}/einstellungen`);
  await button("Lagerort hinzufügen").waitFor();
}
const row = (name) => card("Lagerorte").getByRole("listitem").filter({ hasText: name });

// =======================================================================================
console.log("Ohne Anmeldung");
{
  const guest = await browser.newContext(phone(390));
  const guestPage = await guest.newPage();
  await guestPage.goto(`${BASE}/glas-finder`);
  check("Glas-Finder ohne Login führt zur Anmeldung", new URL(guestPage.url()).pathname === "/login", guestPage.url());
  for (const path of ["/api/export/keller", "/api/export/merkliste"]) {
    const response = await guest.request.get(`${BASE}${path}`);
    check(`${path} ohne Login: abgewiesen`, response.status() === 401, String(response.status()));
  }

  console.log("Keep-alive");
  const before = pingCount();
  const none = await guest.request.get(`${BASE}/api/keepalive`);
  const wrong = await guest.request.get(`${BASE}/api/keepalive`, { headers: { authorization: "Bearer falsch" } });
  const bare = await guest.request.get(`${BASE}/api/keepalive`, { headers: { authorization: SECRET } });
  check("Ohne Geheimnis: abgewiesen", none.status() === 401, String(none.status()));
  check("Mit falschem Geheimnis: abgewiesen", wrong.status() === 401 && bare.status() === 401, `${wrong.status()} ${bare.status()}`);
  check("Abgewiesene Aufrufe berühren die Datenbank nicht", pingCount() === before, `${before} → ${pingCount()}`);
  const right = await guest.request.get(`${BASE}/api/keepalive`, { headers: { authorization: `Bearer ${SECRET}` } });
  check("Mit dem Geheimnis: 200 und ok", right.status() === 200 && (await right.json()).ok === true, String(right.status()));
  check("Der Aufruf hat in die Datenbank geschrieben", pingCount() === before + 1, `${before} → ${pingCount()}`);
  check("Die Antwort wird nicht zwischengespeichert", right.headers()["cache-control"] === "no-store", right.headers()["cache-control"]);
  const cron = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")).crons;
  check("vercel.json: ein Aufruf pro Tag auf /api/keepalive",
    cron.length === 1 && cron[0].path === "/api/keepalive" && /^\d+ \d+ \* \* \*$/.test(cron[0].schedule), JSON.stringify(cron));

  console.log("Installierbare App");
  const manifestResponse = await guest.request.get(`${BASE}/manifest.webmanifest`);
  const manifest = manifestResponse.ok() ? await manifestResponse.json() : {};
  check("Das Manifest ist ohne Login erreichbar", manifestResponse.status() === 200, String(manifestResponse.status()));
  check("Name, eigenständige Anzeige, Start im Keller",
    manifest.name === "Maurice Wein-Depot" && manifest.short_name === "Wein-Depot" && manifest.display === "standalone" && manifest.start_url === "/",
    JSON.stringify(manifest).slice(0, 200));
  check("Farben der App: Weinrot oben, Weiss beim Start", manifest.theme_color === "#7a1628" && manifest.background_color === "#ffffff");
  for (const icon of manifest.icons ?? []) {
    const response = await guest.request.get(`${BASE}${icon.src}`);
    const size = await guestPage.evaluate(async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return `${image.naturalWidth}x${image.naturalHeight}`;
    }, icon.src);
    check(`Icon ${icon.src} (${icon.purpose}) lädt ohne Login in ${icon.sizes}`, response.status() === 200 && size === icon.sizes, `${response.status()} ${size}`);
  }
  check("Icons für 192 px, 512 px und maskierbar",
    ["192x192", "512x512"].every((sizes) => manifest.icons?.some((icon) => icon.sizes === sizes && icon.purpose === "any")) &&
      manifest.icons?.some((icon) => icon.purpose === "maskable"));
  const head = await guestPage.evaluate(() => ({
    manifest: document.querySelector('link[rel="manifest"]')?.getAttribute("href"),
    apple: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href"),
    theme: document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    title: document.querySelector('meta[name="apple-mobile-web-app-title"]')?.getAttribute("content"),
  }));
  check("Die Seite verweist auf Manifest und iPhone-Icon", head.manifest === "/manifest.webmanifest" && Boolean(head.apple) && head.theme === "#7a1628" && head.title === "Wein-Depot", JSON.stringify(head));
  const apple = await guest.request.get(`${BASE}${head.apple}`);
  check("Das iPhone-Icon lädt ohne Login", apple.status() === 200 && apple.headers()["content-type"] === "image/png", String(apple.status()));
  const worker = await guest.request.get(`${BASE}/sw.js`);
  check("Der Service Worker ist ohne Login erreichbar und wird nie zwischengespeichert",
    worker.status() === 200 && /no-store/.test(worker.headers()["cache-control"] ?? ""), `${worker.status()} ${worker.headers()["cache-control"]}`);
  check("Der Service Worker legt keinen Zwischenspeicher an", !/caches\.|indexedDB/.test(await worker.text()));
  check("Die Login-Seite meldet den Service Worker an", await eventually(() => guestPage.evaluate(async () => Boolean(await navigator.serviceWorker.getRegistration("/")))));
  const frame = await guest.request.get(`${BASE}/login`);
  check("Die App lässt sich nicht in fremde Seiten einbetten", frame.headers()["x-frame-options"] === "DENY" && frame.headers()["x-content-type-options"] === "nosniff");
  await guest.close();
}

await login(page, EMAIL, PASSWORD);
check("Nach dem Login steuert der Service Worker die App", await eventually(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state === "activated")));

// =======================================================================================
console.log("Glas-Finder: Riedels Liste");
await page.goto(`${BASE}/glas-finder`);
await button("Etikett fotografieren").waitFor();
check("Tab «Gläser» ist hervorgehoben", (await page.locator("nav a[aria-current=page]").textContent())?.trim() === "Gläser");
check("Ruhig beim Öffnen: Foto zuerst, Suchfeld und Liste sind nicht im Weg", (await field("Welcher Wein?").count()) === 0 && (await seen(page.locator("section.shadow-card")).count()) === 0);
await checkRules(page, "Glas-Finder leer");
await shot("p6-01-glas-finder");
await button("Deine sechs Gläser nachschlagen").click();
check("Die sechs Gläser stehen zum Nachschlagen da", (await shows(card("Pinot Noir"))) && (await seen(page.locator("section.shadow-card")).count()) === 6);
check("Beim Pinot-Noir-Glas steht Barolo", /Barolo/.test(await card("Pinot Noir").textContent()));
await checkRules(page, "Glas-Finder mit offener Liste");
await button("Deine sechs Gläser nachschlagen").click();

console.log("Glas-Finder: Etikett fotografieren");
{
  const label = await labelPhoto(browser, BAROLO_LABEL);
  const input = (source) => page.locator(`input[data-photo-input=${source}]`).last();
  const glass = (name) => seen(page.getByRole("img", { name: `Glas ${name}`, exact: true }));
  const winesBefore = (await db.from("wines").select("id")).data.length;
  const cleared = () => eventually(() => storedPhotos(userId).length === 0);
  const back = async () => { await button("Fertig").click(); await button("Etikett fotografieren").waitFor(); };

  await ai.mode({ delayMs: 1200 });
  await input("camera").setInputFiles(label);
  check("Während des Lesens steht es da", await shows(words("Das Etikett wird gelesen …")));
  await checkRules(page, "Glas-Finder liest das Etikett");
  check("Foto → das passende Glas gross, mit Herkunft", (await shows(glass("Pinot Noir"), 15)) && (await words("Laut Riedel: passt zu Barolo").isVisible()) && (await words("Barolo Riserva 2016").isVisible()));
  check("Dafür genügt eine Abfrage", (await ai.calls("scan")) === 1 && (await ai.calls("glass")) === 0);
  check("Es wird nichts gespeichert: kein Wein, kein Foto", (await cleared()) && (await db.from("wines").select("id")).data.length === winesBefore, storedPhotos(userId).join(" "));
  await checkRules(page, "Glas-Finder mit Glas nach dem Foto");
  await shot("p6-18-glas-finder-foto");
  await ai.mode({ delayMs: 0 });
  await back();

  await ai.mode({ scan: "many" });
  await input("gallery").setInputFiles(label);
  await shows(words("Welchen Wein meinst du?"));
  await sleep(1);
  await seen(page.getByRole("button", { name: /Cornalin/ })).click();
  check("Nicht auf der Liste: Die KI nennt das ähnlichste Glas", (await shows(glass("Syrah / Shiraz"), 15)) && (await words("Nicht auf Riedels Liste. Am ähnlichsten: Syrah Alte Welt").isVisible()));
  check("… nachgeschlagen im Internet, mit Quelle und Suchvorschlägen",
    (await ai.calls("glassWeb")) === 1 && (await ai.calls("glass")) === 0 && (await seen(page.getByRole("link", { name: "example.com" })).isVisible()) && (await seen(page.locator("iframe")).count()) === 1);
  check("Gemerkt wird davon nichts", (await rules()).length === 0, JSON.stringify(await rules()));
  await checkRules(page, "Glas-Finder mit Glas aus dem Internet");
  await shot("p6-19-glas-finder-internet");
  await back();

  // Ein Eintrag, den es auf dem Blatt nicht gibt: Die Antwort zählt nicht.
  await ai.mode({ answers: { glassWeb: { glass: "riesling", matched_entry: "Cornalin", reason: "" } } });
  await input("gallery").setInputFiles(label);
  await shows(words("Welchen Wein meinst du?"));
  await sleep(1);
  await seen(page.getByRole("button", { name: /Cornalin/ })).click();
  check("Bringt die Suche nichts, wählt die KI ohne Internet", (await shows(words("Nicht auf Riedels Liste. Am ähnlichsten: Syrah Alte Welt"), 15)) && (await ai.calls("glass")) === 1);
  check("Diese Antwort ist für die Rebsorte gemerkt", (await rules()).some((rule) => rule.key === "cornalin" && rule.source === "ki"), JSON.stringify(await rules()));
  await back();

  const blank = { producer: null, vintage: null, country: null, region: null, appellation: null, grapes: [], color: "unbekannt", sparkling: null, sweet: null, oaked: null, info: null };
  await ai.mode({ scan: "ok", answers: { scan: { wines: [{ ...blank, name: "Hauswein" }] } } });
  await input("camera").setInputFiles(label);
  check("Farbe nicht zu erkennen: Die App fragt danach", await shows(page.getByText("Welche Farbe hat der Wein?"), 15));
  await checkRules(page, "Glas-Finder fragt nach der Farbe");
  setAiCalls(userId, 40);
  await choice("Weiss").click();
  check("Tageslimit erreicht: trotzdem ein Glas, ehrlich als Standard", (await shows(glass("Sauvignon Blanc"), 15)) && (await words("Standard-Empfehlung").isVisible()));
  setAiCalls(userId, 0);
  await back();

  await ai.mode({ scan: "none" });
  await input("camera").setInputFiles(label);
  check("Kein Wein erkannt: Hinweis, und es geht weiter", (await shows(seen(page.getByText(/war kein Wein zu erkennen/)), 15)) && (await button("Wein eintippen").isVisible()));
  await checkRules(page, "Glas-Finder ohne erkannten Wein");
  await button("Wein eintippen").click();
  check("Auch diese Fotos sind weggeräumt", await cleared(), storedPhotos(userId).join(" "));
  await db.from("glass_rules").delete().not("id", "is", null);
  await ai.reset();
  await page.goto(`${BASE}/glas-finder`);
  await button("Wein eintippen").click();
  await field("Welcher Wein?").waitFor();
}

console.log("Glas-Finder: eintippen");
await field("Welcher Wein?").fill("Barolo");
check("«Barolo»: Empfehlung Pinot Noir, laut Riedel",
  (await shows(seen(page.getByRole("img", { name: "Glas Pinot Noir", exact: true })))) && (await words("Laut Riedel: passt zu Barolo").isVisible()),
  await page.getByRole("main").textContent());
check("Steht der Wein auf der Liste, gibt es keinen Knopf für die KI", (await button("Ähnlichstes Glas suchen").count()) === 0);
await checkRules(page, "Glas-Finder mit Treffer");
await shot("p6-02-glas-finder-treffer");

await field("Welcher Wein?").fill("Château Lynch-Bages Pauillac 2015");
check("Ein ganzer Name: Die Appellation darin entscheidet", await shows(words("Laut Riedel: passt zu Pauillac")));

await field("Welcher Wein?").fill("Champagner");
check("«Champagner»: Es kommt auf die Farbe an, kein Rotweinglas für alle", (await shows(card("Es kommt auf die Farbe an"))) && (await seen(page.getByRole("img", { name: "Glas Pinot Noir", exact: true })).count()) === 0);
await checkRules(page, "Glas-Finder mit Champagner");
await shot("p6-20-champagner");
await choice("Rosé").click();
await button("Ähnlichstes Glas suchen").click();
check("… Rosé: laut Riedel, ohne KI", (await shows(words("Laut Riedel: passt zu Rosé Champagne"))) && (await ai.log()).length === 0);
// Die gewählte Farbe bliebe sonst für die nächsten Schritte stehen.
await page.goto(`${BASE}/glas-finder`);
await button("Wein eintippen").click();
await field("Welcher Wein?").waitFor();

await field("Welcher Wein?").fill("Bordeaux");
check("«Bordeaux»: Es kommt auf den Wein an – rot und weiss",
  (await shows(card("Es kommt auf den Wein an"))) && (await card("Es kommt auf den Wein an").getByRole("listitem").count()) >= 2,
  await card("Es kommt auf den Wein an").textContent().catch(() => "keine Karte"));
await checkRules(page, "Glas-Finder mit mehreren Treffern");
await shot("p6-03-glas-finder-mehrere");
check("Bis hier wurde die KI nicht gefragt", (await ai.log()).length === 0);

console.log("Glas-Finder: nicht auf der Liste");
await field("Welcher Wein?").fill("Humagne Rouge");
check("«Humagne Rouge»: ehrlich «Nicht auf Riedels Liste»", await shows(card("Nicht auf Riedels Liste")));
await button("Ähnlichstes Glas suchen").click();
check("Ohne Farbe wird nicht gesucht", (await shows(words("Bitte wähle zuerst die Farbe."))) && (await ai.calls("glass")) === 0);
await checkRules(page, "Glas-Finder ohne Treffer");
await shot("p6-04-glas-finder-nicht-auf-liste");
await choice("Rot").click();
await button("Ähnlichstes Glas suchen").click();
check("Die KI nennt das ähnlichste Glas, mit Herkunft der Empfehlung",
  (await shows(words("Rotwein: nicht auf Riedels Liste. Am ähnlichsten: Syrah Alte Welt"), 15)) && (await seen(page.getByRole("img", { name: "Glas Syrah / Shiraz", exact: true })).isVisible()),
  await page.getByRole("main").textContent());
check("Dafür wurde die KI genau einmal gefragt", (await ai.calls("glass")) === 1);
check("Die Antwort ist gemerkt", (await rules()).some((rule) => rule.key === "humagne rouge" && rule.color === "rot" && rule.source === "ki" && rule.glass === "syrah_shiraz"), JSON.stringify(await rules()));
check("Für eine andere Farbe lässt sich neu suchen", (await card("Andere Farbe").count()) === 1 && (await button("Ähnlichstes Glas suchen").count()) === 0);
await checkRules(page, "Glas-Finder mit Antwort der KI");
await shot("p6-05-glas-finder-ki");
await field("Welcher Wein?").fill("");
await field("Welcher Wein?").fill("humagne rouge");
check("Dieselbe Suche fragt die KI nicht nochmals", (await shows(seen(page.getByRole("img", { name: "Glas Syrah / Shiraz", exact: true })))) && (await ai.calls("glass")) === 1);

console.log("Glas-Finder: Tageslimit");
setAiCalls(userId, 40);
await field("Welcher Wein?").fill("Cornalin");
await choice("Rot").click();
await button("Ähnlichstes Glas suchen").click();
check("Limit erreicht: freundlicher Hinweis und Standard-Empfehlung",
  (await shows(seen(page.getByText(/Für heute sind die KI-Abfragen aufgebraucht/)))) && (await words("Standard-Empfehlung").isVisible()) && /Cabernet \/ Merlot/.test(await card("Nicht auf Riedels Liste").textContent()),
  await card("Nicht auf Riedels Liste").textContent().catch(() => ""));
check("Die KI wurde dafür nicht gefragt", (await ai.calls("glass")) === 1);
check("Es lässt sich nochmals versuchen", await button("Nochmals versuchen").isVisible());
await checkRules(page, "Glas-Finder beim Tageslimit");
await shot("p6-06-glas-finder-limit");
setAiCalls(userId, 0);

// =======================================================================================
console.log("Einstellungen: Lagerorte");
await openSettings();
check("Kein Hinweis mehr auf eine spätere Phase", (await page.getByText(/Phase \d/).count()) === 0);
check("Die zwei Lagerorte stehen da, beide leer",
  JSON.stringify(await locationNames()) === JSON.stringify(["Uetikon", "Bern"]) && (await row("Uetikon").getByText("Keine Flaschen").isVisible()) && (await row("Bern").getByText("Keine Flaschen").isVisible()),
  (await locationNames()).join(", "));
await checkRules(page, "Einstellungen");
await shot("p6-07-einstellungen");

await button("Lagerort hinzufügen").click();
await button("Lagerort anlegen").click();
check("Ohne Namen wird kein Lagerort angelegt", await shows(words("Bitte gib dem Lagerort einen Namen.")));
await field("Neuer Lagerort").fill("bern");
await button("Lagerort anlegen").click();
check("Einen Namen gibt es nur einmal", await shows(words("Diesen Lagerort gibt es schon.")));
await checkRules(page, "Lagerort hinzufügen");
await shot("p6-08-lagerort-hinzufuegen");
await field("Neuer Lagerort").fill("  Zürich ");
await button("Lagerort anlegen").click();
check("Der neue Lagerort steht am Ende der Liste", (await shows(row("Zürich"))) && JSON.stringify(await locationNames()) === JSON.stringify(["Uetikon", "Bern", "Zürich"]), (await locationNames()).join(", "));
check("Das Feld ist wieder zu", await button("Lagerort hinzufügen").isVisible());

await button("Zürich ändern").click();
check("Umbenennen: Das Feld zeigt den bisherigen Namen", (await field("Name des Lagerorts").inputValue()) === "Zürich");
await sleep(0.5);
check("Der Tipp auf «Ändern» öffnet nur – gespeichert wird erst mit «Namen speichern»",
  (await field("Name des Lagerorts").isEnabled()) && (await button("Namen speichern").isVisible()));
await checkRules(page, "Lagerort ändern");
await shot("p6-09-lagerort-aendern");
await field("Name des Lagerorts").fill("Uetikon");
await button("Namen speichern").click();
check("Umbenennen auf einen vorhandenen Namen geht nicht", await shows(words("Diesen Lagerort gibt es schon.")));
await field("Name des Lagerorts").fill("Zürich Keller");
await button("Namen speichern").click();
check("Umbenannt", (await shows(row("Zürich Keller"))) && (await locationNames()).includes("Zürich Keller"), (await locationNames()).join(", "));

// Ein Wein mit drei Flaschen in Bern und einem leeren Vermerk in Uetikon.
const places = Object.fromEntries((await locations()).map((location) => [location.name, location.id]));
const { data: wine } = await db.from("wines").insert({ name: "Fendant", producer: "Cave Test", vintage: 2024, color: "weiss", grapes: ["Chasselas"], glass: "riesling", glass_source: "eigene_regel", glass_match: "Chasselas", purchase_price: 18.5, notes: "=1+1; mit Strichpunkt" }).select("id").single();
await db.from("stock").insert([
  { wine_id: wine.id, location_id: places.Bern, bottle_count: 3, location_detail: "Regal 2" },
  { wine_id: wine.id, location_id: places.Uetikon, bottle_count: 0, location_detail: "war hier" },
]);
await db.from("glass_rules").insert({ key_type: "grape", key: "chasselas", label: "Chasselas", color: "weiss", glass: "riesling", source: "manuell" });
await db.from("wishlist").insert({ name: "Barolo Riserva", producer: "Tenuta Montebello", vintage: 2016, seen_at: "Kronenhalle", price_seen: 48, buy_url: "https://weinhandlung.ch/barolo" });
await openSettings();
check("Der Bestand steht beim Lagerort", await row("Bern").getByText("3 Flaschen").isVisible());
await button("Bern ändern").click();
check("Löschen nur ohne Bestand: Statt des Knopfs steht der Grund da",
  (await shows(words("Hier liegen noch 3 Flaschen. Ein Lagerort lässt sich erst löschen, wenn er leer ist."))) && (await button("Lagerort löschen").count()) === 0);
await shot("p6-10-lagerort-mit-bestand");
await button("Abbrechen").click();

await button("Zürich Keller ändern").click();
await button("Lagerort löschen").click();
await answer(button("Ja, löschen"));
check("Ein leerer Lagerort lässt sich löschen", (await gone(row("Zürich Keller"))) && !(await locationNames()).includes("Zürich Keller"), (await locationNames()).join(", "));
await button("Uetikon ändern").click();
await button("Lagerort löschen").click();
await answer(button("Ja, löschen"));
check("Auch einer, an dem nur noch ein Vermerk ohne Flaschen hing", (await gone(row("Uetikon"))) && JSON.stringify(await locationNames()) === JSON.stringify(["Bern"]), (await locationNames()).join(", "));

// =======================================================================================
console.log("Einstellungen: CSV-Export");
{
  const [download] = await Promise.all([page.waitForEvent("download"), link("Keller herunterladen").click()]);
  check("«Keller herunterladen» lädt eine CSV-Datei mit Datum im Namen", /^wein-depot-keller-\d{4}-\d{2}-\d{2}\.csv$/.test(download.suggestedFilename()), download.suggestedFilename());
  const cellar = await context.request.get(`${BASE}/api/export/keller`);
  const text = await cellar.text();
  const [header, first] = text.replace(/^\uFEFF/, "").split("\r\n");
  check("Als CSV für Excel: Kennung für Umlaute, Strichpunkt, nichts zwischengespeichert",
    cellar.headers()["content-type"] === "text/csv; charset=utf-8" && (await cellar.body())[0] === 0xef && header.startsWith("Produzent;Name;Jahrgang") && cellar.headers()["cache-control"] === "no-store",
    `${cellar.headers()["content-type"]} | ${header.slice(0, 60)}`);
  check("Eine Bestandsspalte pro Lagerort und das Total", header.includes(";Bestand Bern;Bestand total;Platz Bern;"), header);
  check("Der Wein steht mit Bestand, Platz, Glas und Preis da",
    first.startsWith("Cave Test;Fendant;2024;Weiss;") && first.includes(";3;3;Regal 2;") && first.includes("RIEDEL Performance Riesling") && first.includes(";18.50;"), first);
  check("Eine Notiz, die wie eine Formel beginnt, ist entschärft", first.includes(`"'=1+1; mit Strichpunkt"`), first);

  const [wishDownload] = await Promise.all([page.waitForEvent("download"), link("Merkliste herunterladen").click()]);
  check("«Merkliste herunterladen» lädt ihre Datei", /^wein-depot-merkliste-\d{4}-\d{2}-\d{2}\.csv$/.test(wishDownload.suggestedFilename()), wishDownload.suggestedFilename());
  const wishes = await (await context.request.get(`${BASE}/api/export/merkliste`)).text();
  check("Die Merkliste mit Ort, Preis und Shop-Link", wishes.includes("Tenuta Montebello;Barolo Riserva;2016;") && wishes.includes(";Kronenhalle;") && wishes.includes(";48.00;https://weinhandlung.ch/barolo;"), wishes.split("\r\n")[1]);
}

// =======================================================================================
console.log("Einstellungen: Glas-Regeln");
{
  const list = card("Glas-Regeln").getByRole("listitem");
  check("Eigene Regel zuerst, dann die gemerkte Antwort der KI",
    (await list.count()) === 2 && /Chasselas.*Weisswein → Riesling.*Deine Wahl/s.test(await list.nth(0).textContent()) && /Humagne Rouge.*Rotwein → Syrah \/ Shiraz.*Von der KI gemerkt/s.test(await list.nth(1).textContent()),
    (await list.allTextContents()).join(" | "));
  check("Eine Regel, der Riedels Liste vorgeht, sagt es",
    /Zählt nicht mehr\. Laut Riedel: Sauvignon Blanc/.test(await list.nth(0).textContent()) && !/Zählt nicht mehr/.test(await list.nth(1).textContent()),
    (await list.allTextContents()).join(" | "));
  await card("Glas-Regeln").scrollIntoViewIfNeeded();
  await checkRules(page, "Einstellungen mit Glas-Regeln");
  await shot("p6-11-glas-regeln");
  await list.nth(0).getByRole("button", { name: "Regel löschen" }).click();
  await answer(button("Ja, löschen"));
  check("Die Regel ist gelöscht", (await eventually(async () => (await list.count()) === 1)) && !(await rules()).some((rule) => rule.key === "chasselas"));
  const { data: after } = await db.from("wines").select("glass, glass_source").eq("id", wine.id).single();
  check("Der Wein behält sein früher korrigiertes Glas", after.glass === "riesling", JSON.stringify(after));

  await page.goto(`${BASE}/wein/${wine.id}/bearbeiten`);
  check("Beim Bearbeiten bleibt es gesetzt, mit Riedels Empfehlung zum Vergleich", await shows(words("Deine Wahl, empfohlen wäre Sauvignon Blanc")));
  await field("Notizen").fill("nur die Notiz geändert");
  await button("Speichern").click();
  await page.waitForURL((url) => !url.pathname.endsWith("/bearbeiten"));
  const { data: saved } = await db.from("wines").select("glass, glass_source, notes").eq("id", wine.id).single();
  check("Auch nach dem Speichern: Riesling, jetzt als Wahl von Hand", saved.glass === "riesling" && saved.glass_source === "manuell" && saved.notes === "nur die Notiz geändert", JSON.stringify(saved));
  await openSettings();
}

// =======================================================================================
console.log("Einstellungen: Schriftgrösse");
{
  check("Normal ist gewählt, die Schrift steht auf 15/16", (await choice("Normal").locator("input").isChecked()) && Math.abs((await rootPx()) - 16 * SCALE) < 0.01, String(await rootPx()));
  await card("Schriftgrösse").scrollIntoViewIfNeeded();
  await choice("Gross").click();
  check("«Gross» wirkt sofort", (await eventually(async () => (await rootPx()) === 16)) && (await page.evaluate((key) => window.localStorage.getItem(key), SIZE_KEY)) === "gross", String(await rootPx()));
  await checkRules(page, "Einstellungen in «Gross» (18 px, 48 px)");
  await shot("p6-12-schrift-gross");
  await page.goto(`${BASE}/`);
  await seen(page.getByRole("main").getByRole("listitem")).first().waitFor();
  check("Die Wahl gilt auf allen Seiten und nach dem Neuladen", (await rootPx()) === 16 && (await page.evaluate(() => document.documentElement.dataset.text)) === "gross");
  await checkRules(page, "Keller in «Gross»");
  await shot("p6-13-keller-gross");
  await openSettings();
  check("Die Einstellungen zeigen «Gross» als gewählt", await choice("Gross").locator("input").isChecked());
  {
    const slider = page.locator("[role=radiogroup] > div > span[aria-hidden]").filter({ visible: true }).first();
    const over = async (name) => {
      const [a, b] = [await slider.boundingBox(), await choice(name).boundingBox()];
      return Math.abs(a.x + a.width / 2 - (b.x + b.width / 2)) < 2;
    };
    await choice("Klein").click();
    check("Die rote Fläche gleitet zum gewählten Feld", await eventually(() => over("Klein")));
    const target = await button("Lagerort hinzufügen").elementHandle();
    await target.scrollIntoViewIfNeeded();
    const box = await target.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 8);
    await page.mouse.down();
    check("Gedrückt gibt der Knopf nach", await eventually(() => target.evaluate((el) => getComputedStyle(el).scale === "0.96")));
    await page.mouse.move(2, 2);
    await page.mouse.up();
    check("Losgelassen steht er wieder normal da", await eventually(() => target.evaluate((el) => ["1", "none"].includes(getComputedStyle(el).scale))));
  }
  check("«Klein» wirkt sofort und bleibt gespeichert", (await eventually(async () => (await rootPx()) === 14)) && (await page.evaluate((key) => window.localStorage.getItem(key), SIZE_KEY)) === "klein", String(await rootPx()));
  await checkRules(page, "Einstellungen in «Klein»");
  check("Eingabefelder bleiben über 16 px (sonst zoomt das iPhone hinein)", (await page.evaluate(() => { const probe = document.createElement("p"); probe.className = "text-lg"; document.body.append(probe); const size = parseFloat(getComputedStyle(probe).fontSize); probe.remove(); return size; })) >= 16);
  await page.goto(`${BASE}/`);
  await seen(page.getByRole("main").getByRole("listitem")).first().waitFor();
  check("«Klein» gilt auch nach dem Neuladen", (await rootPx()) === 14);
  await checkRules(page, "Keller in «Klein»");
  await shot("p6-19-keller-klein");
  await openSettings();
  await choice("Normal").click();
  check("Zurück auf «Normal»", (await eventually(async () => Math.abs((await rootPx()) - 16 * SCALE) < 0.01)) && (await page.evaluate((key) => window.localStorage.getItem(key), SIZE_KEY)) === null);
}

console.log("Einstellungen: der letzte Lagerort, Hinweis zur Installation, Konto");
await db.from("wines").delete().eq("id", wine.id);
await openSettings();
await button("Bern ändern").click();
check("Der letzte Lagerort bleibt", (await shows(words("Der letzte Lagerort bleibt. Du kannst ihn umbenennen."))) && (await button("Lagerort löschen").count()) === 0);
await button("Abbrechen").click();
check("Im Browser steht, wie die App auf den Startbildschirm kommt", (await card("App auf dem Handy").count()) === 1 && (await words("«Zum Startbildschirm hinzufügen» wählen").isVisible()));
check("Abmelden ist weiterhin da", await button("Abmelden").isVisible());

// =======================================================================================
console.log("Ohne Verbindung");
offlineExpected = true;
await context.setOffline(true);
check("Auf einer offenen Seite erscheint der Hinweis unter dem roten Band", await shows(words("Keine Verbindung zum Internet")));
await checkRules(page, "Einstellungen ohne Verbindung");
await shot("p6-14-ohne-verbindung");
await page.goto(`${BASE}/merkliste`).catch(() => {});
check("Eine Seite, die sich nicht laden lässt: eigener Hinweis statt Fehlerseite des Browsers",
  (await shows(page.getByRole("heading", { name: "Keine Verbindung", exact: true }))) && (await page.getByRole("link", { name: "Nochmals versuchen" }).isVisible()),
  await page.title());
{
  const sizes = await page.evaluate(() => ({
    text: Number.parseFloat(getComputedStyle(document.querySelector("p")).fontSize),
    tap: document.querySelector("a").getBoundingClientRect().height,
    wide: document.documentElement.scrollWidth > window.innerWidth,
  }));
  check("Auch dieser Hinweis hält Schriftgrösse und Knopfhöhe ein", sizes.text >= 18 * SCALE - 0.01 && sizes.tap >= 48 * SCALE && !sizes.wide, JSON.stringify(sizes));
}
await shot("p6-15-seite-ohne-verbindung");
await context.setOffline(false);
await page.getByRole("link", { name: "Nochmals versuchen" }).click();
check("Mit Verbindung führt «Nochmals versuchen» zur Seite", await shows(heading("Merkliste", 1)));
offlineExpected = false;

console.log("Schmales Handy (320 px)");
{
  await db.from("locations").insert({ name: "Weinkeller im Ferienhaus Graubünden", sort_order: 9 });
  const narrow = await browser.newContext(phone(320));
  const narrowPage = await narrow.newPage();
  narrowPage.setDefaultTimeout(10_000);
  await login(narrowPage, EMAIL, PASSWORD);
  await narrowPage.goto(`${BASE}/einstellungen`);
  await narrowPage.getByRole("button", { name: "Lagerort hinzufügen" }).waitFor();
  await checkRules(narrowPage, "Einstellungen bei 320 px");
  await screenshot(narrowPage, "p6-16-einstellungen-320");
  await narrowPage.goto(`${BASE}/glas-finder`);
  await narrowPage.getByRole("button", { name: "Wein eintippen", exact: true }).click();
  await narrowPage.getByLabel("Welcher Wein?").fill("Bordeaux");
  await narrowPage.getByRole("heading", { name: "Es kommt auf den Wein an" }).waitFor();
  await checkRules(narrowPage, "Glas-Finder bei 320 px");
  await screenshot(narrowPage, "p6-17-glas-finder-320");
  await narrow.close();
}

// =======================================================================================
check("Keine unerwarteten Fehler im Browser", unexpected.length === 0, unexpected.slice(0, 4).join(" | "));
if (process.env.SERVER_LOG) {
  const complaints = serverComplaints(readFileSync(process.env.SERVER_LOG, "utf8"));
  check("Server-Log ohne Fehler und Warnungen", complaints.length === 0, complaints.slice(0, 3).join(" | "));
} else {
  console.log("  (Server-Log nicht geprüft – SERVER_LOG ist nicht gesetzt)");
}

await wipe(db);
await db.from("locations").delete().not("id", "is", null);
setAiCalls(userId, 0);
await ai.reset();
await browser.close();
summary();
