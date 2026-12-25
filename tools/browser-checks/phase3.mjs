// Phase 3 im Handy-Browser: Ein Wein lässt sich komplett verwalten – erfassen (mit
// Entwurf), finden, entnehmen, «Rückgängig», verschieben, bearbeiten, Glas von Hand,
// löschen. Dazu, was passiert, wenn das zweite Gerät dazwischenkommt oder das Netz fehlt.
//
// Arbeitet im eigenen Konto ablauf@example.com (änderbar mit FLOW_EMAIL) und leert es zu
// Beginn. Aufruf und Voraussetzungen: siehe README.md in diesem Ordner.
import { account, wipe } from "../local-supabase/local.mjs";
import {
  openScan,
  BASE,
  PASSWORD,
  SHOTS,
  answer,
  byHand,
  check,
  checkRules,
  checkServerLog,
  launchBrowser,
  login,
  phone,
  screenshot,
  sleep,
  summary,
  tapNow,
} from "./lib.mjs";

const EMAIL = process.env.FLOW_EMAIL ?? "ablauf@example.com";
const DRAFT_KEY = "maurice-wein-depot:entwurf:wein-neu";

// Das «andere Gerät»: derselbe Zugang wie die App, direkt an der Datenbank.
const { client: db, place } = await account(EMAIL, PASSWORD);
await wipe(db);

const browser = await launchBrowser();
const context = await browser.newContext(phone(360));
const page = await context.newPage();
page.setDefaultTimeout(10_000);
const shot = (name) => screenshot(page, name);

// Unerwartete Fehler sammeln. Ohne Netz scheitern Aufrufe erwartet; Seiten zu gelöschten
// Weinen dürfen 404 melden.
const unexpected = [];
let expectMissing = false;
page.on("pageerror", (error) => unexpected.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error" && !/Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(message.text())) {
    unexpected.push(message.text());
  }
});
page.on("response", (response) => {
  if (response.status() >= 400 && !(expectMissing && response.status() === 404)) {
    unexpected.push(`${response.status()} ${new URL(response.url()).pathname}`);
  }
});

// Den ersten Aufruf zum Speichern mitschneiden: Er wird am Ende ohne Login wiederholt.
let saveCall = null;
page.on("request", (request) => {
  const headers = request.headers();
  if (
    !saveCall &&
    request.method() === "POST" &&
    headers["next-action"] &&
    new URL(request.url()).pathname === "/wein/neu"
  ) {
    saveCall = { url: request.url(), action: headers["next-action"], type: headers["content-type"], body: request.postData() };
  }
});

// --- Helfer ---------------------------------------------------------------------------
// Next behält verlassene Seiten unsichtbar im Dokument. Gesucht wird darum nur, was zu sehen ist.
const seen = (locator) => locator.filter({ visible: true });
const field = (label) => seen(page.getByLabel(label, { exact: true }));
const button = (name) => page.getByRole("button", { name, exact: true });
const link = (name) => page.getByRole("link", { name, exact: true });
const words = (content) => seen(page.getByText(content, { exact: true })).first();
const choice = (label) => seen(page.locator("label").filter({ hasText: new RegExp(`^${label}$`) }));
const radio = (name) => page.getByRole("radio", { name, exact: true });
const alertWith = (content) => page.getByRole("alert").filter({ hasText: content });
const heading = () => page.getByRole("heading", { level: 1 });
const headline = () => page.getByRole("status").filter({ hasText: /Flaschen?( in \S+)? · \d+ Weine?/ });
// Ohne «Jetzt trinkreif»: Dort stehen Weine, die weiter unten nochmals kommen.
const cards = () => page.locator("main section:not([data-ready]) li").getByRole("link");
const cardTitles = async () => (await cards().getByRole("heading").allTextContents()).map((title) => title.trim());
const count = (bottles, where) => seen(page.getByLabel(`${bottles} in ${where}`, { exact: true }));
const detail = (label) =>
  seen(page.locator("dl > div").filter({ has: page.locator("dt", { hasText: new RegExp(`^${label}$`) }) })).locator("dd");
const undoBar = () => page.getByRole("status").filter({ hasText: "entnommen" });
const draft = () => page.evaluate((key) => window.localStorage.getItem(key), DRAFT_KEY);

/** Wartet, bis die Bedingung stimmt (höchstens einige Sekunden). */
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
const hasText = (locator, expected) =>
  eventually(async () => (await locator.first().textContent()).replace(/\s+/g, " ").trim() === expected);

async function allWines() {
  const { data, error } = await db
    .from("wines")
    .select("*, stock(location_id, bottle_count, location_detail)")
    .order("created_at");
  if (error) throw new Error(`Weine nicht lesbar: ${error.message}`);
  return data;
}
const wineNamed = async (name) => (await allWines()).find((wine) => wine.name === name) ?? null;
const bottles = (wine, where) => wine?.stock.find((row) => row.location_id === place[where])?.bottle_count ?? null;
const inDatabase = (name, where, expected) =>
  eventually(async () => bottles(await wineNamed(name), where) === expected);

async function setStock(wineId, where, bottleCount) {
  const { error } = await db
    .from("stock")
    .update({ bottle_count: bottleCount })
    .eq("wine_id", wineId)
    .eq("location_id", place[where]);
  if (error) throw new Error(`Bestand nicht gesetzt: ${error.message}`);
}

async function createWine(wine, stock) {
  const { data, error } = await db.rpc("create_wine", {
    p_wine: wine,
    p_stock: Object.entries(stock).map(([where, bottle_count]) => ({ location_id: place[where], bottle_count })),
  });
  if (error) throw new Error(`«${wine.name}» nicht angelegt: ${error.message}`);
  return data;
}

async function openKeller() {
  await page.goto(`${BASE}/`);
  await page.getByRole("heading", { level: 1, name: "Keller" }).waitFor();
}

