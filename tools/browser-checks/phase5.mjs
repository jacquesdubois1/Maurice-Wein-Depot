// Phase 5 im Handy-Browser: die Merkliste von «Wein merken» bis «Gekauft → in den Keller»
// (SPEC §8) – Liste mit Suche, kurzes Formular, Detail mit Glas, Wein-Info und Kauf-Links,
// Übergang in den Keller mit Rückfrage, dazu «Nachkaufen» auf der Seite eines Weins.
//
// Die KI ist der lokale Stellvertreter (tools/local-gemini/server.mjs). Arbeitet im eigenen
// Konto merk@example.com (änderbar mit WISH_EMAIL) und leert es zu Beginn und am Ende.
// Aufruf und Voraussetzungen: siehe README.md in diesem Ordner.
import { readFileSync } from "node:fs";

import { account, setAiCalls, storedPhotos, wipe } from "../local-supabase/local.mjs";
import { BAROLO_LABEL, labelPhoto } from "./labels.mjs";
import {
  byHand,
  openScan,
  BASE,
  PASSWORD,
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
  tapNow,
} from "./lib.mjs";

const EMAIL = process.env.WISH_EMAIL ?? "merk@example.com";
const AI = process.env.GEMINI_STANDIN ?? "http://127.0.0.1:54340";
const DRAFT_KEY = "maurice-wein-depot:entwurf:merken";

const ai = {
  async call(path, body) {
    const response = await fetch(`${AI}${path}`, { method: "POST", body: JSON.stringify(body ?? {}) });
    if (!response.ok) throw new Error(`Stellvertreter antwortet mit ${response.status}`);
  },
  reset: () => ai.call("/__reset"),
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
const userId = (await db.auth.getUser()).data.user.id;
setAiCalls(userId, 0);

const browser = await launchBrowser();
// 390 px: die Breite eines iPhones – dort wird die App neben dem Samsung auch benutzt.
const context = await browser.newContext(phone(390));
const page = await context.newPage();
page.setDefaultTimeout(10_000);
const shot = (name) => screenshot(page, name);
const barolo = await labelPhoto(browser, BAROLO_LABEL);

const unexpected = [];
page.on("pageerror", (error) => unexpected.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error" && !/Failed to load resource/.test(message.text())) unexpected.push(message.text());
});
page.on("response", (response) => {
  if (response.status() >= 400) unexpected.push(`${response.status()} ${new URL(response.url()).pathname}`);
});

// Next behält verlassene Seiten unsichtbar im Dokument. Gesucht wird darum nur, was zu sehen ist.
const seen = (locator) => locator.filter({ visible: true });
const field = (label) => seen(page.getByLabel(label, { exact: true }));
const button = (name) => seen(page.getByRole("button", { name, exact: true }));
const link = (name) => seen(page.getByRole("link", { name, exact: true }));
const words = (content) => seen(page.getByText(content, { exact: true })).first();
const choice = (label) => seen(page.locator("label").filter({ hasText: new RegExp(`^${label}$`) }));
const heading = () => seen(page.getByRole("heading", { level: 1 }));
const cards = () => seen(page.getByRole("main").getByRole("listitem").getByRole("link"));
const cardTitles = async () => (await cards().getByRole("heading").allTextContents()).map((title) => title.trim());
const cardTitle = (title) => seen(page.locator("section").filter({ has: page.getByRole("heading", { name: title, exact: true }) }));
const detail = (label) =>
  seen(page.locator("dl > div").filter({ has: page.locator("dt", { hasText: new RegExp(`^${label}$`) }) })).locator("dd");
const photoInput = (name) => button(name).locator("xpath=preceding-sibling::input[1]");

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
const loaded = (locator, seconds) =>
  eventually(() => locator.first().evaluate((img) => img.complete && img.naturalWidth > 0), seconds);

async function wishes() {
  const { data, error } = await db.from("wishlist").select("*").order("created_at");
  if (error) throw new Error(`Merkliste nicht lesbar: ${error.message}`);
  return data;
}
const wishNamed = async (name) => (await wishes()).find((wish) => wish.name === name) ?? null;
async function wines() {
  const { data, error } = await db.from("wines").select("*, stock(location_id, bottle_count)").order("created_at");
  if (error) throw new Error(`Weine nicht lesbar: ${error.message}`);
  return data;
}
const photos = () => storedPhotos(userId);
const photoCount = (expected) => eventually(() => photos().length === expected);
const today = () => {
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date()).split("-");
  return `${Number(day)}.${Number(month)}.${year}`;
};

async function openList() {
  await page.goto(`${BASE}/merkliste`);
  await seen(page.getByRole("heading", { name: "Noch kein Wein gemerkt" }))
    .or(cards().first())
    .first()
    .waitFor();
}
const saved = () => link("Gekauft – in den Keller");

// =======================================================================================
console.log("Ohne Anmeldung");
{
  const guest = await browser.newContext(phone(390));
  const guestPage = await guest.newPage();
  await guestPage.goto(`${BASE}/merkliste`);
  check("Merkliste ohne Login führt zur Anmeldung", new URL(guestPage.url()).pathname === "/login", guestPage.url());
  await guestPage.goto(`${BASE}/merkliste/neu`);
  check("«Wein merken» ohne Login führt zur Anmeldung", new URL(guestPage.url()).pathname === "/login", guestPage.url());
  await guest.close();
}

