// Phase 4 im Handy-Browser: Etikett fotografieren → lesen lassen → prüfen → speichern,
// dazu Wein-Info, Trinkreife, Duplikat-Prüfung, das Glas von der KI und das Tageslimit –
// und was passiert, wenn dabei etwas scheitert.
//
// Gelesen wird hier kein echtes Etikett: Die KI ist der lokale Stellvertreter
// (tools/local-gemini/server.mjs) mit festen Antworten, der Storage der Stellvertreter aus
// tools/local-supabase/storage.mjs. Geprüft wird, was die App aus Antworten und Störungen
// macht – nicht, wie gut die KI liest.
//
// Arbeitet im eigenen Konto scan@example.com (änderbar mit SCAN_EMAIL) und leert es zu
// Beginn. Schreibt absichtlich Fehler ins Server-Log – darum nach phase1, phase3 und
// phones laufen lassen. Aufruf und Voraussetzungen: siehe README.md in diesem Ordner.
import { readFileSync } from "node:fs";

import { account, aiCalls, setAiCalls, storedPhotos, wipe } from "../local-supabase/local.mjs";
import { BAROLO_LABEL, labelPhoto, wineListPhoto } from "./labels.mjs";
import {
  byHand,
  openScan,
  BASE,
  PASSWORD,
  answer,
  cellarReady,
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

const EMAIL = process.env.SCAN_EMAIL ?? "scan@example.com";
const AI = process.env.GEMINI_STANDIN ?? "http://127.0.0.1:54340";
const DRAFT_KEY = "maurice-wein-depot:entwurf:wein-neu";
const READ_NOTE = "Die Angaben stammen vom Etikett. Bitte prüfe sie, bevor du speicherst.";

// --- Der Stellvertreter für die KI -------------------------------------------------
const ai = {
  async call(path, body) {
    const response = await fetch(`${AI}${path}`, { method: "POST", body: JSON.stringify(body ?? {}) });
    if (!response.ok) throw new Error(`Stellvertreter antwortet mit ${response.status}`);
  },
  reset: () => ai.call("/__reset"),
  mode: (mode) => ai.call("/__mode", mode),
  all: async () => (await fetch(`${AI}/__log`)).json(),
  /** Ohne die Suche nach Preis und Bewertung: Sie läuft nach jedem Scan nebenher. */
  log: async () => (await ai.all()).filter((entry) => entry.kind !== "market"),
  calls: async (kind) => (await ai.all()).filter((entry) => entry.kind === kind).length,
};
try {
  await ai.reset();
} catch {
  console.error(`Der Stellvertreter für die KI läuft nicht (${AI}). Start: node tools/local-gemini/server.mjs`);
  process.exit(2);
}

// Das «andere Gerät»: derselbe Zugang wie die App, direkt an der Datenbank.
const { client: db, place } = await account(EMAIL, PASSWORD);
await wipe(db);
const userId = (await db.auth.getUser()).data.user.id;
setAiCalls(userId, 0);

const browser = await launchBrowser();
const context = await browser.newContext(phone(360));
const page = await context.newPage();
page.setDefaultTimeout(10_000);
const shot = (name) => screenshot(page, name);

const barolo = await labelPhoto(browser, BAROLO_LABEL);
const other = await labelPhoto(browser, {
  producer: "Cave du Lac",
  name: "Petite Arvine",
  vintage: "2023",
  origin: "Valais",
  paper: "#eef2ea",
});
const wineList = await wineListPhoto(browser, [
  "Domaine du Lac · Fendant 2023",
  "Domaine du Lac · Dôle 2022",
  "Cave des Alpes · Cornalin 2021",
]);

// Unerwartete Fehler sammeln. Wo ein Aufruf absichtlich scheitert, wird das angekündigt.
const unexpected = [];
let expectFailures = false;
page.on("pageerror", (error) => unexpected.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error" && !expectFailures && !/Failed to load resource/.test(message.text())) {
    unexpected.push(message.text());
  }
});
page.on("response", (response) => {
  if (response.status() >= 400 && !expectFailures) {
    unexpected.push(`${response.status()} ${new URL(response.url()).pathname}`);
  }
});

// --- Helfer ---------------------------------------------------------------------------
// Next behält verlassene Seiten unsichtbar im Dokument. Gesucht wird darum nur, was zu sehen ist.
const seen = (locator) => locator.filter({ visible: true });
const field = (label) => seen(page.getByLabel(label, { exact: true }));
const button = (name) => seen(page.getByRole("button", { name, exact: true }));
const link = (name) => seen(page.getByRole("link", { name, exact: true }));
const words = (content) => seen(page.getByText(content, { exact: true })).first();
const choice = (label) => seen(page.locator("label").filter({ hasText: new RegExp(`^${label}$`) }));
const radio = (name) => page.getByRole("radio", { name, exact: true });
const heading = () => seen(page.getByRole("heading", { level: 1 }));
// Ohne «Jetzt trinkreif»: Dort stehen Weine, die weiter unten nochmals kommen.
const cards = () => page.locator("main section:not([data-ready]) li").getByRole("link");
const cardTitles = async () => (await cards().getByRole("heading").allTextContents()).map((title) => title.trim());
const headline = () => page.getByRole("status").filter({ hasText: /Flaschen?( in \S+)? · \d+ Weine?/ });
const detail = (label) =>
  seen(page.locator("dl > div").filter({ has: page.locator("dt", { hasText: new RegExp(`^${label}$`) }) })).locator("dd");
/** Hinweis oder Fehlermeldung über dem Formular */
const note = (content) => seen(page.locator("[role=alert], [role=status], [data-notice]").filter({ hasText: content }));
/** Das versteckte Datei-Feld hinter einem der Foto-Knöpfe */
const photoInput = (name) => button(name).locator("xpath=preceding-sibling::input[1]");
const marks = () => seen(page.locator("[data-mark]"));
const markOf = async (label) => {
  const id = await field(label).getAttribute("id");
  return page.locator(`[id="${id}-mark"]`);
};
const draft = () => page.evaluate((key) => window.localStorage.getItem(key), DRAFT_KEY);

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
/** Ist das Bild wirklich geladen und nicht nur der Rahmen da? */
const loaded = (locator, seconds) =>
  eventually(() => locator.first().evaluate((img) => img.complete && img.naturalWidth > 0), seconds);

async function allWines() {
  const { data, error } = await db
    .from("wines")
    .select("*, stock(location_id, bottle_count, location_detail)")
    .order("created_at");
  if (error) throw new Error(`Weine nicht lesbar: ${error.message}`);
  return data;
}
const wineNamed = async (name) => (await allWines()).find((wine) => wine.name === name) ?? null;
const bottlesOf = (wine) => wine?.stock.reduce((sum, row) => sum + row.bottle_count, 0) ?? null;
const photos = () => storedPhotos(userId);
const photoCount = (expected) => eventually(() => photos().length === expected);

async function createWine(wine, stock = { Uetikon: 1 }) {
  const { data, error } = await db.rpc("create_wine", {
    p_wine: wine,
    p_stock: Object.entries(stock).map(([where, bottle_count]) => ({ location_id: place[where], bottle_count })),
  });
  if (error) throw new Error(`«${wine.name}» nicht angelegt: ${error.message}`);
  return data;
}

/** Breite und Höhe eines JPEG aus seinem Kopf. */
function jpegSize(buffer) {
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) return null;
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

async function storedPhoto(path) {
  const { data, error } = await db.storage.from("labels").download(path);
  if (error) throw new Error(`Foto nicht lesbar: ${error.message}`);
  const buffer = Buffer.from(await data.arrayBuffer());
  return { bytes: buffer.length, size: jpegSize(buffer), text: buffer.toString("latin1") };
}

async function openKeller() {
  await page.goto(`${BASE}/`);
  await page.getByRole("heading", { level: 1, name: "Keller" }).waitFor();
  await cellarReady(page);
}

/** Vom Keller zu «Wein erfassen»: der Schritt mit dem Foto. */
async function openStart() {
  await openKeller();
  await openScan(page, "In den Keller");
  await page.waitForURL(`${BASE}/wein/neu`);
  await button("Etikett fotografieren").waitFor();
  // Die Knöpfe zählen erst einen Moment nach dem Erscheinen – das Datei-Feld dahinter
  // füllt das Skript direkt, wie es die Kamera nach dem Auslösen tut.
}

/** Ein Foto «aufnehmen» und warten, bis das Formular wieder dasteht. */
async function takePhoto(file, source = "Etikett fotografieren") {
  await photoInput(source).setInputFiles(file);
}
const formReady = (seconds = 30) => shows(button("Speichern"), seconds);

async function openWine(title) {
  await openKeller();
  await cards().filter({ hasText: title }).first().click();
  await page.waitForURL(/\/wein\/[0-9a-f-]{36}$/);
  await page.getByRole("heading", { level: 1, name: title }).waitFor();
}