async function openWine(title) {
  await cards().filter({ hasText: title }).click();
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

// =======================================================================================
console.log("— Ohne Login —");
{
  const stranger = await browser.newContext(phone(360));
  const strangerPage = await stranger.newPage();
  await strangerPage.goto(`${BASE}/wein/neu`);
  check("«Wein erfassen» leitet ohne Login auf /login um", strangerPage.url() === `${BASE}/login`, strangerPage.url());
  await strangerPage.goto(`${BASE}/wein/00000000-0000-4000-8000-000000000000`);
  check("Die Seite eines Weins leitet ohne Login auf /login um", strangerPage.url() === `${BASE}/login`, strangerPage.url());
  await stranger.close();
}

console.log("— Leerer Keller —");
await login(page, EMAIL, PASSWORD);
check("Leerer Keller sagt, was fehlt", await shows(page.getByRole("heading", { name: "Noch keine Flasche im Keller" })));
check("Knopf «Wein erfassen» ist da", await link("Scan").isVisible());
await checkRules(page, "Leerer Keller");
await shot("p3-01-keller-leer");

console.log("— Wein erfassen: Prüfung der Eingaben —");
await openScan(page, "In den Keller");
await page.waitForURL(`${BASE}/wein/neu`);
await byHand(page);
check("Seite «Wein erfassen» öffnet sich", (await heading().textContent()).trim() === "Wein erfassen");
check("Tab «Keller» bleibt aktiv", (await page.locator('nav a[aria-current="page"]').textContent()).trim() === "Keller");
check("Vor der Farbe steht noch kein Glas da", await words("Sobald die Farbe gewählt ist, steht hier das passende Glas").isVisible());
await checkRules(page, "Wein erfassen, leer");

await button("Speichern").click();
check("Leer speichern: Name fehlt", await shows(words("Bitte gib den Namen des Weins ein.")));
check("Leer speichern: Farbe fehlt", await words("Bitte wähle die Farbe des Weins.").isVisible());
check("Hinweis über dem Knopf", await alertWith("Bitte prüfe die markierten Angaben.").isVisible());
check(
  "Das erste Feld mit Fehler ist angewählt",
  await eventually(() => field("Name des Weins").evaluate((element) => element === document.activeElement)),
);
check("Nichts gespeichert", (await allWines()).length === 0);
await checkRules(page, "Wein erfassen mit Fehlern");
await shot("p3-02-erfassen-fehler");

await field("Produzent").fill("Prüfgut");
await field("Name des Weins").fill("Riserva Prüfstein");
check("Fehler am Namen verschwindet beim Tippen", await gone(words("Bitte gib den Namen des Weins ein.")));
await field("Jahrgang").fill("18");
await choice("Rot").click();
check("Farbe ist gewählt", await radio("Rot").isChecked());
check(
  "Glas erscheint sofort: Standard für Rotwein, mit dem Hinweis, dass beim Speichern genauer gesucht wird",
  (await shows(words("RIEDEL Performance Cabernet / Merlot"))) &&
    (await words("Nicht auf Riedels Liste. Beim Speichern sucht die App das ähnlichste Glas.").isVisible()),
);
await field("Anzahl Flaschen").fill("0");
await field("Preis pro Flasche in CHF").fill("abc");
await button("Speichern").click();
check(
  "Jahrgang «18» wird erklärt",
  await shows(words("Bitte gib den Jahrgang als Jahreszahl mit vier Ziffern ein, zum Beispiel 2019.")),
);
check("Null Flaschen werden erklärt", await words("Bitte gib an, wie viele Flaschen es sind. Mindestens eine.").isVisible());
check("Preis «abc» wird erklärt", await words("Bitte gib den Preis als Zahl ein, zum Beispiel 24.50.").isVisible());
check("Eingaben bleiben stehen", (await field("Name des Weins").inputValue()) === "Riserva Prüfstein");
check("Weiterhin nichts gespeichert", (await allWines()).length === 0);

console.log("— Wein erfassen: ausfüllen —");
await field("Jahrgang").fill("2019");
await field("Land").fill("Italien");
await field("Region").fill("Piemont");
await field("Appellation").fill("Barolo");
await field("Rebsorten").fill("Nebbiolo");
check(
  "Glas folgt der Appellation: Pinot Noir, laut Riedel",
  (await shows(words("RIEDEL Performance Pinot Noir"))) && (await words("Laut Riedel: passt zu Barolo").isVisible()),
);
await field("Im Eichenfass ausgebaut").check();

await field("Anzahl Flaschen").fill("1");
await button("Anzahl Flaschen: eine mehr").click();
await button("Anzahl Flaschen: eine mehr").click();
check("«+» zählt hoch", (await field("Anzahl Flaschen").inputValue()) === "3");
await field("Wo genau").fill("Regal 1");
await button("Weiteren Ort hinzufügen").click();
check("Zweite Zeile nimmt den freien Ort", (await field("Lagerort").nth(1).inputValue()) === place.Bern);
check(
  "Derselbe Ort lässt sich nicht zweimal wählen",
  await field("Lagerort").nth(0).locator("option", { hasText: "Bern" }).isDisabled(),
);
check("Mehr Orte gibt es nicht: Knopf ist weg", (await button("Weiteren Ort hinzufügen").count()) === 0);
await field("Anzahl Flaschen").nth(1).fill("2");

await field("Gekauft bei").fill("Prüfhandlung");
await field("Preis pro Flasche in CHF").fill("24.5");
await choice("Geschenkt").click();
check(
  "«Geschenkt» blendet die passenden Felder ein",
  (await shows(field("Geschenkt von"))) && (await field("Gekauft bei").count()) === 0,
);
await field("Geschenkt von").fill("Tante Probe");
await choice("Gekauft").click();
check("Zurück auf «Gekauft»: Angaben sind noch da", (await field("Gekauft bei").inputValue()) === "Prüfhandlung");

await seen(page.locator("label").filter({ has: radio("4 von 5 Sternen") })).click();
check("Bewertung steht in Worten da", await shows(words("4 von 5 Sternen")));
await field("Notizen").fill("Erste Zeile\nZweite Zeile");
await checkRules(page, "Wein erfassen, ausgefüllt");
await shot("p3-03-erfassen-ausgefuellt");

console.log("— Entwurf —");
check("Entwurf liegt im Speicher des Handys", ((await draft()) ?? "").includes("Riserva Prüfstein"));
await page.reload();
await button("Speichern").waitFor();
check(
  "Nach dem Neuladen: Hinweis auf den Entwurf",
  await shows(page.getByText(/Dein Entwurf von heute um \d{1,2}:\d{2} Uhr ist wieder da\./)),
);
check(
  "Entwurf ist vollständig zurück",
  (await field("Name des Weins").inputValue()) === "Riserva Prüfstein" &&
    (await field("Jahrgang").inputValue()) === "2019" &&
    (await radio("Rot").isChecked()) &&
    (await field("Appellation").inputValue()) === "Barolo" &&
    (await field("Im Eichenfass ausgebaut").isChecked()) &&
    (await field("Anzahl Flaschen").nth(0).inputValue()) === "3" &&
    (await field("Anzahl Flaschen").nth(1).inputValue()) === "2" &&
    (await field("Wo genau").nth(0).inputValue()) === "Regal 1" &&
    (await field("Preis pro Flasche in CHF").inputValue()) === "24.5" &&
    (await radio("4 von 5 Sternen").isChecked()) &&
    (await field("Notizen").inputValue()) === "Erste Zeile\nZweite Zeile",
);
await checkRules(page, "Wein erfassen mit Entwurf");
await shot("p3-04-entwurf");

await page.locator("nav").getByRole("link", { name: "Merkliste" }).click();
await page.waitForURL(`${BASE}/merkliste`);
await page.locator("nav").getByRole("link", { name: "Keller" }).click();
await page.waitForURL(`${BASE}/`);
await openScan(page, "In den Keller");
await page.waitForURL(`${BASE}/wein/neu`);
await byHand(page);
check(
  "Nach einem Abstecher in die Merkliste ist der Entwurf noch da",
  (await field("Name des Weins").inputValue()) === "Riserva Prüfstein" && (await radio("Rot").isChecked()),
);

console.log("— Speichern —");
await save();
const firstUrl = page.url();
check("Nach dem Speichern steht die Seite des Weins da", (await heading().textContent()).trim() === "Riserva Prüfstein 2019");
check("Produzent und Herkunft", (await words("Prüfgut").isVisible()) && (await words("Rotwein · Barolo, Piemont, Italien").isVisible()));
check(
  "Glas mit Herkunft der Empfehlung",
  (await words("RIEDEL Performance Pinot Noir").isVisible()) && (await words("Laut Riedel: passt zu Barolo").isVisible()),
);
check(
  "Bestand pro Ort und gesamt",
  (await count("3 Flaschen", "Uetikon").isVisible()) &&
    (await count("2 Flaschen", "Bern").isVisible()) &&
    (await words("5 Flaschen").isVisible()) &&
    (await words("Regal 1").isVisible()),
);
check(
  "Alle Angaben",
  (await hasText(detail("Rebsorte"), "Nebbiolo")) &&
    (await hasText(detail("Ausbau"), "Im Eichenfass")) &&
    (await hasText(detail("Gekauft bei"), "Prüfhandlung")) &&
    (await hasText(detail("Preis pro Flasche"), "CHF 24.50")) &&
    (await hasText(detail("Bewertung"), "4 von 5 Sternen")) &&
    (await detail("Notizen").innerText()) === "Erste Zeile\nZweite Zeile",
);
check("Der Entwurf ist weg", (await draft()) === null);
{
  const wine = await wineNamed("Riserva Prüfstein");
  check(
    "In der Datenbank steht, was eingegeben wurde",
    wine?.producer === "Prüfgut" &&
      wine.vintage === 2019 &&
      wine.color === "rot" &&
      wine.oaked === true &&
      wine.grapes.join() === "Nebbiolo" &&
      Number(wine.purchase_price) === 24.5 &&
      wine.rating === 4 &&
      bottles(wine, "Uetikon") === 3 &&
      bottles(wine, "Bern") === 2,
    JSON.stringify(wine),
  );
  check(
    "Glas und Herkunft sind gespeichert",
    wine?.glass === "pinot_noir" && wine.glass_source === "riedel_liste" && wine.glass_match === "Barolo",
  );
  check("«Geschenkt von» wird bei einem gekauften Wein nicht gespeichert", wine?.gift_from === null);
}
await checkRules(page, "Wein-Detail");
await shot("p3-05-detail");

await page.goBack();
await page.waitForURL(`${BASE}/`);
check("«Zurück» führt in den Keller, nicht ins Formular", await shows(cards().filter({ hasText: "Riserva Prüfstein 2019" })));
check("Karte zeigt den Bestand je Ort", await cards().first().getByText("Uetikon 3 · Bern 2", { exact: true }).isVisible());
check("Karte zeigt die Zahl der Flaschen", await cards().first().getByText("5 Fl.", { exact: true }).isVisible());
check("Oben steht die Gesamtzahl", await hasText(headline(), "5 Flaschen · 1 Wein"));
await checkRules(page, "Keller mit einem Wein");

console.log("— Entnehmen und «Rückgängig» —");
await openWine("Riserva Prüfstein 2019");
const minusUetikon = button("Eine Flasche in Uetikon entnehmen");
const plusUetikon = button("Eine Flasche in Uetikon dazulegen");
await minusUetikon.click();
check("«−» zählt sofort herunter", await shows(count("2 Flaschen", "Uetikon"), 1));
check("Hinweis «Rückgängig» erscheint", await shows(undoBar().getByText("1 Flasche in Uetikon entnommen")));
check("Gesamtzahl stimmt", await words("4 Flaschen").isVisible());
{
  const bar = await undoBar().boundingBox();
  const tabs = await page.locator("nav").boundingBox();
  const row = await minusUetikon.boundingBox();
  check(
    "Der Hinweis steht über der Tab-Leiste, ganz im Bild und nicht auf der bedienten Zeile",
    Boolean(bar && tabs && row) &&
      bar.y + bar.height <= tabs.y &&
      bar.x >= 0 &&
      bar.x + bar.width <= 360 &&
      (bar.y >= row.y + row.height || bar.y + bar.height <= row.y),
    JSON.stringify({ bar, tabs, row }),
  );
}
await checkRules(page, "Wein-Detail mit «Rückgängig»");
await shot("p3-06-rueckgaengig");
await minusUetikon.click();
check("Zweimal «−» am selben Ort zählt zusammen", await shows(undoBar().getByText("2 Flaschen in Uetikon entnommen")));
check("In der Datenbank gebucht", await inDatabase("Riserva Prüfstein", "Uetikon", 1));
await button("Rückgängig").click();
check("«Rückgängig» legt beide zurück", (await shows(count("3 Flaschen", "Uetikon"))) && (await gone(undoBar())));
check("Auch in der Datenbank", await inDatabase("Riserva Prüfstein", "Uetikon", 3));

await minusUetikon.click();
await sleep(6);
check("Der Hinweis bleibt einige Sekunden stehen", await undoBar().isVisible());
check("… und verschwindet dann von selbst", await gone(undoBar(), 7));
check("Die Entnahme bleibt gebucht", await inDatabase("Riserva Prüfstein", "Uetikon", 2));

await button("Eine Flasche in Bern dazulegen").click();
check("«+» legt dazu", (await shows(count("3 Flaschen", "Bern"))) && (await inDatabase("Riserva Prüfstein", "Bern", 3)));
check("Nach «+» gibt es nichts rückgängig zu machen", (await undoBar().count()) === 0);
await minusUetikon.click();
await minusUetikon.click();
check("Bei 0 lässt sich nichts mehr entnehmen", (await shows(count("0 Flaschen", "Uetikon"))) && (await minusUetikon.isDisabled()));
check("Datenbank: Uetikon 0", await inDatabase("Riserva Prüfstein", "Uetikon", 0));

await page.goBack();
await page.waitForURL(`${BASE}/`);
check("«Zurück» in den Keller zeigt den neuen Bestand", await shows(cards().first().getByText("3 Fl.", { exact: true })));
check("… und die neue Gesamtzahl", await hasText(headline(), "3 Flaschen · 1 Wein"));
await page.goForward();
await page.waitForURL(firstUrl);
check("«Vorwärts» zum Wein zeigt den aktuellen Bestand", (await shows(count("0 Flaschen", "Uetikon"))) && (await count("3 Flaschen", "Bern").isVisible()));
check("Der Hinweis «Rückgängig» ist nach dem Verlassen weg", (await undoBar().count()) === 0);

console.log("— Flaschen verschieben —");
await button("Flaschen verschieben").click();
await button("Verschieben").waitFor();
check(
  "«Von» bietet nur Orte mit Flaschen an",
  (await field("Von").locator("option").allTextContents()).join("|") === "Bern (3 Flaschen)",
  (await field("Von").locator("option").allTextContents()).join("|"),
);
check("«Nach» ist der andere Ort", (await field("Nach").inputValue()) === place.Uetikon);
await checkRules(page, "Flaschen verschieben");
await shot("p3-07-verschieben");
await button("Anzahl Flaschen: eine mehr").click();
await button("Verschieben").click();
check("Bestätigung in einem Satz", await shows(words("2 Flaschen von Bern nach Uetikon verschoben.")));
check("Beide Orte stimmen", (await shows(count("2 Flaschen", "Uetikon"))) && (await count("1 Flasche", "Bern").isVisible()));
check(
  "In der Datenbank verschoben",
  (await inDatabase("Riserva Prüfstein", "Uetikon", 2)) && (await inDatabase("Riserva Prüfstein", "Bern", 1)),
);
await button("Flaschen verschieben").click();
await field("Anzahl Flaschen").fill("5");
await button("Verschieben").click();
check("Mehr als vorhanden: verständliche Meldung", await shows(alertWith("In Uetikon liegen nur 2 Flaschen.")));
await button("Abbrechen").click();
check("«Abbrechen» schliesst das Verschieben", (await gone(button("Verschieben"))) && (await count("2 Flaschen", "Uetikon").isVisible()));

console.log("— Zweites Gerät: Bestand inzwischen geändert —");
const first = await wineNamed("Riserva Prüfstein");
await setStock(first.id, "Uetikon", 0);
await minusUetikon.click();
check(
  "«−», obwohl dort nichts mehr liegt: Meldung statt falscher Zahl",
  await shows(alertWith("Dort liegt keine Flasche mehr. Der Bestand ist jetzt wieder aktuell.")),
);
check("Die Seite zeigt den wirklichen Bestand", await shows(count("0 Flaschen", "Uetikon")));
check("Kein «Rückgängig» für eine Entnahme, die es nicht gab", (await undoBar().count()) === 0);
check("Datenbank unverändert", bottles(await wineNamed("Riserva Prüfstein"), "Uetikon") === 0);
await checkRules(page, "Wein-Detail mit Meldung");

await setStock(first.id, "Uetikon", 2);
await setStock(first.id, "Bern", 0);
await plusUetikon.click();
check("«+» bringt nebenbei den aktuellen Stand", (await shows(count("3 Flaschen", "Uetikon"))) && (await shows(count("0 Flaschen", "Bern"))));
await setStock(first.id, "Uetikon", 1);
await button("Flaschen verschieben").click();
await field("Anzahl Flaschen").fill("3");
await button("Verschieben").click();
check(
  "Verschieben, obwohl inzwischen weniger da ist: Meldung, nichts verschoben",
  (await shows(alertWith("So viele Flaschen liegen dort nicht mehr. Der Bestand ist jetzt wieder aktuell."))) &&
    (await shows(count("1 Flasche", "Uetikon"))) &&
    bottles(await wineNamed("Riserva Prüfstein"), "Bern") === 0,
);
check("Das Verschieben ist wieder zu", (await button("Verschieben").count()) === 0);

console.log("— Ausgetrunken —");
await minusUetikon.click();
check(
  "Ohne Flaschen: Hinweis, dass der Wein gespeichert bleibt",
  await shows(page.getByText(/^Ausgetrunken\. Der Wein bleibt gespeichert/)),
);
check("Ohne Flaschen gibt es nichts zu verschieben", (await button("Flaschen verschieben").count()) === 0);
await link("Zum Keller").click();
await page.waitForURL(`${BASE}/`);
check("Der Keller zeigt ausgetrunkene Weine zunächst nicht", await shows(page.getByRole("heading", { name: "Alle Flaschen sind ausgetrunken" })));
check("Gesamtzahl 0", await hasText(headline(), "0 Flaschen · 0 Weine"));
await checkRules(page, "Keller, alles ausgetrunken");
await button("Filter").click();
await field("Ausgetrunkene anzeigen").check();
check("«Ausgetrunkene anzeigen» bringt ihn zurück", await shows(cards().first().getByText("Ausgetrunken", { exact: true })));
check("Der Filter-Knopf sagt, was gesetzt ist", await button("Filter: mit Ausgetrunkenen").isVisible());
await openWine("Riserva Prüfstein 2019");
await plusUetikon.click();
await plusUetikon.click();
check("Wieder aufgefüllt", (await shows(count("2 Flaschen", "Uetikon"))) && (await inDatabase("Riserva Prüfstein", "Uetikon", 2)));

console.log("— Suche und Filter —");
await createWine(
  { producer: "Domaine Prüfberg", name: "Chablis", vintage: 2022, country: "Frankreich", region: "Burgund", appellation: "Chablis", grapes: ["Chardonnay"], color: "weiss", glass: "chardonnay", glass_source: "riedel_liste", glass_match: "Chablis" },
  { Bern: 4 },
);
const langheId = await createWine(
  { producer: "Azienda Prova", name: "Langhe Nebbiolo", vintage: 2021, country: "Italien", region: "Piemont", grapes: ["Nebbiolo"], color: "rot", glass: "pinot_noir", glass_source: "riedel_liste", glass_match: "Nebbiolo" },
  { Uetikon: 1, Bern: 1 },
);
const perdrixId = await createWine(
  { name: "Oeil de Perdrix", country: "Schweiz", region: "Neuenburg", grapes: ["Pinot Noir"], color: "rose", glass: "riesling", glass_source: "riedel_liste", glass_match: "Rosé" },
  { Uetikon: 6 },
);
await openKeller();
await shows(cards().nth(3));
check(
  "Liste nach Art, darin nach Produzent bzw. Name geordnet",
  (await cardTitles()).join("|") === "Langhe Nebbiolo 2021|Riserva Prüfstein 2019|Chablis 2022|Oeil de Perdrix",
  (await cardTitles()).join("|"),
);
check("Suche und Filter beginnen leer", (await field("Suche").inputValue()) === "" && (await button("Filter").isVisible()));
check("Gesamtzahl über alle Weine", await hasText(headline(), "14 Flaschen · 4 Weine"));
await checkRules(page, "Keller mit vier Weinen");
await shot("p3-08-keller");

const search = async (text) => field("Suche").fill(text);
await search("chab");
check("Suche nach dem Namen", (await hasText(headline(), "4 Flaschen · 1 Wein")) && (await cardTitles()).join() === "Chablis 2022");
await search("NEBBIOLO");
check("Suche nach der Rebsorte, gross oder klein", (await hasText(headline(), "4 Flaschen · 2 Weine")) && (await cardTitles()).length === 2);
await search("prufberg");
check("Suche nach dem Produzenten, auch ohne Umlaut", (await eventually(async () => (await cardTitles()).join() === "Chablis 2022")));
await search("piemont 2021");
check("Mehrere Wörter müssen alle passen (Region und Jahrgang)", await eventually(async () => (await cardTitles()).join() === "Langhe Nebbiolo 2021"));
await search("gibtsnicht");
check("Kein Treffer: klare Auskunft", (await shows(page.getByRole("heading", { name: "Kein Wein passt dazu" }))) && (await hasText(headline(), "0 Flaschen · 0 Weine")));
await checkRules(page, "Keller ohne Treffer");
await button("Suche und Filter zurücksetzen").click();
check("«Zurücksetzen» zeigt wieder alles", (await hasText(headline(), "14 Flaschen · 4 Weine")) && (await field("Suche").inputValue()) === "");

await button("Filter").click();
await field("Lagerort").selectOption({ label: "Bern" });
check("Filter Lagerort: Zahl an diesem Ort", await hasText(headline(), "5 Flaschen in Bern · 2 Weine"));
check("Knopf nennt den Filter", await button("Filter: Bern").isVisible());
await field("Art").selectOption({ label: "Rot" });
check(
  "Dazu Filter Art",
  (await hasText(headline(), "1 Flasche in Bern · 1 Wein")) && (await button("Filter: Bern, Rot").isVisible()) && (await cardTitles()).join() === "Langhe Nebbiolo 2021",
);
await checkRules(page, "Keller mit offenen Filtern");
await shot("p3-09-keller-filter");
await button("Suche und Filter zurücksetzen").click();
await field("Glas").selectOption({ label: "Riesling" });
check(
  "Filter Glas",
  (await hasText(headline(), "6 Flaschen · 1 Wein")) && (await button("Filter: Glas Riesling").isVisible()) && (await cardTitles()).join() === "Oeil de Perdrix",
);
await openWine("Oeil de Perdrix");
check("Wein ohne Produzent und Jahrgang", (await words("Rosé · Neuenburg, Schweiz").isVisible()) && (await words("Laut Riedel: passt zu Rosé").isVisible()));
await page.goBack();
await page.waitForURL(`${BASE}/`);
check(
  "Nach «Zurück» steht der Filter noch",
  (await shows(button("Filter: Glas Riesling"))) && (await cardTitles()).join() === "Oeil de Perdrix",
);
await button("Suche und Filter zurücksetzen").click();
await button("Filter").click();
check("Filter lässt sich wieder schliessen", await gone(field("Lagerort")));

console.log("— Bearbeiten —");
await openWine("Riserva Prüfstein 2019");
await openEdit();
check("Seite «Wein bearbeiten»", (await heading().textContent()).trim() === "Wein bearbeiten");
check(
  "Formular zeigt den gespeicherten Wein",
  (await field("Name des Weins").inputValue()) === "Riserva Prüfstein" &&
    (await field("Jahrgang").inputValue()) === "2019" &&
    (await radio("Rot").isChecked()) &&
    (await field("Rebsorten").inputValue()) === "Nebbiolo" &&
    (await field("Preis pro Flasche in CHF").inputValue()) === "24.50" &&
    (await radio("4 von 5 Sternen").isChecked()),
);
check(
  "Bestand: nur Orte mit Flaschen oder Vermerk",
  (await field("Lagerort").count()) === 1 && (await field("Anzahl Flaschen").inputValue()) === "2" && (await field("Wo genau").inputValue()) === "Regal 1",
);
check("Kein Hinweis auf einen Entwurf", (await page.getByText(/Dein Entwurf/).count()) === 0);
await checkRules(page, "Wein bearbeiten");
await shot("p3-10-bearbeiten");
await button("Abbrechen").click();
await page.waitForURL(firstUrl);
check("«Abbrechen» ohne Änderung fragt nicht nach", (await heading().textContent()).trim() === "Riserva Prüfstein 2019");

await openEdit();
await field("Name des Weins").fill("Ganz anderer Name");
await button("Abbrechen").click();
check("«Abbrechen» mit Änderung fragt nach", await shows(words("Änderungen verwerfen? Der Wein bleibt, wie er gespeichert ist.")));
await checkRules(page, "Rückfrage beim Abbrechen");
await answer(button("Weiter bearbeiten"));
check("«Weiter bearbeiten» lässt alles stehen", (await field("Name des Weins").inputValue()) === "Ganz anderer Name");
// Ein zweiter Tipp gleich nach dem ersten (Doppeltipp) zählt nicht.
await button("Abbrechen").click();
await sleep(0.4);
await tapNow(page, button("Ja, verwerfen"));
await sleep(1.2);
check(
  "Ein sofortiger Tipp auf «Ja, verwerfen» verwirft nichts: Die Rückfrage bleibt offen",
  page.url().endsWith("/bearbeiten") &&
    (await button("Ja, verwerfen").isVisible()) &&
    (await field("Name des Weins").inputValue()) === "Ganz anderer Name",
);
await button("Ja, verwerfen").click();
await page.waitForURL(firstUrl);
check("«Ja, verwerfen» lässt den Wein unverändert", (await heading().textContent()).trim() === "Riserva Prüfstein 2019" && (await wineNamed("Ganz anderer Name")) === null);

await openEdit();
check("Neu geöffnet beginnt das Formular frisch", (await field("Name des Weins").inputValue()) === "Riserva Prüfstein");
await field("Jahrgang").fill("2020");
await field("Appellation").fill("");
check("Glas rechnet beim Bearbeiten neu", await shows(words("Laut Riedel: passt zu Nebbiolo")));
await button("Anzahl Flaschen: eine mehr").click();
await button("Weiteren Ort hinzufügen").click();
await field("Wo genau").nth(1).fill("Kiste");
await choice("Geschenkt").click();
await field("Geschenkt von").fill("Onkel Probe");
await button("Bewertung entfernen").click();
await save();
check("Nach dem Speichern zurück beim Wein", page.url() === firstUrl && (await heading().textContent()).trim() === "Riserva Prüfstein 2020");
check(
  "Die Seite zeigt die geänderten Angaben",
  (await words("Rotwein · Piemont, Italien").isVisible()) &&
    (await words("Laut Riedel: passt zu Nebbiolo").isVisible()) &&
    (await count("3 Flaschen", "Uetikon").isVisible()) &&
    (await count("1 Flasche", "Bern").isVisible()) &&
    (await words("Kiste").isVisible()) &&
    (await hasText(detail("Erhalten als"), "Geschenk von Onkel Probe")) &&
    (await detail("Gekauft bei").count()) === 0 &&
    (await detail("Bewertung").count()) === 0,
);
{
  const wine = await wineNamed("Riserva Prüfstein");
  check(
    "Datenbank: geändert, und die Kauf-Angaben sind bei einem Geschenk leer",
    wine.vintage === 2020 &&
      wine.appellation === null &&
      wine.source_type === "geschenkt" &&
      wine.gift_from === "Onkel Probe" &&
      wine.purchased_at === null &&
      wine.purchase_price === null &&
      wine.rating === null &&
      wine.glass_match === "Nebbiolo" &&
      bottles(wine, "Uetikon") === 3 &&
      bottles(wine, "Bern") === 1,
    JSON.stringify(wine),
  );
}
await page.goBack();
await page.waitForURL(`${BASE}/`);
check("«Zurück» führt in den Keller, nicht nochmals ins Formular", await shows(cards().filter({ hasText: "Riserva Prüfstein 2020" })));

console.log("— Zweites Gerät während des Bearbeitens —");
await openWine("Riserva Prüfstein 2020");
await openEdit();
await setStock(first.id, "Uetikon", 1);
await field("Produzent").fill("Prüfgut Neu");
await save();
check(
  "Wer die Anzahl nicht anfasst, überschreibt keine Entnahme des anderen Geräts",
  bottles(await wineNamed("Riserva Prüfstein"), "Uetikon") === 1 && (await shows(count("1 Flasche", "Uetikon"))) && (await words("Prüfgut Neu").isVisible()),
);

console.log("— Glas von Hand und «merken» —");
await openEdit();
await button("Anderes Glas wählen").click();
await choice("Syrah / Shiraz").click();
check(
  "Wein auf Riedels Liste: Die eigene Wahl gilt nur für ihn, «merken» gibt es nicht",
  (await shows(words("Gilt nur für diesen Wein. Für andere zählt Riedels Liste."))) &&
    (await words("Deine Wahl, empfohlen wäre Pinot Noir").isVisible()) &&
    (await page.getByText(/^Für alle .* merken$/).count()) === 0,
);
await shot("p3-10-glas-nur-dieser-wein");
await button("Abbrechen").click();
await answer(button("Ja, verwerfen"));
await heading().waitFor();
// Ab hier mit einer Sorte, die nicht auf der Liste steht: Nur dafür gibt es Regeln.
await db
  .from("wines")
  .update({ grapes: ["Cornalin"], appellation: null, glass: "cabernet_merlot", glass_source: "standard", glass_match: null })
  .in("name", ["Riserva Prüfstein", "Langhe Nebbiolo"]);
// Auch der Name zählt: «Langhe Nebbiolo» stünde weiterhin auf der Liste.
await db.from("wines").update({ name: "Langhe Rosso" }).eq("name", "Langhe Nebbiolo");
await page.reload();
await openEdit();
await button("Anderes Glas wählen").click();
check(
  "Auswahl aus den sechs Gläsern",
  (await seen(page.locator("fieldset fieldset").filter({ hasText: "Welches Glas soll es sein?" })).getByRole("radio").count()) === 6,
);
check("Die Empfehlung ist markiert", await radio("Cabernet / Merlot Empfehlung").isVisible());
await choice("Syrah / Shiraz").click();
check(
  "Eigene Wahl steht da, mit der Empfehlung zum Vergleich",
  (await shows(words("RIEDEL Performance Syrah / Shiraz"))) && (await words("Deine Wahl, empfohlen wäre Cabernet / Merlot").isVisible()),
);
check(
  "Frage «Für alle … merken?» mit Erklärung",
  (await field("Für alle Cornalin merken").isVisible()) && (await words("Gilt für jeden Rotwein mit der Hauptsorte Cornalin").isVisible()),
);
await checkRules(page, "Glas von Hand wählen");
await shot("p3-11-glas-von-hand");
await field("Für alle Cornalin merken").check();
await save();
check("Wein zeigt die eigene Wahl", (await words("RIEDEL Performance Syrah / Shiraz").isVisible()) && (await words("Deine Wahl").isVisible()));
{
  const { data: rules } = await db.from("glass_rules").select("*");
  const rule = rules?.[0];
  check(
    "Die Regel ist gespeichert",
    rules?.length === 1 && rule.key_type === "grape" && rule.key === "cornalin" && rule.glass === "syrah_shiraz" && rule.color === "rot" && rule.source === "manuell",
    JSON.stringify(rules),
  );
  const wine = await wineNamed("Riserva Prüfstein");
  check("Beim Wein steht die eigene Regel als Herkunft", wine.glass === "syrah_shiraz" && wine.glass_source === "eigene_regel");
  const other = await wineNamed("Langhe Rosso");
  check("Der andere Cornalin wurde nachgeführt", other.glass === "syrah_shiraz" && other.glass_source === "eigene_regel", `${other.glass} ${other.glass_source}`);
  const white = await wineNamed("Chablis");
  check("Andere Weine bleiben, wie sie sind", white.glass === "chardonnay" && white.glass_source === "riedel_liste");
}
await link("Zum Keller").click();
await page.waitForURL(`${BASE}/`);
await openWine("Langhe Rosso 2021");
check("Der andere Cornalin zeigt das neue Glas", await shows(words("Syrah / Shiraz")));
await link("Zum Keller").click();
await page.waitForURL(`${BASE}/`);

await openScan(page, "In den Keller");
await page.waitForURL(`${BASE}/wein/neu`);
await byHand(page);
check("Neues Formular ist leer", (await field("Name des Weins").inputValue()) === "" && (await page.getByText(/Dein Entwurf/).count()) === 0);
await field("Name des Weins").fill("Roero");
await choice("Rot").click();
await field("Rebsorten").fill("Cornalin");
check(
  "Die gemerkte Wahl gilt sofort für den nächsten Cornalin",
  (await shows(words("RIEDEL Performance Syrah / Shiraz"))) && (await words("Deine Wahl").isVisible()),
);
await page.reload();
await button("Speichern").waitFor();
await shows(page.getByText(/Dein Entwurf von heute/));
await button("Entwurf verwerfen").click();
check("«Entwurf verwerfen» fragt nach", await shows(words("Entwurf wirklich verwerfen? Was du eingetippt hast, geht verloren.")));
await answer(button("Behalten"));
check("«Behalten» lässt den Entwurf stehen", (await field("Name des Weins").inputValue()) === "Roero");
await button("Entwurf verwerfen").click();
await answer(button("Ja, verwerfen"));
check(
  "«Ja, verwerfen» leert den Speicher, und es geht wieder mit dem Foto los",
  (await shows(button("Etikett fotografieren"))) && (await draft()) === null,
);
await byHand(page);
check("Das Formular ist leer", (await field("Name des Weins").inputValue()) === "" && !(await radio("Rot").isChecked()));
await field("Name des Weins").fill("Roero");
await button("Abbrechen").click();
check("«Abbrechen» beim Erfassen fragt nach", await shows(words("Eingaben verwerfen? Was du eingetippt hast, geht verloren.")));
await answer(button("Ja, verwerfen"));
await page.waitForURL(`${BASE}/`);
check("Danach ist der Entwurf weg und nichts gespeichert", (await draft()) === null && (await wineNamed("Roero")) === null);

await openWine("Riserva Prüfstein 2020");
await openEdit();
check("Aus der Regel wird keine Wahl von Hand", (await words("Deine Wahl").isVisible()) && (await button("Anderes Glas wählen").isVisible()));
await button("Anderes Glas wählen").click();
await choice("Riesling").click();
check("Ohne «merken» bleibt die Wahl bei diesem Wein", !(await field("Für alle Cornalin merken").isChecked()));
await save();
{
  const wine = await wineNamed("Riserva Prüfstein");
  const { data: rules } = await db.from("glass_rules").select("glass");
  check(
    "Wahl nur für diesen Wein: Herkunft «manuell», Regel unverändert",
    wine.glass === "riesling" && wine.glass_source === "manuell" && rules?.length === 1 && rules[0].glass === "syrah_shiraz",
  );
  check("Die Seite zeigt Riesling als deine Wahl", (await words("RIEDEL Performance Riesling").isVisible()) && (await words("Deine Wahl").isVisible()));
}
await openEdit();
check(
  "Beim nächsten Bearbeiten ist die Wahl von Hand noch gesetzt",
  (await radio("Riesling").isChecked()) && (await words("Deine Wahl, empfohlen wäre Syrah / Shiraz").isVisible()),
);
await field("Region").fill("Langhe");
await save();
{
  const wine = await wineNamed("Riserva Prüfstein");
  check("Von Hand gewählt wird nicht neu berechnet (SPEC §7)", wine.glass === "riesling" && wine.glass_source === "manuell" && wine.region === "Langhe");
}
await openEdit();
await choice("Syrah / Shiraz Empfehlung").click();
await save();
{
  const wine = await wineNamed("Riserva Prüfstein");
  check("Zurück zur Empfehlung: Das Glas folgt wieder der Regel", wine.glass === "syrah_shiraz" && wine.glass_source === "eigene_regel");
}

console.log("— Ohne Netz —");
await link("Zum Keller").click();
await page.waitForURL(`${BASE}/`);
await openScan(page, "In den Keller");
await page.waitForURL(`${BASE}/wein/neu`);
await byHand(page);
await field("Name des Weins").fill("Netzwein");
await choice("Weiss").click();
await context.setOffline(true);
check("Hinweis, dass das Handy keine Verbindung hat", await shows(page.getByText(/Dein Handy hat gerade keine Verbindung\./)));
await button("Speichern").click();
check("Speichern ohne Netz: Klartext", await shows(alertWith("Keine Verbindung zum Server.")));
check("Eingaben bleiben stehen", (await field("Name des Weins").inputValue()) === "Netzwein" && (await radio("Weiss").isChecked()));
await checkRules(page, "Wein erfassen ohne Netz");
await context.setOffline(false);
check("Mit Netz verschwindet der Hinweis", await gone(page.getByText(/Dein Handy hat gerade keine Verbindung\./)));
await save();
// Der Wein steht nicht auf Riedels Liste: Seit Phase 4 fragt die App beim Speichern die KI
// (im Prüflauf: den Stellvertreter). Antwortet sie nicht, bleibt es bei der Standard-Empfehlung.
check(
  "Danach klappt das Speichern",
  (await heading().textContent()).trim() === "Netzwein" &&
    (await seen(page.getByText(/^(Standard-Empfehlung|Nicht auf Riedels Liste\. Am ähnlichsten: .+)$/)).first().isVisible()),
);
await context.setOffline(true);
await button("Eine Flasche in Uetikon entnehmen").click();
check(
  "Entnehmen ohne Netz: Meldung, Zahl bleibt",
  (await shows(alertWith("Keine Verbindung zum Server."))) && (await count("1 Flasche", "Uetikon").isVisible()) && (await undoBar().count()) === 0,
);
await context.setOffline(false);
check("Nichts gebucht", bottles(await wineNamed("Netzwein"), "Uetikon") === 1);

console.log("— Löschen —");
await link("Zum Keller").click();
await page.waitForURL(`${BASE}/`);
await openWine("Oeil de Perdrix");
const perdrixUrl = page.url();
// Doppeltipp: «Wein löschen» steht am Ende der Seite. Die Rückfrage klappt dort auf und
// rollt ins Bild – dabei gerät «Ja, löschen» unter den Finger. Der zweite Tipp zählt nicht.
await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
{
  const box = await button("Wein löschen").boundingBox();
  const spot = [box.x + box.width / 2, box.y + box.height / 2];
  await page.touchscreen.tap(...spot);
  await sleep(0.3);
  const under = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.textContent.trim() ?? "kein Knopf",
    spot,
  );
  await page.touchscreen.tap(...spot);
  await sleep(0.2);
  await tapNow(page, button("Ja, löschen"));
  await sleep(1.2);
  check(
    "Doppeltes Antippen von «Wein löschen» löscht nicht: Die Rückfrage bleibt offen",
    under === "Ja, löschen" &&
      page.url() === perdrixUrl &&
      (await button("Ja, löschen").isVisible()) &&
      (await wineNamed("Oeil de Perdrix")) !== null,
    `unter dem Finger lag «${under}»`,
  );
}
check(
  "Löschen fragt nach und nennt den Wein",
  await shows(words("«Oeil de Perdrix» mit allen Angaben und dem Bestand löschen? Das lässt sich nicht rückgängig machen.")),
);
await checkRules(page, "Rückfrage beim Löschen");
await shot("p3-12-loeschen");
await button("Abbrechen").click();
check("«Abbrechen» löscht nichts", (await shows(button("Wein löschen"))) && (await wineNamed("Oeil de Perdrix")) !== null);
await button("Wein löschen").click();
await answer(button("Ja, löschen"));
await page.waitForURL(`${BASE}/`);
check("Nach dem Löschen: zurück im Keller, der Wein ist weg", (await eventually(async () => (await cardTitles()).length === 4)) && !(await cardTitles()).includes("Oeil de Perdrix"));
{
  const { data: left } = await db.from("stock").select("wine_id").eq("wine_id", perdrixId);
  check("Datenbank: Wein und Bestand gelöscht", (await wineNamed("Oeil de Perdrix")) === null && left?.length === 0);
}