console.log("Leere Merkliste");
await login(page, EMAIL, PASSWORD);
await openList();
check("Leerer Zustand sagt, wozu die Merkliste dient", await words("Noch kein Wein gemerkt").isVisible());
check("Hauptknopf «Wein merken» ist da", await link("Scan").isVisible());
check("Tab «Merkliste» ist hervorgehoben", (await page.locator("nav a[aria-current=page]").textContent())?.trim() === "Merkliste");
await checkRules(page, "Leere Merkliste");
await shot("p5-01-merkliste-leer");

console.log("Wein merken: nur der Name");
await link("Scan").click();
await page.waitForURL(`${BASE}/scan`);
const goals = await page.getByRole("main").getByRole("listitem").filter({ visible: true }).allInnerTexts();
check(
  "«Scan» fragt zuerst, wofür das Foto ist",
  goals.length === 3 && ["In den Keller", "Auf die Merkliste", "Nur das Glas finden"].every((goal, index) => goals[index].startsWith(goal)),
  JSON.stringify(goals),
);
await openScan(page, "Nur das Glas finden");
await page.waitForURL(`${BASE}/glas-finder`);
check("«Nur das Glas finden» führt zum Glas-Finder", await eventually(() => button("Wein eintippen").isVisible()));
await openList();
await openScan(page, "In den Keller");
await button("Ohne Foto suchen").waitFor();
check("Beim Erfassen steht im Kopf, wohin der Wein kommt", await words("Kommt in deinen Keller").isVisible());
// Falsch gewählt: nochmals «Scan», anderes Ziel. «Zurück» führt danach zur Liste, nicht ins falsche Formular.
await openScan(page, "Auf die Merkliste");
await button("Ohne Foto suchen").waitFor();
check("Beim Merken steht im Kopf, wohin der Wein kommt", await words("Kommt auf deine Merkliste").isVisible());
await page.goBack();
check("Nach dem Umwählen führt «Zurück» zur Merkliste", await eventually(async () => new URL(page.url()).pathname === "/merkliste"), page.url());
await openScan(page, "Auf die Merkliste");
await button("Ohne Foto suchen").waitFor();
check("«Wein merken» beginnt mit dem Foto", await button("Etikett fotografieren").isVisible());
await checkRules(page, "Foto-Schritt der Merkliste");
await shot("p5-02-merken-foto");
await byHand(page);
check("Hinweis: nur der Name muss sein", await words("Nur der Name muss sein. Alles andere kannst du später ergänzen.").isVisible());
check("Kurzes Formular: kein Bestand", (await cardTitle("Bestand").count()) === 0);
check("Kurzes Formular: keine Wahl des Glases", (await cardTitle("Glas").count()) === 0);
check("Kurzes Formular: kein «Gekauft oder geschenkt»", (await cardTitle("Gekauft oder geschenkt").count()) === 0);
check("Kurzes Formular: «Entdeckt» mit Ort, Preis und Shop-Link",
  (await field("Wo entdeckt").isVisible()) && (await field("Preis in CHF").isVisible()) && (await field("Shop-Link").isVisible()));
check("Farbe und Herkunft stehen hinter «Weitere Angaben»", (await field("Region").count()) === 0 && (await button("Weitere Angaben eintragen").isVisible()));
await checkRules(page, "Formular «Wein merken»");
await shot("p5-03-merken-formular");

await button("Speichern").click();
check("Ohne Namen wird nicht gespeichert", await shows(words("Bitte gib den Namen des Weins ein.")));
check("Der Name ist angewählt", await field("Name des Weins").evaluate((el) => el === document.activeElement));

await field("Name des Weins").fill("Hauswein");
check("Der Entwurf liegt im Speicher des Handys", await eventually(() => page.evaluate((key) => window.localStorage.getItem(key)?.includes("Hauswein"), DRAFT_KEY)));
const started = Date.now();
await button("Speichern").click();
await saved().waitFor();
check("Speichern mit nur dem Namen klappt und führt zum gemerkten Wein", /\/merkliste\/[0-9a-f-]{36}$/.test(page.url()), page.url());
check("Gespeichert in wenigen Sekunden", Date.now() - started < 5000, `${Date.now() - started} ms`);
const hauswein = await wishNamed("Hauswein");
check("In der Datenbank: ohne Farbe und ohne Glas", hauswein?.color === null && hauswein?.glass === null && hauswein?.glass_source === null);
check("Der Entwurf ist weg", (await page.evaluate((key) => window.localStorage.getItem(key), DRAFT_KEY)) === null);
check("Ohne Farbe: Hinweis statt Glas", await words("Für die Empfehlung fehlt die Farbe des Weins. Du kannst sie unter «Bearbeiten» ergänzen.").isVisible());
check("«Wann» steht mit dem heutigen Datum da", (await detail("Wann").textContent())?.trim() === today(), await detail("Wann").textContent());
check("Die KI wurde nicht gefragt", (await ai.log()).length === 0);