async function openEdit() {
  await link("Bearbeiten").click();
  await page.waitForURL(/\/bearbeiten$/);
  await button("Speichern").waitFor();
}

async function save() {
  await button("Speichern").click();
  await page.waitForURL(/\/wein\/[0-9a-f-]{36}$/);
  await link("Bearbeiten").waitFor();
}

async function cancelForm() {
  await button("Abbrechen").click();
  const yes = button("Ja, verwerfen");
  if (await shows(yes, 1)) await answer(yes);
  await page.waitForURL(`${BASE}/`);
}

// =======================================================================================
console.log("— Ohne Login —");
{
  const stranger = await browser.newContext(phone(360));
  const response = await stranger.request.post(`${BASE}/api/scan`, {
    data: { path: `${userId}/00000000-0000-4000-8000-000000000000.jpg` },
  });
  check("POST /api/scan ohne Login: 401", response.status() === 401, String(response.status()));
  const search = await stranger.request.post(`${BASE}/api/wine-search`, { data: { query: "Barolo 2016" } });
  check("POST /api/wine-search ohne Login: 401", search.status() === 401, String(search.status()));
  check("… und kein KI-Aufruf", (await ai.log()).length === 0 && aiCalls() === 0);
  await stranger.close();
}

console.log("— Wein erfassen beginnt mit dem Foto —");
await login(page, EMAIL, PASSWORD);
await openStart();
check("Seite «Wein erfassen» öffnet sich", (await heading().textContent()).trim() === "Wein erfassen");
check(
  "Drei Wege: fotografieren, Galerie, ohne Foto",
  (await button("Etikett fotografieren").isVisible()) &&
    (await button("Aus der Galerie wählen").isVisible()) &&
    (await button("Ohne Foto suchen").isVisible()),
);
check(
  "«Etikett fotografieren» öffnet die Kamera auf der Rückseite (capture=environment, image/*)",
  (await photoInput("Etikett fotografieren").getAttribute("capture")) === "environment" &&
    (await photoInput("Etikett fotografieren").getAttribute("accept")) === "image/*",
);
check(
  "«Aus der Galerie wählen» öffnet die Fotos, nicht die Kamera",
  (await photoInput("Aus der Galerie wählen").getAttribute("capture")) === null &&
    (await photoInput("Aus der Galerie wählen").getAttribute("accept")) === "image/*",
);
await checkRules(page, "Wein erfassen: Foto-Schritt");
await shot("p4-01-start");

console.log("— Etikett fotografieren: Das Foto füllt das Formular —");
await ai.mode({ delayMs: 1500 });
await takePhoto(barolo);
check("Während des Lesens steht da, was passiert", await shows(words("Das Etikett wird gelesen …"), 15));
check("Das eigene Foto ist dabei zu sehen", await loaded(seen(page.getByAltText("Dein Foto"))));
check("Wer nicht warten will, kann von Hand weiter", await button("Nicht warten und von Hand erfassen").isVisible());
await checkRules(page, "Etikett wird gelesen");
await shot("p4-02-lesen");

check("Danach steht das Formular da", await formReady());
await ai.mode({ delayMs: 0 });
const filled = {
  Produzent: "Tenuta Montebello",
  "Name des Weins": "Barolo Riserva",
  Jahrgang: "2016",
  Land: "Italien",
  Region: "Piemont",
  Appellation: "Barolo",
  Rebsorten: "Nebbiolo",
};
for (const [label, value] of Object.entries(filled)) {
  check(`Vom Etikett: ${label} «${value}»`, (await field(label).inputValue()) === value, await field(label).inputValue());
}
check("Vom Etikett: Farbe Rot", await radio("Rot").isChecked());
check("Vom Etikett: im Eichenfass ausgebaut", await page.getByRole("checkbox", { name: /Im Eichenfass ausgebaut/ }).isChecked());
check("Hinweis: Angaben stammen vom Etikett, bitte prüfen", await note(READ_NOTE).first().isVisible());
check("Jedes gefüllte Feld trägt «bitte prüfen»", (await marks().count()) >= 7, String(await marks().count()));
check("Das Glas ist schon berechnet (Barolo → Pinot Noir, laut Riedel)", await shows(words("Laut Riedel: passt zu Barolo")));
check("Wein-Info ist als KI-Einschätzung gekennzeichnet", await words("KI-Einschätzung. Du kannst jede Angabe ändern.").isVisible());
check(
  "Wein-Info: Beschreibung, Temperatur, Dekantieren, Gerichte, Trinkfenster",
  (await field("Beschreibung").inputValue()).startsWith("Kräftiger, lange haltbarer Rotwein") &&
    (await field("Serviertemperatur").inputValue()) === "16–18 °C" &&
    (await field("Dekantieren").inputValue()) === "1 bis 2 Stunden dekantieren" &&
    (await field("Passende Gerichte").inputValue()) === "Brasato, Trüffel-Risotto, Wild, Hartkäse" &&
    (await field("Trinken ab").inputValue()) === "2024" &&
    (await field("Trinken bis").inputValue()) === "2040",
);
check("Das Foto steht im Formular", await loaded(seen(page.getByAltText("Foto des Etiketts"))));
check("Nichts wird automatisch gespeichert", (await allWines()).length === 0);

{
  const log = await ai.log();
  const call = log[0] ?? {};
  check("Genau ein KI-Aufruf für das Etikett", log.length === 1 && call.kind === "scan", JSON.stringify(log.map((entry) => entry.kind)));
  check("… mit Antwort-Schema, als JSON", call.has_schema === true && call.mime_type === "application/json");
  check("… ohne Speicherung beim Anbieter (store: false)", call.store === false);
  check("… Text zuerst, dann das Bild", (call.parts ?? []).join() === "text,image", (call.parts ?? []).join());
  check("… gezählt für das Tageslimit, samt der Preissuche", await eventually(() => aiCalls() === 2), String(aiCalls()));
  check(
    "… und ohne Angaben zum Konto",
    !JSON.stringify(call).includes(EMAIL) && !JSON.stringify(call).includes(userId),
  );
}
{
  console.log("Preis und Bewertung nach dem Scan");
  const card = seen(page.locator("section").filter({ has: page.getByRole("heading", { name: "Preis und Bewertung", exact: true }) }));
  check("Erscheint von selbst, mit Preis und Note", (await shows(card.getByText("CHF 48.00 (Beispielhandel, 2016)"))) && (await card.getByText("4.2 von 5 (Vivino)").isVisible()));
  check("… mit Quelle", (await card.getByRole("link", { name: "example.com" }).getAttribute("href")) === "https://example.com/barolo");
  check("… und Googles Suchvorschlägen, ohne Skripte", (await card.locator("iframe").getAttribute("sandbox")) === "allow-popups allow-popups-to-escape-sandbox");
  const [call] = (await ai.all()).filter((entry) => entry.kind === "market");
  check("Genau eine Suche, ohne Speicherung und ohne Konto", (await ai.calls("market")) === 1 && call.store === false && !JSON.stringify(call).includes(EMAIL), JSON.stringify(call));
  await card.scrollIntoViewIfNeeded();
  await shot("p4-13-preis");
  const anonymous = await fetch(`${BASE}/api/market`, { method: "POST", body: JSON.stringify({ name: "Barolo" }) });
  check("Ohne Anmeldung keine Suche", anonymous.status !== 200 || !(anonymous.headers.get("content-type") ?? "").includes("json"), String(anonymous.status));
  check("… und kein Aufruf", (await ai.calls("market")) === 1);
}
{
  const stored = photos();
  const large = stored.find((name) => !name.endsWith("-klein.jpg"));
  const small = stored.find((name) => name.endsWith("-klein.jpg"));
  check("Im Storage liegen das Foto und ein kleines Bild für die Liste", stored.length === 2 && large && small, stored.join(" "));
  check("Der Pfad beginnt mit der Konto-Kennung", stored.every((name) => name.startsWith(`${userId}/`)));
  const big = await storedPhoto(large);
  check(
    "Das Foto wurde im Browser verkleinert: lange Seite 1600 px (aufgenommen mit 2400 px)",
    big.size?.height === 1600 && big.size?.width === 1200,
    JSON.stringify(big.size),
  );
  const little = await storedPhoto(small);
  check("Das kleine Bild: lange Seite 320 px", little.size?.height === 320, JSON.stringify(little.size));
  check("Das kleine Bild ist leicht (unter 40 kB)", little.bytes < 40_000, `${little.bytes} Bytes`);
  check("Der Entwurf merkt sich das Foto", ((await draft()) ?? "").includes(large));
}
await checkRules(page, "Formular nach dem Scan");
await shot("p4-03-formular");