console.log("— Wein, den es nicht mehr gibt —");
expectMissing = true;
for (const [what, address] of [
  ["Gelöschter Wein", perdrixUrl],
  ["Bearbeiten eines gelöschten Weins", `${perdrixUrl}/bearbeiten`],
  ["Unsinnige Adresse", `${BASE}/wein/quatsch`],
]) {
  await page.goto(address);
  check(
    `${what}: Hinweis und Weg zurück`,
    (await shows(page.getByRole("heading", { name: "Diesen Wein gibt es nicht mehr" }))) &&
      (await page.getByRole("main").getByRole("link", { name: "Zum Keller", exact: true }).isVisible()) &&
      (await page.locator("nav").getByRole("link", { name: "Keller" }).isVisible()),
  );
}
await checkRules(page, "Wein gibt es nicht mehr");
await shot("p3-13-nicht-mehr-da");
await page.getByRole("main").getByRole("link", { name: "Zum Keller", exact: true }).click();
await page.waitForURL(`${BASE}/`);

await openWine("Chablis 2022");
await db.from("wines").delete().eq("name", "Chablis");
await button("Eine Flasche in Bern dazulegen").click();
check(
  "Auf dem anderen Gerät gelöscht, hier «+» getippt: Die Seite sagt, dass es den Wein nicht mehr gibt",
  await shows(page.getByRole("heading", { name: "Diesen Wein gibt es nicht mehr" })),
);
await page.getByRole("main").getByRole("link", { name: "Zum Keller", exact: true }).click();
await page.waitForURL(`${BASE}/`);
check("Der Keller führt ihn nicht mehr", await eventually(async () => !(await cardTitles()).includes("Chablis 2022")));