console.log("Kauf-Links");
{
  const links = cardTitle("Kaufen").getByRole("link");
  const hrefs = await links.evaluateAll((items) => items.map((item) => item.getAttribute("href")));
  check("Drei Such-Links: Vivino, Google Shopping, Wine-Searcher", hrefs.length === 3, hrefs.join(" "));
  check("Vivino sucht nach dem Wein", hrefs[0] === "https://www.vivino.com/search/wines?q=Hauswein", hrefs[0]);
  check("Google Shopping mit «kaufen Schweiz»", new URL(hrefs[1]).searchParams.get("q") === "Hauswein kaufen Schweiz" && new URL(hrefs[1]).searchParams.get("udm") === "28", hrefs[1]);
  check("Wine-Searcher sucht nach dem Wein", hrefs[2] === "https://www.wine-searcher.com/find/hauswein", hrefs[2]);
  const safe = await links.evaluateAll((items) => items.every((item) => item.target === "_blank" && item.rel.includes("noopener")));
  check("Die Links öffnen ausserhalb der App", safe);
}
await checkRules(page, "Gemerkter Wein ohne Angaben");
await shot("p5-04-gemerkt-nur-name");

console.log("Wein merken mit Etikett-Foto");
await openList();
await openScan(page, "Auf die Merkliste");
await button("Etikett fotografieren").waitFor();
await photoInput("Etikett fotografieren").setInputFiles(barolo);
await words("Die Angaben stammen vom Etikett. Bitte prüfe sie, bevor du speicherst.").waitFor({ timeout: 30_000 });
check("Der Scan füllt Produzent, Name und Jahrgang",
  (await field("Produzent").inputValue()) === "Tenuta Montebello" && (await field("Name des Weins").inputValue()) === "Barolo Riserva" && (await field("Jahrgang").inputValue()) === "2016");
check("«Weitere Angaben» fasst zusammen, was gelesen wurde",
  await words("Rotwein · Barolo, Piemont, Italien · Nebbiolo · Wein-Info").isVisible(),
  await cardTitle("Weitere Angaben").locator("p").first().textContent());
check("Der Knopf lädt zum Prüfen ein", await button("Weitere Angaben prüfen").isVisible());
await field("Wo entdeckt").fill("Kronenhalle");
await field("Preis in CHF").fill("48");
await field("Shop-Link").fill("kein link");
await button("Speichern").click();
check("Ein falscher Shop-Link wird in normaler Sprache gemeldet",
  await shows(words("Das ist keine Adresse einer Webseite. Sie sieht zum Beispiel so aus: weinhandlung.ch/mein-wein")));
await field("Shop-Link").fill("weinhandlung.ch/barolo");
await shot("p5-05-merken-nach-scan");
await button("Weitere Angaben prüfen").click();
check("«Weitere Angaben» zeigt Art, Herkunft und Wein-Info", (await field("Region").inputValue()) === "Piemont" && (await field("Serviertemperatur").isVisible()));
await checkRules(page, "Formular «Wein merken» mit weiteren Angaben");
await button("Weitere Angaben ausblenden").click();
await button("Speichern").click();
await saved().waitFor();
const baroloWish = await wishNamed("Barolo Riserva");
check("Gespeichert mit Ort, Preis und Shop-Link",
  baroloWish?.seen_at === "Kronenhalle" && Number(baroloWish?.price_seen) === 48 && baroloWish?.buy_url === "https://weinhandlung.ch/barolo",
  JSON.stringify([baroloWish?.seen_at, baroloWish?.price_seen, baroloWish?.buy_url]));
check("Glas laut Riedels Liste", baroloWish?.glass === "pinot_noir" && baroloWish?.glass_source === "riedel_liste" && baroloWish?.glass_match === "Barolo");
check("Wein-Info der KI ist gespeichert", baroloWish?.info_source === "ki" && baroloWish?.info_drink_until === 2040);
check("Foto und kleines Bild liegen im Speicher", await photoCount(2), photos().join(" "));
check("Glas-Empfehlung steht da, mit Herkunft", (await words("Laut Riedel: passt zu Barolo").isVisible()) && (await seen(page.getByText("RIEDEL Performance")).first().isVisible()));
check("Wein-Info steht als KI-Einschätzung da", await words("KI-Einschätzung").isVisible());
check("Das Etikett ist zu sehen", await loaded(seen(page.getByRole("img", { name: /Etikett von/ }))));
{
  // Das Foto steht im weinroten Kopf; der Name muss trotzdem ohne Rollen zu lesen sein.
  const nameBox = await seen(page.getByRole("heading", { level: 1 })).boundingBox();
  const photoBox = await seen(page.getByRole("img", { name: /Etikett von/ })).boundingBox();
  check("Foto im Kopf, der Name darunter ohne Rollen zu sehen", photoBox.y + photoBox.height <= nameBox.y && nameBox.y + nameBox.height <= (await page.locator("nav").boundingBox()).y, JSON.stringify([nameBox, photoBox]));
}
check("Entdeckt: Ort und Preis in CHF", (await detail("Wo").textContent())?.trim() === "Kronenhalle" && (await detail("Preis").textContent())?.trim() === "CHF 48.00");
{
  const hrefs = await cardTitle("Kaufen").getByRole("link").evaluateAll((items) => items.map((item) => item.getAttribute("href")));
  check("Der eigene Shop-Link steht zuerst", hrefs.length === 4 && hrefs[0] === "https://weinhandlung.ch/barolo", hrefs.join(" "));
  check("Wine-Searcher mit Jahrgang", hrefs[3] === "https://www.wine-searcher.com/find/tenuta+montebello+barolo+riserva/2016", hrefs[3]);
}
await checkRules(page, "Gemerkter Wein mit Foto");
await shot("p5-06-gemerkt-mit-foto");
await seen(page.getByRole("heading", { name: "Kaufen", exact: true })).scrollIntoViewIfNeeded();
await shot("p5-07-gemerkt-kauf-links");