// Ein Feld von Hand ändern: Sein Vermerk verschwindet, die anderen bleiben.
{
  const before = await marks().count();
  const producerMark = await markOf("Produzent");
  check("«bitte prüfen» steht beim Produzenten", await producerMark.isVisible());
  await field("Produzent").fill("Tenuta Montebello di Sopra");
  check("Nach dem Ändern ist der Vermerk beim Produzenten weg", await gone(producerMark));
  check("… die anderen bleiben", (await marks().count()) === before - 1, `${before} → ${await marks().count()}`);
  await field("Produzent").fill("Tenuta Montebello");
}
await field("Trinken bis").scrollIntoViewIfNeeded();
await shot("p4-04-formular-wein-info");

await save();
const baroloWine = await wineNamed("Barolo Riserva");
check("Gespeichert: Seite des Weins", (await heading().textContent()).trim() === "Barolo Riserva 2016");
check("Das Etikett steht gross über dem Namen", await loaded(seen(page.getByAltText(/^Etikett von/))));
check("Wein-Info ist als «KI-Einschätzung» gekennzeichnet", await words("KI-Einschätzung").isVisible());
check("Wein-Info: Beschreibung", await seen(page.getByText(/^Kräftiger, lange haltbarer Rotwein/)).first().isVisible());
check("Wein-Info: Trinkfenster mit Trinkreife", /2024 bis 2040\s*Trinkreif/.test(await detail("Trinkfenster").textContent()), await detail("Trinkfenster").textContent());
check("Wein-Info: Serviertemperatur", (await detail("Serviertemperatur").textContent()).trim() === "16–18 °C");
check("Wein-Info: Dekantieren", (await detail("Dekantieren").textContent()).trim() === "1 bis 2 Stunden dekantieren");
check("Wein-Info: Passt zu", (await seen(page.getByRole("heading", { name: "Passt zu" }).locator("xpath=following-sibling::ul")).locator("li").allTextContents()).join() === "Brasato,Trüffel-Risotto,Wild,Hartkäse");
check("Bei vorhandener Wein-Info heisst der Knopf «Neu erzeugen»", await button("Neu erzeugen").isVisible());
check(
  "In der Datenbank: Foto, Wein-Info als «ki», Glas laut Riedel",
  baroloWine?.label_photo_path?.startsWith(`${userId}/`) &&
    baroloWine.info_source === "ki" &&
    baroloWine.info_food.length === 4 &&
    baroloWine.info_taste?.join() === "4,1,5,4" &&
    baroloWine.info_drink_from === 2024 &&
    baroloWine.info_drink_until === 2040 &&
    baroloWine.glass === "pinot_noir" &&
    baroloWine.glass_source === "riedel_liste",
  JSON.stringify({ photo: baroloWine?.label_photo_path, info: baroloWine?.info_source, glass: baroloWine?.glass_source }),
);
check("Der Entwurf ist weg", (await draft()) === null);
{
  const card = seen(page.locator("main"));
  const rows = await card.getByRole("heading", { name: "Geschmack" }).locator("xpath=following-sibling::ul/li").allTextContents();
  check("Geschmack: vier Balken in fester Reihenfolge", rows.join("|") === "WeichSäure4 von 5|TrockenSüss1 von 5|SanftTannin5 von 5|LeichtKräftig4 von 5", rows.join("|"));
  const overlap = await card.locator("li:has(.bg-wine-rot)").evaluateAll((items) => items.some((item) => {
    const mark = item.querySelector(".bg-wine-rot").getBoundingClientRect();
    return [item.children[0], item.children[2]].some((word) => { const range = document.createRange(); range.selectNodeContents(word); const box = range.getBoundingClientRect(); return box.left < mark.right && box.right > mark.left; });
  }));
  check("Die Marke verdeckt kein Wort", !overlap);
  const spill = await card.locator("li:has(.bg-wine-rot)").evaluateAll((items) => items.some((item) => item.children[0].scrollWidth > item.children[0].clientWidth + 1 || item.children[2].scrollWidth > item.children[2].clientWidth + 1));
  check("Jedes Wort hat einzeilig Platz", !spill);
  check("Gerichte als einzelne Schilder", (await card.getByRole("heading", { name: "Passt zu" }).locator("xpath=following-sibling::ul/li").count()) === 4);
  await card.getByRole("heading", { name: "Geschmack" }).scrollIntoViewIfNeeded();
  await shot("p4-15-geschmack");
}
check("Beim Speichern wurde die KI nicht nochmals gefragt", (await ai.log()).length === 1);
await checkRules(page, "Wein mit Foto");
await shot("p4-05-wein");
await seen(page.getByRole("heading", { name: "Wein-Info" })).scrollIntoViewIfNeeded();
await shot("p4-06-wein-info");

await openKeller();
{
  const card = cards().filter({ hasText: "Barolo Riserva 2016" });
  check("Keller: Die Karte zeigt das Etikett", await loaded(card.locator("img")));
  const width = await card.locator("img").evaluate((img) => img.naturalWidth);
  check("… als kleines Bild (höchstens 320 px), nicht als grosses Foto", width > 0 && width <= 320, `${width} px`);
  check("… und die Trinkreife", (await card.locator("[data-drink]").textContent()).trim() === "Trinkreif");
}
await checkRules(page, "Keller mit Foto");
await shot("p4-07-keller");