await openWine("Langhe Rosso 2021");
await openEdit();
await field("Notizen").fill("Kommt zu spät");
await db.from("wines").delete().eq("id", langheId);
await button("Speichern").click();
check(
  "Bearbeiten eines inzwischen gelöschten Weins: Meldung, Eingaben bleiben",
  (await shows(alertWith("Diesen Wein gibt es nicht mehr."))) && (await field("Notizen").inputValue()) === "Kommt zu spät",
);
expectMissing = false;

console.log("— Speichern ohne Login —");
{
  const before = (await allWines()).length;
  const stranger = await browser.newContext(phone(360));
  const response = await stranger.request.post(saveCall.url, {
    headers: { "next-action": saveCall.action, "content-type": saveCall.type, accept: "text/x-component" },
    data: saveCall.body,
    maxRedirects: 0,
  });
  const body = await response.text();
  check(
    "Der mitgeschnittene Aufruf enthält den Wein",
    saveCall.url === `${BASE}/wein/neu` && (saveCall.body ?? "").includes("Riserva Prüfstein"),
    saveCall.url,
  );
  check(
    "Derselbe Aufruf ohne Login speichert nichts",
    (await allWines()).length === before && !body.includes('"ok":true'),
    `${response.status()} ${body.slice(0, 80)}`,
  );
  check(
    "… und verweist auf die Anmeldung",
    (response.headers()["x-action-redirect"] ?? "").startsWith("/login"),
    `${response.status()} ${JSON.stringify(response.headers()["x-action-redirect"] ?? null)}`,
  );
  await stranger.close();
}