console.log("Wein mit Farbe, der nicht auf Riedels Liste steht");
await openList();
await openScan(page, "Auf die Merkliste");
await byHand(page);
await field("Name des Weins").fill("Humagne Rouge");
await button("Weitere Angaben eintragen").click();
await choice("Rot").click();
await field("Rebsorten").fill("Humagne Rouge");
{
  const before = await ai.calls("glass");
  await button("Speichern").click();
  await saved().waitFor();
  check("Beim Speichern wird die KI einmal nach dem Glas gefragt", (await ai.calls("glass")) === before + 1);
}
check("Ehrliche Anzeige: nicht auf der Liste, ähnlichster Eintrag", await words("Nicht auf Riedels Liste. Am ähnlichsten: Syrah Alte Welt").isVisible());
{
  const { data } = await db.from("glass_rules").select("key, source");
  check("Die Antwort ist für die Rebsorte gemerkt", data?.some((rule) => rule.key === "humagne rouge" && rule.source === "ki"), JSON.stringify(data));
}

console.log("Wein-Info ergänzen ohne Farbe");
await page.goto(`${BASE}/merkliste/${hauswein.id}`);
await button("Wein-Info ergänzen").click();
check("Die Wein-Info erscheint als KI-Einschätzung", await shows(words("KI-Einschätzung"), 15));
check("In der Datenbank steht sie beim gemerkten Wein", (await wishNamed("Hauswein"))?.info_source === "ki");

console.log("Liste: neueste zuerst, mit Suche");
await openList();
check("Neueste zuerst", JSON.stringify(await cardTitles()) === JSON.stringify(["Humagne Rouge", "Barolo Riserva 2016", "Hauswein"]), (await cardTitles()).join(" | "));
check("Oben steht, wie viele Weine gemerkt sind", await words("3 Weine noch kaufen").isVisible());
check("Die Karte zeigt, wo und zu welchem Preis", await seen(page.getByText(`Kronenhalle · ${today()} · CHF 48.00`)).isVisible());
check("Das kleine Etikett ist zu sehen", await loaded(cards().locator("img")));
await checkRules(page, "Merkliste mit Weinen");
await shot("p5-08-merkliste");
await field("Suche").fill("kronen");
check("Suche findet über «wo entdeckt»", JSON.stringify(await cardTitles()) === JSON.stringify(["Barolo Riserva 2016"]) && (await words("1 von 3 Weinen").isVisible()));
await field("Suche").fill("nebbiolo");
check("Suche findet über die Rebsorte", JSON.stringify(await cardTitles()) === JSON.stringify(["Barolo Riserva 2016"]));
await field("Suche").fill("gibtsnicht");
check("Nichts gefunden: Hinweis statt leerer Seite", await words("Kein Wein passt dazu").isVisible());
await checkRules(page, "Merkliste ohne Treffer");
await button("Suche zurücksetzen").click();
check("Zurücksetzen zeigt wieder alle", (await cardTitles()).length === 3);

console.log("Gemerkten Wein bearbeiten");
await cards().filter({ hasText: "Hauswein" }).click();
await link("Bearbeiten").click();
await button("Speichern").waitFor();
check("Bearbeiten beginnt im Formular, nicht beim Foto", (await heading().textContent())?.trim() === "Gemerkten Wein bearbeiten");
await button("Weitere Angaben prüfen").click();
await choice("Weiss").click();
await field("Rebsorten").fill("Chasselas");
await field("Notizen").fill("Offen im Glas, sehr frisch");
await button("Speichern").click();
await saved().waitFor();
{
  const wish = await wishNamed("Hauswein");
  check("Farbe ergänzt: Jetzt gibt es ein Glas", wish?.color === "weiss" && wish?.glass !== null && wish?.glass_source === "riedel_liste", JSON.stringify([wish?.glass, wish?.glass_source, wish?.glass_match]));
  check("Die Wein-Info blieb unberührt", wish?.info_source === "ki");
  check("Die Notiz steht auf der Seite", await words("Offen im Glas, sehr frisch").isVisible());
}