// =======================================================================================
console.log("— Duplikat-Prüfung —");
await openStart();
await takePhoto(barolo, "Aus der Galerie wählen");
check("Dasselbe Etikett nochmals: Formular ist gefüllt", (await formReady()) && (await field("Name des Weins").inputValue()) === "Barolo Riserva");
check("Vor dem Speichern liegt das zweite Foto im Storage", await photoCount(4));
const question = words("Diesen Wein hast du schon. Bestand erhöhen?");
// Ein Tipp im selben Augenblick, in dem die Frage erscheint – wie ein Finger, der noch
// über «Speichern» schwebt. Die Seite tippt selbst, sobald der Knopf dasteht: Von aussen
// wäre das Skript je nach Antwortzeit des Servers einmal früh und einmal zu spät dran.
const tapped = page.evaluate(
  () =>
    new Promise((resolve) => {
      const observer = new MutationObserver(() => {
        const yes = [...document.querySelectorAll("button")].find(
          (item) => item.textContent.trim() === "Ja, Bestand erhöhen" && item.getClientRects().length > 0,
        );
        if (!yes) return;
        observer.disconnect();
        requestAnimationFrame(() => {
          yes.click();
          resolve(true);
        });
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }),
);
await button("Speichern").click();
await tapped;
await sleep(0.4);
check(
  "Ein Tipp auf die eben erschienene Antwort zählt nicht",
  (await question.isVisible()) && bottlesOf(await wineNamed("Barolo Riserva")) === 1,
);
check("Statt zu speichern, fragt die App nach", await shows(question));
check(
  "Die Frage nennt den Wein und was dazukommt",
  await shows(seen(page.getByText(/Barolo Riserva 2016: 1 Flasche im Keller\. Deine Flasche kommt dazu\./))),
);
await checkRules(page, "Duplikat-Frage");
await shot("p4-08-duplikat");
await answer(button("Nein, zurück zum Formular"));
check("«Nein»: zurück im Formular, nichts geändert", (await shows(button("Speichern"))) && (await allWines()).length === 1);
await button("Speichern").click();
await answer(button("Ja, Bestand erhöhen"));
await page.waitForURL(`${BASE}/wein/${baroloWine.id}`);
check("«Ja»: Es geht zum vorhandenen Wein", await shows(link("Bearbeiten")));
check("Der Bestand ist um eine Flasche höher", await eventually(async () => bottlesOf(await wineNamed("Barolo Riserva")) === 2));
check("Es gibt keinen zweiten Eintrag", (await allWines()).length === 1);
check("Das überzählige Foto ist wieder weg", await photoCount(2), photos().join(" "));
check("Das Foto des vorhandenen Weins bleibt", (await wineNamed("Barolo Riserva")).label_photo_path === baroloWine.label_photo_path);

// =======================================================================================
console.log("— Mehrere Weine im Bild —");
await ai.mode({ scan: "many" });
await openStart();
await takePhoto(wineList);
check("Die App fragt «Welchen Wein meinst du?»", await shows(seen(page.getByRole("heading", { name: "Welchen Wein meinst du?" })), 30));
check("Zur Wahl stehen die drei Weine und «Keiner davon»", (await seen(page.getByRole("listitem").getByRole("button")).count()) === 3 && (await button("Keiner davon").isVisible()));
await checkRules(page, "Welchen Wein meinst du");
await shot("p4-09-auswahl");
await sleep(0.9);
await seen(page.getByRole("listitem").getByRole("button")).filter({ hasText: "Dôle" }).click();
check(
  "Gewählt: Der Wein steht im Formular",
  (await formReady()) &&
    (await field("Name des Weins").inputValue()) === "Dôle" &&
    (await field("Produzent").inputValue()) === "Domaine du Lac" &&
    (await field("Rebsorten").inputValue()) === "Pinot Noir, Gamay",
);
check("Ohne Wein-Info: Sie lässt sich von Hand eintragen", await button("Wein-Info von Hand eintragen").isVisible());
check("Die Weinkarte bleibt als Foto", await loaded(seen(page.getByAltText("Foto des Etiketts"))));
await cancelForm();
check("Abgebrochen: Das Foto der Weinkarte ist wieder weg", await photoCount(2), photos().join(" "));

await openStart();
await takePhoto(wineList);
await shows(button("Keiner davon"), 30);
await answer(button("Keiner davon"));
check(
  "«Keiner davon»: leeres Formular, das Foto bleibt",
  (await formReady()) && (await field("Name des Weins").inputValue()) === "" && (await loaded(seen(page.getByAltText("Foto des Etiketts")))),
);
check("… ohne Hinweis «vom Etikett»", (await note(READ_NOTE).count()) === 0);
await button("Foto entfernen").click();
await answer(button("Ja, entfernen"));
check("«Foto entfernen»: Im Formular stehen wieder die beiden Foto-Knöpfe", await shows(button("Etikett fotografieren")));
check("… und das Foto ist aus dem Storage gelöscht", await photoCount(2), photos().join(" "));
await cancelForm();
await ai.mode({ scan: "ok" });

// =======================================================================================
console.log("— Wenn das Lesen scheitert: nie blockieren —");
expectFailures = true;

await ai.mode({ scan: "none" });
await openStart();
await takePhoto(other);
check("Kein Wein erkannt: Das sagt die App", (await formReady()) && (await shows(note("Auf dem Foto war kein Wein zu erkennen."))));
check("… das Foto bleibt, das Formular ist leer", (await loaded(seen(page.getByAltText("Foto des Etiketts")))) && (await field("Name des Weins").inputValue()) === "");

for (const [mode, name] of [
  ["error", "Störung beim KI-Dienst"],
  ["garbage", "Unlesbare Antwort"],
  ["cut", "Abgeschnittene Antwort"],
  ["quota", "KI-Dienst lehnt ab"],
]) {
  await ai.mode({ scan: mode });
  await takePhoto(other, "Anderes Foto wählen");
  check(
    `${name}: verständliche Meldung, Formular bleibt bedienbar`,
    (await shows(note("Das Etikett konnte gerade nicht gelesen werden."), 30)) && (await button("Speichern").isEnabled()),
  );
  check(`${name}: «Etikett nochmals lesen» wird angeboten`, await button("Etikett nochmals lesen").isVisible());
}
check("Das jeweils ersetzte Foto wurde gelöscht (nur das letzte bleibt)", await photoCount(4), photos().join(" "));
await checkRules(page, "Formular nach gescheitertem Scan");
await shot("p4-10-scan-gescheitert");

await ai.mode({ scan: "ok" });
{
  const before = await ai.calls("scan");
  await answer(button("Etikett nochmals lesen"));
  check(
    "«Etikett nochmals lesen»: Jetzt füllt sich das Formular",
    (await eventually(async () => (await field("Name des Weins").inputValue()) === "Barolo Riserva", 30)) &&
      (await note(READ_NOTE).first().isVisible()),
  );
  check("… mit demselben Foto, ohne neuen Upload", (await ai.calls("scan")) === before + 1 && photos().length === 4);
}

// Die KI hängt: «Nicht warten» führt sofort ins Formular.
await ai.mode({ scan: "hang" });
await takePhoto(other, "Anderes Foto wählen");
await shows(button("Nicht warten und von Hand erfassen"), 15);
await answer(button("Nicht warten und von Hand erfassen"));
check(
  "«Nicht warten»: Formular steht da, mit Foto und den bisherigen Eingaben",
  (await formReady(5)) && (await field("Name des Weins").inputValue()) === "Barolo Riserva" && (await loaded(seen(page.getByAltText("Foto des Etiketts")))),
);
check("… ohne Fehlermeldung", (await note(/konnte|zu lange/).count()) === 0);

// … und wer wartet, bekommt nach 20 Sekunden eine Meldung statt eines ewigen Ladekreises.
{
  const started = Date.now();
  await takePhoto(other, "Anderes Foto wählen");
  const told = await shows(note("Das Lesen des Etiketts hat zu lange gedauert."), 35);
  const seconds = Math.round((Date.now() - started) / 1000);
  check("Zeitlimit: Nach rund 20 Sekunden bricht die App ab und sagt es", told && seconds >= 18 && seconds <= 28, `${seconds} s`);
  check("… mit «Etikett nochmals lesen»", await button("Etikett nochmals lesen").isVisible());
}
await ai.mode({ scan: "ok" });

// Das Foto lässt sich nicht hochladen.
{
  const stored = photos().length;
  const scans = await ai.calls("scan");
  await page.route("**/storage/v1/object/upload/sign/**", (route) => route.abort());
  await takePhoto(barolo, "Anderes Foto wählen");
  check("Upload scheitert: Die App sagt es", await shows(note("Das Foto konnte nicht hochgeladen werden."), 15));
  check("… und fragt die KI nicht", (await ai.calls("scan")) === scans);
  check("… das bisherige Foto bleibt im Formular", (await loaded(seen(page.getByAltText("Foto des Etiketts")))) && photos().length === stored);
  await page.unroute("**/storage/v1/object/upload/sign/**");
  await answer(button("Nochmals hochladen"));
  check("«Nochmals hochladen»: Diesmal klappt es, das Etikett wird gelesen", await eventually(async () => (await ai.calls("scan")) === scans + 1, 30));
  check("… und der Hinweis «vom Etikett» steht da", await shows(note(READ_NOTE), 30));
}

// Eine Datei, die kein Foto ist.
await photoInput("Anderes Foto wählen").setInputFiles({ name: "notiz.txt", mimeType: "text/plain", buffer: Buffer.from("kein Bild") });
check("Kein Foto gewählt, sondern eine andere Datei: verständliche Meldung", await shows(note("Dieses Foto kann die App nicht lesen.")));
await cancelForm();
check("Nach dem Abbrechen bleibt nur das Foto des gespeicherten Weins", await photoCount(2), photos().join(" "));

// =======================================================================================
console.log("— Tageslimit —");
{
  const [wine] = await allWines();
  await page.goto(`${BASE}/wein/${wine.id}`);
  const before = await ai.calls("market");
  await ai.mode({ market: "none" });
  await button("Preis suchen").click();
  check("Nichts gefunden: Das steht so da", await shows(words("Zu diesem Wein war nichts Verlässliches zu finden")));
  check("Beim gespeicherten Wein sucht die App erst auf Knopfdruck", (await ai.calls("market")) === before + 1);
  await ai.mode({ market: "ok" });
  await page.reload();
  setAiCalls(userId, 40);
  await button("Preis suchen").click();
  check("Preissuche am Limit: freundlicher Hinweis", await shows(words("Für heute sind die KI-Abfragen aufgebraucht. Morgen geht es wieder.")));
}
setAiCalls(userId, 40);
{
  const before = (await ai.log()).length;
  await openStart();
  await takePhoto(other);
  check("40 Aufrufe sind verbraucht: freundlicher Hinweis", (await formReady()) && (await shows(note("Für heute sind die KI-Abfragen aufgebraucht."))));
  check("… das Foto bleibt, das Formular ist zum Ausfüllen bereit", (await loaded(seen(page.getByAltText("Foto des Etiketts")))) && (await field("Name des Weins").isEditable()));
  check("… kein «nochmals lesen» (heute geht es nicht mehr)", (await button("Etikett nochmals lesen").count()) === 0);
  check("… und die KI wurde nicht gefragt", (await ai.log()).length === before && aiCalls() === 40);
  await checkRules(page, "Formular bei erreichtem Tageslimit");
  await shot("p4-11-tageslimit");

  // Von Hand ausfüllen und speichern – ein Wein, der nicht auf Riedels Liste steht.
  await field("Name des Weins").fill("Humagne Rouge");
  await choice("Rot").click();
  await field("Rebsorten").fill("Humagne Rouge");
  check("Nicht auf der Liste: Das Formular sagt, dass beim Speichern gesucht wird", await shows(words("Nicht auf Riedels Liste. Beim Speichern sucht die App das ähnlichste Glas.")));
  await save();
  const humagne = await wineNamed("Humagne Rouge");
  check(
    "Speichern klappt trotz Limit: Standard-Glas, Foto dabei",
    humagne?.glass_source === "standard" && humagne.label_photo_path !== null,
    JSON.stringify({ glass: humagne?.glass, source: humagne?.glass_source }),
  );
  check("… ohne KI-Aufruf", (await ai.log()).length === before);

  await button("Wein-Info ergänzen").click();
  check("«Wein-Info ergänzen» am Limit: freundlicher Hinweis", await shows(note("Für heute sind die KI-Abfragen aufgebraucht.")));
  check("… ohne KI-Aufruf", (await ai.log()).length === before);
}
setAiCalls(userId, 5);
expectFailures = false;

// =======================================================================================
console.log("— Ohne Foto: Wein eintippen, die KI füllt aus —");
await ai.reset();
await openStart();
await button("Ohne Foto suchen").click();
const wineQuery = field("Welcher Wein ist es?");
await wineQuery.waitFor();
await checkRules(page, "Suche ohne Foto");
await shot("p4-15-suche");
await button("Wein suchen").click();
check("Leere Suche: Hinweis, kein KI-Aufruf", (await shows(words("Bitte tippe zuerst den Namen des Weins ein."))) && (await ai.log()).length === 0);

await wineQuery.fill("Tignanelo 2019");
await ai.mode({ delayMs: 1500 });
await page.keyboard.press("Enter");
check("Während der Suche steht da, was gesucht wird", await shows(words("«Tignanelo 2019» wird gesucht …")));
await ai.mode({ delayMs: 0 });
await button("Speichern").waitFor();
{
  const read = async (label) => field(label).inputValue();
  const filled = [await read("Produzent"), await read("Name des Weins"), await read("Jahrgang"), await read("Region"), await read("Rebsorten")];
  check("Ein Treffer: Das Formular ist ausgefüllt", filled.join("|") === "Marchesi Antinori|Tignanello|2019|Toskana|Sangiovese, Cabernet Sauvignon, Cabernet Franc", filled.join("|"));
  check("… mit dem Hinweis, dass die Angaben von der KI stammen", await words("Die Angaben stammen von der KI. Bitte prüfe sie, bevor du speicherst.").isVisible());
  check("… und «bitte prüfen» an den Feldern", (await page.getByText("bitte prüfen", { exact: true }).filter({ visible: true }).count()) >= 5);
  const log = await ai.log();
  const asked = log.find((entry) => entry.kind === "search");
  check("Eine Suche mit dem eingetippten Text, ohne Bild", log.filter((entry) => entry.kind === "search").length === 1 && asked.text.includes("Tignanelo 2019") && asked.parts.join() === "text", JSON.stringify(asked?.text));
  check("Preis und Bewertung werden danach von selbst gesucht", await eventually(async () => (await ai.calls("market")) === 1));
  await shot("p4-16-suche-gefunden");
}
await button("Abbrechen").click();
await answer(button("Ja, verwerfen"));

await openStart();
await button("Ohne Foto suchen").click();
await wineQuery.fill("Tignanello");
await button("Wein suchen").click();
await button("Speichern").waitFor();
check("Ohne eingetippten Jahrgang bleibt das Feld leer, auch wenn die KI einen nennt", (await field("Jahrgang").inputValue()) === "");
await button("Abbrechen").click();
await answer(button("Ja, verwerfen"));

await openStart();
await ai.mode({ search: "many" });
await button("Ohne Foto suchen").click();
await wineQuery.fill("Domaine du Lac");
await button("Wein suchen").click();
check("Mehrere Treffer: «Welchen Wein meinst du?»", (await shows(seen(page.getByRole("heading", { name: "Welchen Wein meinst du?" })))) && (await words("Mehrere Weine passen dazu").isVisible()));
await answer(button("Keiner davon"));
check("«Keiner davon»: zurück zur Suche, der Text ist noch da", (await shows(note("Dazu wurde kein Wein gefunden."))) && (await wineQuery.inputValue()) === "Domaine du Lac");
await button("Wein suchen").click();
await answer(seen(page.getByRole("button", { name: /^Dôle/ })));
check("Gewählter Treffer steht im Formular", await eventually(async () => (await field("Name des Weins").inputValue()) === "Dôle"));
await button("Abbrechen").click();
await answer(button("Ja, verwerfen"));

expectFailures = true;
await openStart();
await ai.mode({ search: "none" });
await button("Ohne Foto suchen").click();
await wineQuery.fill("Hauswein Nonna 2020");
await button("Wein suchen").click();
check("Nichts gefunden: Hinweis bei der Suche", await shows(note("Dazu wurde kein Wein gefunden.")));
await ai.mode({ search: "error" });
await button("Wein suchen").click();
check("KI-Störung: verständliche Meldung, die Suche bleibt offen", await shows(note("Der Wein konnte gerade nicht gesucht werden.")));
await checkRules(page, "Suche mit Meldung");
await answer(button("Selbst ausfüllen"));
check(
  "«Selbst ausfüllen» nimmt Name und Jahrgang mit",
  (await shows(field("Name des Weins"))) && (await field("Name des Weins").inputValue()) === "Hauswein Nonna" && (await field("Jahrgang").inputValue()) === "2020",
);
await button("Abbrechen").click();
await answer(button("Ja, verwerfen"));
expectFailures = false;

// =======================================================================================
console.log("— Glas von der KI (nicht auf Riedels Liste) —");
await ai.reset();
await openStart();
await byHand(page);
await field("Produzent").fill("Cave des Alpes");
await field("Name des Weins").fill("Cornalin");
await field("Jahrgang").fill("2021");
await choice("Rot").click();
await field("Region").fill("Wallis");
await field("Rebsorten").fill("Cornalin");
check("Formular: «Beim Speichern sucht die App das ähnlichste Glas»", await shows(words("Nicht auf Riedels Liste. Beim Speichern sucht die App das ähnlichste Glas.")));
await save();
{
  const cornalin = await wineNamed("Cornalin");
  const log = await ai.log();
  check("Beim Speichern wurde die KI einmal nach dem Glas gefragt", log.length === 1 && log[0].kind === "glass", JSON.stringify(log.map((entry) => entry.kind)));
  check("… nur mit Text, ohne Bild", (log[0]?.parts ?? []).join() === "text", (log[0]?.parts ?? []).join());
  check(
    "… mit den Angaben zum Wein und Riedels Liste",
    /Cornalin/.test(log[0]?.text ?? "") && /Wallis/.test(log[0]?.text ?? "") && /Pinot Noir/.test(`${log[0]?.text} ${log[0]?.system_instruction}`),
  );
  check(
    "Gespeichert als Glas der KI mit ähnlichstem Eintrag und Begründung",
    cornalin?.glass === "syrah_shiraz" && cornalin.glass_source === "ki" && cornalin.glass_match === "Syrah Alte Welt" && Boolean(cornalin.glass_reason),
    JSON.stringify({ glass: cornalin?.glass, source: cornalin?.glass_source, match: cornalin?.glass_match }),
  );
  check("Anzeige: «Nicht auf Riedels Liste. Am ähnlichsten: Syrah Alte Welt»", await shows(seen(page.getByText(/Nicht auf Riedels Liste\. Am ähnlichsten: Syrah Alte Welt/))));
  check("… mit der Begründung der KI", await seen(page.getByText("Würzig, dunkelfruchtig und kräftig wie ein Syrah aus dem Rhonetal.")).first().isVisible());
  const { data: rules } = await db.from("glass_rules").select("*");
  const rule = rules?.find((item) => item.source === "ki");
  check(
    "Die Antwort ist als KI-Regel für die Rebsorte gemerkt",
    rule?.key_type === "grape" && rule.key === "cornalin" && rule.glass === "syrah_shiraz" && rule.color === "rot",
    JSON.stringify(rule ?? null),
  );
  await checkRules(page, "Wein mit Glas von der KI");
  await seen(page.getByRole("heading", { name: "Glas" })).scrollIntoViewIfNeeded();
  await shot("p4-12-glas-ki");
}

// Derselbe Wein nochmals in anderem Jahrgang: gleiche Sorte, gleiches Glas, keine neue Frage.
await openStart();
await byHand(page);
await field("Name des Weins").fill("Cornalin Vieilles Vignes");
await choice("Rot").click();
await field("Rebsorten").fill("Cornalin");
check("Zweiter Cornalin: Das Formular kennt das Glas schon", await shows(seen(page.getByText(/Am ähnlichsten: Syrah Alte Welt/))));
await save();
{
  const second = await wineNamed("Cornalin Vieilles Vignes");
  check("… gleiche Sorte, gleiches Glas", second?.glass === "syrah_shiraz" && second.glass_source === "ki");
  check("… ohne neue Frage an die KI", (await ai.log()).length === 1);
}

// Bearbeiten ohne Änderung am Wein selbst: Das Glas bleibt, die KI wird nicht gefragt.
await openWine("Cornalin 2021");
await openEdit();
check("Bearbeiten: Das Glas der KI steht im Formular", await shows(seen(page.getByText(/Am ähnlichsten: Syrah Alte Welt/))));
await field("Notizen").fill("Vom Winzer direkt");
await save();
{
  const cornalin = await wineNamed("Cornalin");
  check("Notiz geändert: Glas der KI bleibt, keine neue Frage", cornalin.glass_source === "ki" && cornalin.notes === "Vom Winzer direkt" && (await ai.log()).length === 1);
}

// Die KI antwortet nicht: Standard-Glas, gespeichert wird trotzdem.
expectFailures = true;
await ai.mode({ glass: "error" });
await openStart();
await byHand(page);
await field("Name des Weins").fill("Diolinoir");
await choice("Rot").click();
await field("Rebsorten").fill("Diolinoir");
await save();
{
  const wine = await wineNamed("Diolinoir");
  check("KI-Störung beim Glas: Der Wein ist gespeichert, mit Standard-Glas", wine?.glass_source === "standard", JSON.stringify({ glass: wine?.glass, source: wine?.glass_source }));
  const { data: rules } = await db.from("glass_rules").select("key").eq("source", "ki");
  check("… und nichts Falsches gemerkt", rules?.length === 1, JSON.stringify(rules));
}
await ai.mode({ glass: "ok" });
expectFailures = false;

// =======================================================================================
console.log("— Wein-Info ergänzen und neu erzeugen —");
await ai.reset();
await openWine("Cornalin 2021");
check("Ohne Wein-Info: Die Seite sagt, was fehlt", await shows(seen(page.getByText(/^Noch keine Wein-Info\./))));
await ai.mode({ delayMs: 1200 });
await button("Wein-Info ergänzen").click();
check("Währenddessen: «Die Wein-Info wird geschrieben …»", await shows(seen(page.getByText("Die Wein-Info wird geschrieben …"))));
check("Danach steht die Wein-Info da, als KI-Einschätzung", (await shows(words("KI-Einschätzung"), 15)) && (await detail("Serviertemperatur").isVisible()));
await ai.mode({ delayMs: 0 });
{
  const log = await ai.log();
  const cornalin = await wineNamed("Cornalin");
  check("Ein Text-Aufruf ohne Bild", log.length === 1 && log[0].kind === "info" && log[0].parts.join() === "text", JSON.stringify(log.map((entry) => entry.parts)));
  check("… mit den Angaben zum Wein, ohne Notizen und Preis", /Cornalin/.test(log[0].text) && !/Winzer direkt/.test(JSON.stringify(log[0])));
  check("In der Datenbank als «ki»", cornalin.info_source === "ki" && cornalin.info_description !== null);
}
await button("Neu erzeugen").click();
check("«Neu erzeugen» fragt vor dem Überschreiben", await shows(words("Wein-Info neu erzeugen? Die jetzige wird überschrieben.")));
await answer(button("Ja, neu erzeugen"));
check("Nach dem «Ja» wird neu gefragt", await eventually(async () => (await ai.log()).length === 2));
await shows(button("Neu erzeugen"));

// Von Hand geändert: «bearbeitet», und «Neu erzeugen» warnt eigens.
await openEdit();
check("Bearbeiten: Die Wein-Info steht im Formular, als KI-Einschätzung", await words("KI-Einschätzung. Du kannst jede Angabe ändern.").isVisible());
await field("Serviertemperatur").fill("15–17 °C");
check("Nach einer Änderung von Hand ist es keine KI-Einschätzung mehr", await gone(words("KI-Einschätzung. Du kannst jede Angabe ändern.")));
await save();
{
  const cornalin = await wineNamed("Cornalin");
  check("Gespeichert als «bearbeitet»", cornalin.info_source === "bearbeitet" && cornalin.info_serving_temp === "15–17 °C", cornalin.info_source);
  check("Anzeige: «Von dir bearbeitet»", await shows(words("Von dir bearbeitet")));
}
await button("Neu erzeugen").click();
check(
  "«Neu erzeugen» sagt, dass auch die eigenen Änderungen überschrieben würden",
  await shows(words("Wein-Info neu erzeugen? Die jetzige wird überschrieben, auch was du von Hand geändert hast.")),
);
await checkRules(page, "Wein-Info: Rückfrage vor dem Überschreiben");
await shot("p4-13-neu-erzeugen");
await answer(button("Abbrechen"));
check("«Abbrechen»: nichts überschrieben", (await wineNamed("Cornalin")).info_serving_temp === "15–17 °C" && (await ai.log()).length === 2);

// Anderes ändern, Wein-Info nicht anfassen: Sie bleibt, wie sie ist.
await openWine("Barolo Riserva 2016");
await openEdit();
await field("Notizen").fill("Geschenk zum Sechzigsten");
await save();
check("Notiz geändert: Die Wein-Info bleibt «ki»", (await wineNamed("Barolo Riserva")).info_source === "ki");

// Die KI antwortet nicht oder weiss nichts.
expectFailures = true;
await ai.mode({ info: "error" });
await openWine("Diolinoir");
await button("Wein-Info ergänzen").click();
check("KI-Störung: verständliche Meldung", await shows(note("Die Wein-Info konnte gerade nicht geholt werden."), 15));
await ai.mode({ info: "none" });
await button("Wein-Info ergänzen").click();
check("KI weiss zu wenig: Das sagt die App, statt etwas zu erfinden", await shows(note("Zu diesem Wein weiss die KI zu wenig"), 15));
check("… und speichert nichts", (await wineNamed("Diolinoir")).info_source === null || (await wineNamed("Diolinoir")).info_description === null);
await ai.mode({ info: "ok" });
expectFailures = false;

// =======================================================================================
console.log("— Foto beim Bearbeiten: ersetzen und entfernen —");
await ai.reset();
await openWine("Barolo Riserva 2016");
await openEdit();
check("Bearbeiten: Das Foto steht im Formular", await loaded(seen(page.getByAltText("Foto des Etiketts"))));
{
  const before = (await wineNamed("Barolo Riserva")).label_photo_path;
  await takePhoto(other, "Anderes Foto wählen");
  check("Neues Foto: Es wird hochgeladen, aber nicht gelesen", (await photoCount(photos().length)) && (await eventually(() => photos().length === 6)) && (await ai.log()).length === 0, `${photos().length} Dateien, ${(await ai.log()).length} Aufrufe`);
  check("… und die Angaben bleiben, wie sie sind", (await field("Name des Weins").inputValue()) === "Barolo Riserva");
  check("Bis zum Speichern bleibt das alte Foto am Wein", (await wineNamed("Barolo Riserva")).label_photo_path === before);
  await save();
  const after = (await wineNamed("Barolo Riserva")).label_photo_path;
  check("Gespeichert: Der Wein hat das neue Foto", after !== before && after?.startsWith(`${userId}/`));
  check("… das alte ist aus dem Storage gelöscht", (await eventually(() => !photos().includes(before))) && photos().length === 4, photos().join(" "));
  check("… und die Seite zeigt das neue", await loaded(seen(page.getByAltText(/^Etikett von/))));

  // Abbrechen nach einem neuen Foto: Das gespeicherte bleibt.
  await openEdit();
  await takePhoto(barolo, "Anderes Foto wählen");
  await eventually(() => photos().length === 6);
  await button("Abbrechen").click();
  await answer(button("Ja, verwerfen"));
  await page.waitForURL(/\/wein\/[0-9a-f-]{36}$/);
  check("Abgebrochen: Das gespeicherte Foto bleibt, das neue ist weg", (await wineNamed("Barolo Riserva")).label_photo_path === after && (await photoCount(4)), photos().join(" "));

  await openEdit();
  await button("Foto entfernen").click();
  await answer(button("Ja, entfernen"));
  check("«Foto entfernen»: Bis zum Speichern bleibt es am Wein", (await wineNamed("Barolo Riserva")).label_photo_path === after && photos().includes(after));
  await save();
  check("Gespeichert: Der Wein hat kein Foto mehr", (await wineNamed("Barolo Riserva")).label_photo_path === null);
  check("… und es ist aus dem Storage gelöscht", await photoCount(2), photos().join(" "));
  check("Die Seite zeigt wieder die gezeichnete Flasche", (await seen(page.getByAltText(/^Etikett von/)).count()) === 0 && (await seen(page.locator("header svg")).count()) === 1);
}

console.log("— Wein mit Foto löschen —");
await openWine("Humagne Rouge");
await button("Wein löschen").click();
await answer(button("Ja, löschen"));
await page.waitForURL(`${BASE}/`);
check("Gelöscht: Auch seine Fotos sind weg", (await wineNamed("Humagne Rouge")) === null && (await photoCount(0)), photos().join(" "));

// =======================================================================================
console.log("— Entwurf mit Foto —");
await openStart();
await takePhoto(barolo);
await formReady();
await field("Notizen").fill("Noch nicht fertig");
await sleep(0.5);
await page.reload();
check("Nach dem Neuladen: Der Entwurf ist wieder da", (await shows(button("Entwurf verwerfen"))) && (await field("Notizen").inputValue()) === "Noch nicht fertig");
check("… mit dem Foto", await loaded(seen(page.getByAltText("Foto des Etiketts")), 15));
check("… und mit den Vermerken «bitte prüfen»", (await marks().count()) >= 7, String(await marks().count()));
await button("Entwurf verwerfen").click();
await answer(button("Ja, verwerfen"));
check("Entwurf verworfen: Das Foto ist aus dem Storage gelöscht", await photoCount(0), photos().join(" "));
check("… und es geht wieder mit dem Foto los", await shows(button("Etikett fotografieren")));

// =======================================================================================
console.log("— Trinkreife im Keller —");
const year = Number(new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", year: "numeric" }).format(new Date()));
await wipe(db);
const base = { color: "rot", glass: "cabernet_merlot", glass_source: "standard" };
await createWine({ ...base, name: "Jungspund", info_drink_from: year + 3, info_drink_until: year + 12, info_source: "bearbeitet" }, { Uetikon: 6 });
await createWine({ ...base, name: "Mittendrin", info_drink_from: year - 2, info_drink_until: year + 5, info_source: "bearbeitet" }, { Uetikon: 3 });
await createWine({ ...base, name: "Letzte Runde", info_drink_from: year - 8, info_drink_until: year, info_source: "bearbeitet" }, { Bern: 2 });
await createWine({ ...base, name: "Überfällig", info_drink_from: year - 12, info_drink_until: year - 2, info_source: "bearbeitet" }, { Bern: 1 });
await createWine({ ...base, name: "Ohne Fenster" }, { Uetikon: 1 });
await openKeller();
{
  const badge = async (title) => {
    const found = cards().filter({ hasText: title }).locator("[data-drink]");
    return (await found.count()) === 0 ? null : (await found.textContent()).trim();
  };
  check("Vor dem Trinkfenster: «Noch lagern»", (await badge("Jungspund")) === "Noch lagern", await badge("Jungspund"));
  check("Im Trinkfenster: «Trinkreif»", (await badge("Mittendrin")) === "Trinkreif", await badge("Mittendrin"));
  check("Im letzten Jahr des Fensters: «Bald trinken»", (await badge("Letzte Runde")) === "Bald trinken", await badge("Letzte Runde"));
  check("Über dem Fenster: «Bald trinken»", (await badge("Überfällig")) === "Bald trinken", await badge("Überfällig"));
  check("Ohne Trinkfenster: kein Badge", (await badge("Ohne Fenster")) === null);
  check("Ohne Fotos im Keller: Karten mit der gezeichneten Flasche", (await cards().locator("img").count()) === 0);

  await button("Filter").click();
  await field("Trinkreife").selectOption({ label: "Bald trinken" });
  check("Filter «Bald trinken»: nur die beiden Weine", (await eventually(async () => (await cardTitles()).join() === "Letzte Runde,Überfällig")), (await cardTitles()).join());
  check("… oben steht die Zahl dazu", (await headline().textContent()).replace(/\s+/g, " ").trim() === "3 Flaschen · 2 Weine", await headline().textContent());
  check("… und der Knopf nennt den Filter", await button("Filter: Bald trinken").isVisible());
  await checkRules(page, "Keller mit Filter Trinkreife");
  await shot("p4-14-keller-trinkreife");
  await field("Trinkreife").selectOption({ label: "Noch lagern" });
  check("Filter «Noch lagern»", await eventually(async () => (await cardTitles()).join() === "Jungspund"), (await cardTitles()).join());
  await field("Trinkreife").selectOption({ label: "Trinkreif" });
  check("Filter «Trinkreif»", await eventually(async () => (await cardTitles()).join() === "Mittendrin"), (await cardTitles()).join());
  await button("Suche und Filter zurücksetzen").click();
  check("Zurückgesetzt: alle fünf Weine", await eventually(async () => (await cardTitles()).length === 5));
}

// Trinkfenster von Hand: wird geprüft wie alles andere.
await openWine("Ohne Fenster");
await openEdit();
await button("Wein-Info von Hand eintragen").click();
await field("Trinken ab").fill("2030");
await field("Trinken bis").fill("2025");
await button("Speichern").click();
check("«Trinken bis» vor «Trinken ab»: Das Formular sagt es", await shows(words("Das Trinkfenster endet vor seinem Anfang. Bitte prüfe die beiden Jahre.")));
await field("Trinken bis").fill(String(year + 20));
await field("Trinken ab").fill(String(year + 2));
await save();
check("Trinkfenster von Hand: gespeichert als «bearbeitet», mit Trinkreife", (await wineNamed("Ohne Fenster")).info_source === "bearbeitet" && /Noch lagern/.test(await detail("Trinkfenster").textContent()));

// =======================================================================================
console.log("— /api/scan nimmt nur eigene Fotos —");
{
  expectFailures = true;
  const post = async (data) => {
    const response = await context.request.post(`${BASE}/api/scan`, { data, failOnStatusCode: false });
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    return { status: response.status(), body };
  };
  const before = (await ai.log()).length;
  const foreign = await post({ path: "00000000-0000-4000-8000-000000000000/11111111-1111-4111-8111-111111111111.jpg" });
  check("Fremder Pfad: abgelehnt", foreign.status === 400 && foreign.body?.ok === false && foreign.body.reason === "photo", JSON.stringify(foreign));
  const climbing = await post({ path: `${userId}/../00000000-0000-4000-8000-000000000000/x.jpg` });
  check("Pfad mit «..»: abgelehnt", climbing.status === 400 && climbing.body?.reason === "photo", JSON.stringify(climbing));
  const missing = await post({ path: `${userId}/22222222-2222-4222-8222-222222222222.jpg` });
  check("Eigener Pfad ohne Datei: verständliche Absage", missing.body?.ok === false && missing.body.reason === "photo", JSON.stringify(missing));
  const nothing = await post({});
  check("Ohne Pfad: abgelehnt", nothing.status === 400 && nothing.body?.ok === false, JSON.stringify(nothing));
  check("Keiner dieser Aufrufe erreicht die KI", (await ai.log()).length === before);
  expectFailures = false;
}

// =======================================================================================
console.log("— Schmale und breite Handys —");
await wipe(db);
await ai.reset();
for (const width of [320, 412]) {
  const narrow = await browser.newContext(phone(width));
  const narrowPage = await narrow.newPage();
  narrowPage.setDefaultTimeout(10_000);
  const visible = (locator) => locator.filter({ visible: true });
  const narrowButton = (name) => visible(narrowPage.getByRole("button", { name, exact: true }));
  await login(narrowPage, EMAIL, PASSWORD);
  await narrowPage.goto(`${BASE}/wein/neu`);
  await narrowButton("Etikett fotografieren").waitFor();
  await checkRules(narrowPage, `Foto-Schritt bei ${width} px`);

  await ai.mode({ scan: "many" });
  await narrowButton("Etikett fotografieren").locator("xpath=preceding-sibling::input[1]").setInputFiles(wineList);
  await narrowButton("Keiner davon").waitFor({ timeout: 30_000 });
  await checkRules(narrowPage, `Welchen Wein meinst du bei ${width} px`);
  await sleep(0.9);
  await narrowButton("Keiner davon").click();
  await narrowButton("Speichern").waitFor();

  await ai.mode({ scan: "ok" });
  await narrowButton("Anderes Foto wählen").locator("xpath=preceding-sibling::input[1]").setInputFiles(barolo);
  await visible(narrowPage.getByText(READ_NOTE)).first().waitFor({ timeout: 30_000 });
  await checkRules(narrowPage, `Formular nach dem Scan bei ${width} px`);
  if (width === 320) await screenshot(narrowPage, "p4-15-formular-320");
  await visible(narrowPage.getByLabel("Trinken bis", { exact: true })).scrollIntoViewIfNeeded();
  await checkRules(narrowPage, `Wein-Info im Formular bei ${width} px`);
  await narrowButton("Speichern").click();
  const again = narrowButton("Ja, Bestand erhöhen");
  const saved = visible(narrowPage.getByRole("link", { name: "Bearbeiten", exact: true }));
  await again.or(saved).first().waitFor();
  if (await again.isVisible()) {
    await checkRules(narrowPage, `Duplikat-Frage bei ${width} px`);
    await answer(again);
  }
  await saved.waitFor();
  await checkRules(narrowPage, `Wein mit Foto bei ${width} px`);
  if (width === 320) await screenshot(narrowPage, "p4-16-wein-320");
  await narrowPage.goto(`${BASE}/`);
  await narrowPage.getByRole("main").getByRole("listitem").first().waitFor();
  await checkRules(narrowPage, `Keller mit Foto bei ${width} px`);
  if (width === 320) await screenshot(narrowPage, "p4-17-keller-320");
  await narrow.close();
}

// =======================================================================================
console.log("— Glas aus dem Internet nach dem Scan —");
{
  const gamaret = {
    producer: "Cave des Alpes", name: "Gamaret Réserve", vintage: 2022, country: "Schweiz", region: "Wallis", appellation: null,
    grapes: ["Gamaret"], color: "rot", sparkling: null, sweet: null, oaked: null, info: null,
  };
  const glassCard = seen(page.locator("section").filter({ has: page.getByRole("heading", { name: "Glas", exact: true }) }));
  const similar = "Nicht auf Riedels Liste. Am ähnlichsten: Syrah Alte Welt";
  setAiCalls(userId, 0);
  await ai.reset();

  await openStart();
  await takePhoto(barolo);
  await formReady();
  check("Steht der Wein auf Riedels Liste, sucht niemand im Internet", (await shows(words("Laut Riedel: passt zu Barolo"))) && (await eventually(async () => (await ai.calls("market")) === 1)) && (await ai.calls("glassWeb")) === 0);
  await cancelForm();

  await ai.mode({ answers: { scan: { wines: [gamaret] } }, delayMs: 1200 });
  await openStart();
  await takePhoto(barolo);
  check("Währenddessen: «Das Glas wird im Internet nachgeschlagen …»", (await formReady()) && (await shows(glassCard.getByText("Das Glas wird im Internet nachgeschlagen …"))) && (await button("Speichern").isEnabled()));
  await checkRules(page, "Formular sucht das Glas im Internet");
  check("Danach steht das Glas da, mit dem ähnlichsten Eintrag des Blatts", (await shows(glassCard.getByText(similar), 15)) && (await glassCard.getByText("Laut Winzer ein kräftiger, würziger Rotwein mit dunkler Frucht.").isVisible()));
  await ai.mode({ delayMs: 0 });
  check("… mit Quelle und Googles Suchvorschlägen, ohne Skripte",
    (await glassCard.getByRole("link", { name: "example.com" }).getAttribute("href")) === "https://example.com/wein" &&
      (await glassCard.locator("iframe").getAttribute("sandbox")) === "allow-popups allow-popups-to-escape-sandbox");
  const calls = (await ai.all()).filter((entry) => entry.kind === "glassWeb");
  check("Eine Suche mit Wein und Riedels ganzer Liste, ohne Speicherung und ohne Konto",
    calls.length === 1 && calls[0].store === false && /Gamaret/.test(calls[0].text) && /Syrah Alte Welt → syrah_shiraz/.test(calls[0].text) && !JSON.stringify(calls[0]).includes(EMAIL), JSON.stringify(calls).slice(0, 300));
  await checkRules(page, "Formular mit Glas aus dem Internet");
  await glassCard.scrollIntoViewIfNeeded();
  await shot("p4-18-glas-internet");

  await field("Rebsorten").fill("Merlot");
  check("Rebsorte korrigiert: Riedels Liste geht vor", (await shows(words("Laut Riedel: passt zu Merlot"))) && (await glassCard.locator("iframe").count()) === 0);
  await field("Rebsorten").fill("Gamaret");
  await shows(glassCard.getByText(similar));
  await save();
  let wine = await wineNamed("Gamaret Réserve");
  check("Gespeichert ist das Glas mit dem Eintrag, ohne den Text aus dem Internet",
    wine?.glass === "syrah_shiraz" && wine.glass_source === "ki" && wine.glass_match === "Syrah Alte Welt" && wine.glass_reason === null, JSON.stringify(wine));
  check("… ohne zweite Frage beim Speichern und ohne Regel für andere Weine",
    (await ai.calls("glass")) === 0 && !(await db.from("glass_rules").select("key")).data.some((rule) => rule.key === "gamaret"));
  await openEdit();
  await field("Notizen").fill("Probe");
  await save();
  wine = await wineNamed("Gamaret Réserve");
  check("Beim Bearbeiten bleibt das Glas, ohne neue Suche", wine.glass === "syrah_shiraz" && wine.notes === "Probe" && (await ai.calls("glassWeb")) === 1 && (await ai.calls("glass")) === 0);

  expectFailures = true;
  await ai.mode({ glassWeb: "garbage", answers: { scan: { wines: [{ ...gamaret, name: "Garanoir", grapes: ["Garanoir"] }] } } });
  await openStart();
  await takePhoto(barolo);
  await formReady();
  check("Suche ohne brauchbare Antwort: Das Formular sagt, dass beim Speichern gefragt wird", await shows(words("Nicht auf Riedels Liste. Beim Speichern sucht die App das ähnlichste Glas."), 15));
  await save();
  wine = await wineNamed("Garanoir");
  check("… und beim Speichern wählt die KI ohne Internet", wine?.glass_source === "ki" && Boolean(wine.glass_reason) && (await ai.calls("glass")) === 1, JSON.stringify(wine));
  expectFailures = false;

  // Champagner: Die KI erkennt die Farbe nicht und nennt zuerst den Rosé Champagne (Pinot-Noir-Glas).
  const champagne = { ...gamaret, producer: "Maison Probe", name: "Brut Réserve", vintage: null, country: "Frankreich", region: "Champagne", appellation: "Champagne", grapes: ["Pinot Noir", "Chardonnay"], color: "unbekannt" };
  const rose = { glass: "pinot_noir", matched_entry: "Rosé Champagne", reason: "Champagner." };
  await ai.reset();
  await ai.mode({ answers: { scan: { wines: [champagne] }, glassWeb: rose, glass: rose } });
  await openStart();
  await takePhoto(barolo);
  await formReady();
  check("Champagner: weiss und Schaumwein, auch wenn die KI die Farbe nicht erkennt", (await choice("Weiss").locator("input").isChecked()) && (await seen(page.getByLabel("Schaumwein")).isChecked()));
  check("Champagner: ein Rotweinglas der KI zählt nicht", (await shows(words("Nicht auf Riedels Liste. Beim Speichern sucht die App das ähnlichste Glas."), 15)) && (await seen(page.getByRole("heading", { name: "Glas", exact: true })).isVisible()) && (await glassCard.getByText("Chardonnay", { exact: true }).isVisible()));
  const asked = (await ai.all()).find((entry) => entry.kind === "glassWeb");
  check("… zur Wahl stehen nur Riesling und Chardonnay", /Zum Schaumwein/.test(asked.text) && !/pinot_noir|syrah_shiraz|cabernet_merlot/.test(asked.text));
  await save();
  wine = await wineNamed("Brut Réserve");
  check("… auch nicht beim Speichern: Chardonnay-Glas", wine?.glass === "chardonnay" && wine.glass_source === "standard", JSON.stringify([wine?.glass, wine?.glass_source]));

  await ai.mode({ answers: { scan: { wines: [{ ...champagne, name: "Blanc de Blancs" }] }, glassWeb: { glass: "riesling", matched_entry: "Riesling", reason: "Schlank und frisch." } } });
  await openStart();
  await takePhoto(barolo);
  await formReady();
  check("Frischer Champagner: das Riesling-Glas", await shows(glassCard.getByText("Nicht auf Riedels Liste. Am ähnlichsten: Riesling"), 15));
  await checkRules(page, "Formular mit Champagner");
  await glassCard.scrollIntoViewIfNeeded();
  await shot("p4-19-champagner");
  await cancelForm();

  const searches = await ai.calls("glassWeb");
  const anonymous = await fetch(`${BASE}/api/glass`, { method: "POST", body: JSON.stringify({ wine: gamaret, color: "rot" }) });
  check("Ohne Anmeldung keine Suche nach dem Glas", (anonymous.status !== 200 || !(anonymous.headers.get("content-type") ?? "").includes("json")) && (await ai.calls("glassWeb")) === searches, String(anonymous.status));
  await ai.reset();
}

// =======================================================================================
check("Keine unerwarteten Fehler im Browser", unexpected.length === 0, unexpected.slice(0, 4).join(" | "));

// Im Server-Log stehen die Störungen, die dieser Lauf selbst ausgelöst hat – und sonst nichts.
if (process.env.SERVER_LOG) {
  const expected = /KI-Aufruf abgelehnt|Antwort der KI|KI nicht erreichbar|Foto nicht abrufbar|Foto nicht lesbar/;
  const complaints = serverComplaints(readFileSync(process.env.SERVER_LOG, "utf8")).filter((line) => !expected.test(line));
  check("Server-Log: nur die Störungen, die dieser Lauf ausgelöst hat", complaints.length === 0, complaints.slice(0, 3).join(" | "));
} else {
  console.log("  (Server-Log nicht geprüft – SERVER_LOG ist nicht gesetzt)");
}

await wipe(db);
setAiCalls(userId, 0);
await ai.reset();
await browser.close();
summary();