console.log("— Bildschirmbreiten —");
await openKeller();
for (const width of [320, 412]) {
  const narrow = await browser.newContext({ ...phone(width), storageState: await context.storageState() });
  const narrowPage = await narrow.newPage();
  await narrowPage.goto(`${BASE}/`);
  await narrowPage.getByRole("main").getByRole("listitem").first().waitFor();
  await checkRules(narrowPage, `Keller bei ${width} px`);
  await narrowPage.getByRole("button", { name: "Filter", exact: true }).click();
  await checkRules(narrowPage, `Filter bei ${width} px`);
  await screenshot(narrowPage, `p3-keller-${width}`);
  await narrowPage.goto(firstUrl);
  await narrowPage.getByRole("link", { name: "Bearbeiten" }).waitFor();
  await narrowPage.getByRole("button", { name: "Eine Flasche in Uetikon dazulegen" }).click();
  await narrowPage.getByRole("button", { name: "Eine Flasche in Uetikon entnehmen" }).click();
  await narrowPage.getByRole("button", { name: "Rückgängig" }).waitFor();
  await narrowPage.getByRole("button", { name: "Flaschen verschieben" }).click();
  await checkRules(narrowPage, `Wein-Detail bei ${width} px`);
  await screenshot(narrowPage, `p3-detail-${width}`, { fullPage: true });
  await narrowPage.getByRole("button", { name: "Rückgängig" }).click();
  await narrowPage.goto(`${firstUrl}/bearbeiten`);
  await narrowPage.getByRole("button", { name: "Speichern" }).waitFor();
  await narrowPage.getByRole("button", { name: "Anderes Glas wählen" }).click();
  await narrowPage.getByRole("radio", { name: "Riesling" }).waitFor();
  await checkRules(narrowPage, `Wein bearbeiten bei ${width} px`);
  await screenshot(narrowPage, `p3-bearbeiten-${width}`, { fullPage: true });
  await narrow.close();
}

console.log("— Ohne Fehler —");
check("Keine Fehler im Browser und keine fehlgeschlagenen Aufrufe", unexpected.length === 0, unexpected.slice(0, 4).join(" | "));
checkServerLog();

await browser.close();
summary();
console.log(`Screenshots: ${SHOTS}`);