console.log("Abhaken wie eine To-do-Liste, dann in den Keller");
{
  const { data: added, error } = await db
    .from("wishlist")
    .insert([{ name: "Abhak-Champagner", color: "rose", sparkling: true }, { name: "Abhak-Farblos", color: null, sparkling: false }])
    .select("id");
  if (error) throw new Error(error.message);
  await openList();
  const titles = () => page.getByRole("heading", { level: 2 }).filter({ visible: true }).allTextContents();
  check("Unterteilt nach Art, Rosé-Champagner beim Champagner", (await titles()).join("|") === "Rotwein · 2|Weisswein · 1|Champagner & Schaumwein · 1|Farbe unbekannt · 1", (await titles()).join("|"));
  await button("Champagner").click();
  check("Runder Knopf «Champagner» filtert", (await cardTitles()).join() === "Abhak-Champagner");
  await button("Champagner").click();

  const tick = (name) => seen(page.getByRole("checkbox", { name: `${name}: Gekauft` }));
  await tick("Abhak-Champagner").click();
  check("Abgehakt: weg aus «Noch kaufen», mit «Rückgängig»", (await shows(button("Rückgängig"))) && (await tick("Abhak-Champagner").count()) === 0);
  await checkRules(page, "Merkliste mit «Rückgängig»");
  await button("Rückgängig").click();
  check("«Rückgängig» holt ihn zurück", await shows(tick("Abhak-Champagner")));
  await tick("Abhak-Champagner").click();
  await button("Rückgängig").waitFor();
  await tick("Abhak-Farblos").click();
  await eventually(async () => (await wishNamed("Abhak-Farblos")).bought_at !== null);

  await choice("Gekauft").click();
  check("«Gekauft» zeigt die beiden", await eventually(async () => (await cardTitles()).length === 2), (await cardTitles()).join("|"));
  await checkRules(page, "Merkliste «Gekauft»");
  await shot("p5-12-merkliste-gekauft");
  const entry = (name) => page.locator("main li").filter({ hasText: name }).filter({ visible: true });
  await entry("Abhak-Champagner").getByRole("button", { name: "In den Keller" }).click();
  const { data: places } = await db.from("locations").select("id, name").order("sort_order");
  check("Der erste Lagerort ist vorgeschlagen, dazu eine Flasche", (await field("Lagerort").inputValue()) === places[0].id && (await field("Anzahl Flaschen").inputValue()) === "1");
  check("Nur ein gefüllter Knopf: «Scan» tritt hinter das Formular zurück", await eventually(async () => (await page.locator("nav a[data-scan]").evaluate((el) => getComputedStyle(el).backgroundColor)) === "rgb(255, 255, 255)"));
  await sleep(0.6);
  await checkRules(page, "Merkliste «In den Keller»");
  await shot("p5-13-in-den-keller");
  await field("Anzahl Flaschen").fill("6");
  await button("In den Keller legen").click();
  check("Meldung nach dem Einlagern", await shows(words(`6 Flaschen in ${places[0].name} eingelagert`), 15));
  check("Von der Merkliste verschwunden", (await wishNamed("Abhak-Champagner")) === null);
  const moved = (await wines()).find((wine) => wine.name === "Abhak-Champagner");
  check("Im Keller mit sechs Flaschen und Glas", moved?.sparkling && moved?.glass && moved.stock.some((row) => row.location_id === places[0].id && row.bottle_count === 6), JSON.stringify(moved?.stock));

  await db.from("wishlist").insert({ name: "Abhak-Champagner", color: "rose", sparkling: true, bought_at: new Date().toISOString() });
  await openList();
  await choice("Gekauft").click();
  await entry("Abhak-Champagner").getByRole("button", { name: "In den Keller" }).click();
  await button("In den Keller legen").click();
  await shows(words(`1 Flasche in ${places[0].name} eingelagert`), 15);
  const all = (await wines()).filter((wine) => wine.name === "Abhak-Champagner");
  check("Liegt er schon im Keller, zählen die Flaschen dazu", all.length === 1 && all[0].stock[0].bottle_count === 7, JSON.stringify(all.map((wine) => wine.stock)));

  // Wie beim Vivino-Import: abgehakt und zugleich im Keller.
  await db.from("wishlist").insert({ name: "Abhak-Champagner", color: "rose", sparkling: true, bought_at: all[0].created_at });
  await openList();
  await choice("Gekauft").click();
  check("Schon im Keller: «Liegt im Keller» statt des Knopfs", (await shows(entry("Abhak-Champagner").getByRole("link", { name: "Liegt im Keller" }))) && (await entry("Abhak-Champagner").getByRole("button", { name: "In den Keller" }).count()) === 0);
  await checkRules(page, "Merkliste «Liegt im Keller»");
  await entry("Abhak-Champagner").scrollIntoViewIfNeeded();
  await shot("p5-14-liegt-im-keller");
  await db.from("wishlist").delete().eq("name", "Abhak-Champagner");

  await entry("Abhak-Farblos").getByRole("button", { name: "In den Keller" }).click();
  await button("In den Keller legen").click();
  check("Ohne Farbe wird danach gefragt", await shows(words("Bitte wähle die Farbe des Weins.")));
  await choice("Weiss").click();
  await button("In den Keller legen").click();
  check("Mit Farbe klappt es", await eventually(async () => (await wines()).some((wine) => wine.name === "Abhak-Farblos" && wine.color === "weiss"), 15));

  await page.goto(BASE);
  await cards().first().waitFor();
  check("Der Keller ist gleich unterteilt", (await titles()).join("|") === "Weisswein · 1|Champagner & Schaumwein · 1", (await titles()).join("|"));
  await db.from("wines").delete().like("name", "Abhak-%");
  await db.from("wishlist").delete().in("id", added.map((row) => row.id));
}

console.log("Vom Keller zurück auf die Merkliste");
{
  const place = (await db.from("locations").select("id").order("sort_order").limit(1)).data[0].id;
  const base = { name: "Rück-Rotwein", producer: "Weingut Probe", vintage: 2020, color: "rot", glass: "pinot_noir", glass_source: "riedel_liste", glass_match: "Pinot Noir" };
  const { data: [fresh] } = await db.from("wines").insert({ ...base, purchased_at: "Kronenhalle", rating: 4, notes: "Fein" }).select("id");
  await db.from("stock").insert({ wine_id: fresh.id, location_id: place, bottle_count: 2 });

  await page.goto(`${BASE}/wein/${fresh.id}`);
  await button("Auf die Merkliste").click();
  check("«Auf die Merkliste» fragt zuerst", await shows(words("«Weingut Probe Rück-Rotwein 2020» zurück auf die Merkliste? Er steht dann unter «Noch kaufen» und ist mitsamt Bestand nicht mehr im Keller.")));
  await checkRules(page, "Rückfrage «Auf die Merkliste»");
  await button("Ja, auf die Merkliste").scrollIntoViewIfNeeded();
  await shot("p5-15-zurueck-frage");
  await answer(button("Abbrechen"));
  check("«Abbrechen» ändert nichts", (await wishNamed("Rück-Rotwein")) === null && (await wines()).some((wine) => wine.id === fresh.id));
  await button("Auf die Merkliste").click();
  await answer(button("Ja, auf die Merkliste"));
  await page.waitForURL(/\/merkliste\/[0-9a-f-]{36}$/);
  await saved().waitFor();
  const wish = await wishNamed("Rück-Rotwein");
  check("Der Wein ist ungekauft auf der Merkliste, mit Bewertung, Notizen und Glas",
    wish?.bought_at === null && wish.rating === 4 && wish.notes === "Fein" && wish.seen_at === "Kronenhalle" && wish.glass === "pinot_noir", JSON.stringify(wish));
  check("… und nicht mehr im Keller", !(await wines()).some((wine) => wine.name === "Rück-Rotwein"));
  await openList();
  check("Er steht unter «Noch kaufen»", await shows(cards().filter({ hasText: "Rück-Rotwein" })));

  // Wie beim Vivino-Import: schon als gekauft auf der Merkliste.
  await db.from("wishlist").update({ bought_at: new Date().toISOString(), price_seen: 31.5 }).eq("id", wish.id);
  const { data: [again] } = await db.from("wines").insert(base).select("id");
  await page.goto(`${BASE}/wein/${again.id}`);
  await button("Auf die Merkliste").click();
  await answer(button("Ja, auf die Merkliste"));
  await page.waitForURL(`${BASE}/merkliste/${wish.id}`);
  const same = (await wishes()).filter((item) => item.name === "Rück-Rotwein");
  check("Steht er schon als gekauft da, gilt wieder derselbe Eintrag, und nichts geht verloren",
    same.length === 1 && same[0].bought_at === null && same[0].price_seen === 31.5 && same[0].notes === "Fein", JSON.stringify(same.map(({ id, bought_at, price_seen, notes }) => ({ id, bought_at, price_seen, notes }))));
  await db.from("wishlist").delete().eq("name", "Rück-Rotwein");
}

console.log("Gekauft → in den Keller: abbrechen");
await page.goto(`${BASE}/merkliste/${baroloWish.id}`);
await saved().click();
await button("Speichern").waitFor();
check("«Wein erfassen» öffnet mit den Angaben des gemerkten Weins",
  (await field("Name des Weins").inputValue()) === "Barolo Riserva" && (await field("Region").inputValue()) === "Piemont" && (await field("Jahrgang").inputValue()) === "2016");
check("Hinweis, woher die Angaben kommen", await words("Die Angaben kommen von deiner Merkliste. Wähle Lagerort und Anzahl, dann speichere.").isVisible());
check("«Wo entdeckt» und Preis stehen als «Gekauft bei» und «Preis pro Flasche»",
  (await field("Gekauft bei").inputValue()) === "Kronenhalle" && (await field("Preis pro Flasche in CHF").inputValue()) === "48.00");
check("Der Shop-Link steht in den Notizen", (await field("Notizen").inputValue()).includes("Shop: https://weinhandlung.ch/barolo"));
check("Die Wein-Info kommt mit", (await field("Serviertemperatur").inputValue()) === "16–18 °C");
check("Das Foto kommt mit", await loaded(seen(page.getByRole("img", { name: "Foto des Etiketts" }))));
check("Eine Flasche am ersten Lagerort ist vorgeschlagen", (await field("Anzahl Flaschen").inputValue()) === "1");
await checkRules(page, "«Wein erfassen» aus der Merkliste");
await shot("p5-09-in-den-keller-formular");
await button("Abbrechen").click();
await saved().waitFor();
check("Abbrechen führt zurück zum gemerkten Wein", page.url().endsWith(`/merkliste/${baroloWish.id}`), page.url());
check("Abbrechen löscht weder Eintrag noch Foto", (await wishNamed("Barolo Riserva")) !== null && photos().length === 2);

console.log("Gekauft → in den Keller: speichern, Eintrag behalten");
await saved().click();
await button("Speichern").waitFor();
await field("Anzahl Flaschen").fill("3");
await button("Speichern").click();
const question = seen(page.getByRole("heading", { name: "Der Wein ist im Keller. Von der Merkliste entfernen?" }));
await question.waitFor();
check("Nach dem Speichern kommt die Rückfrage zur Merkliste", await button("Ja, von der Merkliste entfernen").isVisible());
// Wer doppelt auf «Speichern» tippt, trifft die Antwort, die eben dort erschienen ist.
await tapNow(page, button("Ja, von der Merkliste entfernen"));
await sleep(0.4);
check("Ein sofortiger zweiter Tipp beantwortet die Rückfrage nicht", (await question.isVisible()) && (await wishNamed("Barolo Riserva")) !== null);
await checkRules(page, "Rückfrage «Von der Merkliste entfernen?»");
await shot("p5-10-rueckfrage-merkliste");
await answer(button("Nein, auf der Merkliste lassen"));
await link("Bearbeiten").waitFor();
check("Danach steht die Seite des Weins im Keller da", /\/wein\/[0-9a-f-]{36}$/.test(page.url()), page.url());
{
  const [wine] = await wines();
  check("Im Keller: drei Flaschen, gekauft bei, Preis, Glas, Foto",
    wine?.stock.reduce((sum, row) => sum + row.bottle_count, 0) === 3 && wine?.purchased_at === "Kronenhalle" && Number(wine?.purchase_price) === 48 &&
      wine?.glass === "pinot_noir" && wine?.label_photo_path === baroloWish.label_photo_path,
    JSON.stringify([wine?.stock, wine?.purchased_at, wine?.purchase_price, wine?.glass]));
  check("«Nein»: Der Eintrag bleibt auf der Merkliste", (await wishNamed("Barolo Riserva")) !== null);

  console.log("Nachkaufen auf der Seite des Weins");
  const hrefs = await cardTitle("Nachkaufen").getByRole("link").evaluateAll((items) => items.map((item) => item.getAttribute("href")));
  check("«Nachkaufen» mit Vivino, Google Shopping und Wine-Searcher", hrefs.length === 3 && hrefs[0].startsWith("https://www.vivino.com/search/wines?q=Tenuta%20Montebello%20Barolo%20Riserva%202016"), hrefs.join(" "));
  await seen(page.getByRole("heading", { name: "Nachkaufen", exact: true })).scrollIntoViewIfNeeded();
  await checkRules(page, "Wein im Keller mit «Nachkaufen»");
  await shot("p5-11-nachkaufen");

  console.log("Geteiltes Foto");
  await button("Wein löschen").click();
  await answer(button("Ja, löschen"));
  await page.waitForURL(`${BASE}/`);
  check("Wein gelöscht, sein Foto bleibt für die Merkliste", (await wines()).length === 0 && photos().length === 2, photos().join(" "));
}

console.log("Gekauft → in den Keller: Eintrag entfernen");
await page.goto(`${BASE}/merkliste/${baroloWish.id}`);
check("Der gemerkte Wein zeigt sein Etikett weiterhin", await loaded(seen(page.getByRole("img", { name: /Etikett von/ }))));
await saved().click();
await button("Speichern").waitFor();
await button("Speichern").click();
await question.waitFor();
await answer(button("Ja, von der Merkliste entfernen"));
await link("Bearbeiten").waitFor();
check("«Ja»: weiter zur Seite des Weins", /\/wein\/[0-9a-f-]{36}$/.test(page.url()), page.url());
check("Der Eintrag ist von der Merkliste verschwunden", (await wishNamed("Barolo Riserva")) === null);
check("Das Foto gehört jetzt dem Wein im Keller", photos().length === 2 && (await wines())[0]?.label_photo_path === baroloWish.label_photo_path);
check("Das Etikett ist auf der Seite des Weins zu sehen", await loaded(seen(page.getByRole("img", { name: /Etikett von/ }))));
await openList();
check("Die Merkliste zeigt ihn nicht mehr", !(await cardTitles()).includes("Barolo Riserva 2016"), (await cardTitles()).join(" | "));

console.log("Den Wein gibt es schon im Keller");
await cards().filter({ hasText: "Humagne Rouge" }).click();
await saved().click();
await button("Speichern").waitFor();
await field("Name des Weins").fill("Barolo Riserva");
await field("Produzent").fill("Tenuta Montebello");
await field("Jahrgang").fill("2016");
await button("Speichern").click();
await button("Ja, Bestand erhöhen").waitFor();
await answer(button("Ja, Bestand erhöhen"));
await question.waitFor();
check("Auch nach «Bestand erhöhen» kommt die Rückfrage zur Merkliste", true);
await answer(button("Ja, von der Merkliste entfernen"));
await link("Bearbeiten").waitFor();
check("Der Bestand ist erhöht, der Eintrag entfernt",
  (await wines())[0]?.stock.reduce((sum, row) => sum + row.bottle_count, 0) === 2 && (await wishNamed("Humagne Rouge")) === null);

console.log("Von der Merkliste entfernen");
await openList();
await cards().filter({ hasText: "Hauswein" }).click();
await button("Von der Merkliste entfernen").click();
await answer(button("Ja, entfernen"));
await seen(page.getByRole("heading", { name: "Noch kein Wein gemerkt" })).waitFor();
check("Nach dem Entfernen geht es zurück zur Merkliste", page.url() === `${BASE}/merkliste`, page.url());
check("Die Merkliste ist leer", (await wishes()).length === 0);

console.log("Adresse, die nicht stimmt");
await page.goto(`${BASE}/merkliste/${hauswein.id}`);
check("Entfernter Eintrag: Hinweis statt Fehlerseite", await shows(seen(page.getByRole("heading", { name: "Diesen Wein gibt es auf der Merkliste nicht mehr" }))));
await checkRules(page, "Gemerkter Wein, den es nicht mehr gibt");
await page.goto(`${BASE}/wein/neu?merkliste=${hauswein.id}`);
await button("Ohne Foto suchen").waitFor();
check("«In den Keller» mit entferntem Eintrag: das gewöhnliche leere Formular", true);

console.log("Schmales Handy (320 px)");
{
  await db.from("wishlist").insert({ name: "Château Beispiel-Langername Grand Cru Classé", producer: "Domaine de la Très Longue Appellation", vintage: 2019, color: "rot", glass: "cabernet_merlot", glass_source: "riedel_liste", glass_match: "Bordeaux (rot)", seen_at: "Restaurant zum goldenen Löwen, Zürich", price_seen: 128.5, buy_url: "https://www.eine-sehr-lange-weinhandlung-adresse.example.ch/weine/rot" });
  const narrow = await browser.newContext(phone(320));
  const narrowPage = await narrow.newPage();
  narrowPage.setDefaultTimeout(10_000);
  await login(narrowPage, EMAIL, PASSWORD);
  await narrowPage.goto(`${BASE}/merkliste`);
  await narrowPage.getByRole("main").getByRole("listitem").first().waitFor();
  await checkRules(narrowPage, "Merkliste bei 320 px");
  await screenshot(narrowPage, "p5-12-merkliste-320");
  await narrowPage.getByRole("main").getByRole("listitem").getByRole("link").first().click();
  await narrowPage.getByRole("link", { name: "Gekauft – in den Keller" }).waitFor();
  await checkRules(narrowPage, "Gemerkter Wein bei 320 px");
  await narrowPage.getByRole("heading", { name: "Kaufen", exact: true }).scrollIntoViewIfNeeded();
  await screenshot(narrowPage, "p5-13-gemerkt-320");
  await narrowPage.getByRole("link", { name: "Bearbeiten", exact: true }).click();
  await narrowPage.getByRole("button", { name: "Speichern", exact: true }).waitFor();
  await checkRules(narrowPage, "Formular der Merkliste bei 320 px");
  await narrow.close();
}

// =======================================================================================
console.log("Glas aus dem Internet: gemerkter Wein");
{
  await ai.reset();
  const gamaret = {
    producer: "Cave des Alpes", name: "Gamaret Merkprobe", vintage: 2022, country: "Schweiz", region: "Wallis", appellation: null,
    grapes: ["Gamaret"], color: "rot", sparkling: null, sweet: null, oaked: null, info: null,
  };
  await ai.call("/__mode", { answers: { scan: { wines: [gamaret] } } });
  await openList();
  await openScan(page, "Auf die Merkliste");
  await button("Etikett fotografieren").waitFor();
  await photoInput("Etikett fotografieren").setInputFiles(barolo);
  const similar = "Nicht auf Riedels Liste. Am ähnlichsten: Syrah Alte Welt";
  check("Nach dem Scan steht das Glas im kurzen Formular, mit Quelle",
    (await shows(cardTitle("Glas").getByText(similar), 30)) && (await cardTitle("Glas").getByRole("link", { name: "example.com" }).isVisible()));
  await checkRules(page, "Formular «Wein merken» mit Glas aus dem Internet");
  await cardTitle("Glas").scrollIntoViewIfNeeded();
  await shot("p5-14-merken-glas-internet");
  await button("Speichern").click();
  await saved().waitFor();
  const wish = await wishNamed("Gamaret Merkprobe");
  check("Gespeichert mit dem Eintrag des Blatts, ohne Text aus dem Internet", wish?.glass === "syrah_shiraz" && wish.glass_source === "ki" && wish.glass_match === "Syrah Alte Welt" && wish.glass_reason === null, JSON.stringify(wish));

  await openList();
  await seen(page.getByRole("checkbox", { name: /Gamaret Merkprobe.*: Gekauft/ })).click();
  await eventually(async () => (await wishNamed("Gamaret Merkprobe")).bought_at !== null);
  await choice("Gekauft").click();
  await seen(page.getByRole("main").getByRole("listitem")).filter({ hasText: "Gamaret Merkprobe" }).getByRole("button", { name: "In den Keller" }).click();
  await button("In den Keller legen").click();
  check("In den Keller gelegt: Das Glas kommt mit, ohne neue Frage",
    (await eventually(async () => (await wines()).some((wine) => wine.name === "Gamaret Merkprobe" && wine.glass === "syrah_shiraz" && wine.glass_match === "Syrah Alte Welt"))) &&
      (await ai.calls("glass")) === 0 && (await ai.calls("glassWeb")) === 1);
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
setAiCalls(userId, 0);
await ai.reset();
await browser.close();
summary();
