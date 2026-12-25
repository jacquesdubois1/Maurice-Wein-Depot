// Smartphone zuerst: die App auf Samsung-Geräteprofilen, hoch und quer, mit dem Finger bedient.
// Geprüft wird, was ein Handy von einer Website am Computer unterscheidet: Platz, Daumen,
// Bildschirmtastatur, Querformat, Dunkelmodus.
//
// Zwei Konten: das leere (TEST_EMAIL) für Anmeldung, Rahmen und leere Zustände, und das mit
// den Beispielweinen aus «npm run seed» (SEED_EMAIL) für Keller, Wein und Formular. Am
// Bestand der Beispielweine ändert der Lauf nichts.
import { inflateSync } from "node:zlib";

import {
  byHand,
  openScan,
  BASE,
  EMAIL,
  EMPTY_CELLAR,
  PASSWORD,
  SHOTS,
  answer,
  cellarReady,
  check,
  checkRules,
  checkServerLog,
  deviceProfile,
  launchBrowser,
  login,
  px,
  screenshot,
  summary,
  themeColors,
} from "./lib.mjs";

// Kleines, übliches und grosses Samsung (Breite 320 / 360 / 480 px).
const PHONES = ["Galaxy S9+", "Galaxy S24", "Galaxy A55"];
const SHOT_PHONE = "Galaxy S24";
// Wort in der Leiste und Titel der Seite
const TABS = [["Merkliste", "Merkliste"], ["Keller", "Keller"], ["Gläser", "Glas-Finder"], ["Mehr", "Einstellungen"]];

const CELLAR_EMAIL = process.env.SEED_EMAIL ?? "keller@example.com";
const CELLAR_PASSWORD = process.env.SEED_PASSWORD ?? "nur-lokal-zum-testen";
// Der Wein aus den Beispieldaten, an dem Detail und Formular geprüft werden: liegt an beiden Orten.
const WINE = { producer: "Château Lynch-Bages", title: "Pauillac 2015", place: "Uetikon", bottles: 4 };
const DRAFT_KEY = "maurice-wein-depot:entwurf:wein-neu";

const browser = await launchBrowser();

/** Masse von Kopfzeile und Tab-Leiste, wie sie gerade auf dem Bildschirm stehen. */
const chrome = (page) =>
  page.evaluate(() => {
    const header = document.querySelector("header");
    const nav = document.querySelector("nav");
    const labels = [...nav.querySelectorAll("a:not([data-scan]) span")];
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      headerPosition: getComputedStyle(header).position,
      headerHeight: Math.round(header.getBoundingClientRect().height),
      navBottom: Math.round(nav.getBoundingClientRect().bottom),
      navHeight: Math.round(nav.getBoundingClientRect().height),
      oneLine: labels.every((label) => label.getClientRects().length === 1),
      tabHeights: [...nav.querySelectorAll("a:not([data-scan])")].map((a) => Math.round(a.getBoundingClientRect().height)),
      headerColor: getComputedStyle(header).backgroundColor,
      navColor: getComputedStyle(nav).backgroundColor,
      activeTabColors: [...nav.querySelectorAll('a[aria-current="page"]')].map((a) => getComputedStyle(a).color),
      // Nicht nur die Farbe: Der aktive Tab ist kräftiger gesetzt und sein Symbol getönt.
      tabWeights: [...nav.querySelectorAll("a:not([data-scan])")].map((a) => `${a.getAttribute("aria-current") ? "aktiv" : "andere"} ${getComputedStyle(a).fontWeight}`),
      tintedIcons: [...nav.querySelectorAll("a:not([data-scan])")].filter((a) => a.querySelector("svg [fill-opacity]")).map((a) => a.getAttribute("aria-current") ?? "kein"),
    };
  });

const shot = screenshot;

// Zeichnung über einem leeren Zustand (Flasche im Keller).
// Next behält verlassene Seiten unsichtbar im Dokument: Gesucht wird nur, was zu sehen ist.
const drawing = (page) =>
  page.evaluate(() => {
    const svg = [...document.querySelectorAll("main section svg")].find((el) => el.getClientRects().length > 0);
    if (!svg) return null;
    const card = svg.closest("section").getBoundingClientRect();
    const box = svg.getBoundingClientRect();
    const title = svg.closest("section").querySelector("h2").getBoundingClientRect();
    return {
      width: Math.round(box.width),
      height: Math.round(box.height),
      insideCard: box.width > 0 && box.left >= card.left && box.right <= card.right,
      titleInView: title.bottom <= document.querySelector("nav").getBoundingClientRect().top,
    };
  });

// --- Helfer für den Keller mit Weinen ---------------------------------------------------------
const seen = (locator) => locator.filter({ visible: true });
// Ohne «Jetzt trinkreif»: Dort stehen Weine, die weiter unten nochmals kommen.
const cellarCards = (page) => page.locator("main section:not([data-ready]) li").getByRole("link");
const cellarHeadline = async (page) =>
  (await page.getByRole("status").filter({ hasText: /Flaschen?( in \S+)? · \d+ Weine?/ }).textContent())
    .replace(/\s+/g, " ")
    .trim();
const bottlesIn = (count, place) => `${count === 1 ? "1 Flasche" : `${count} Flaschen`} in ${place}`;

/** Wartet, bis die Bedingung stimmt (höchstens einige Sekunden), und gibt zurück, ob sie stimmt. */
async function eventually(test, seconds = 5) {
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
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/**
 * Wo ein Element steht, gemessen am freien Bereich zwischen Kopfzeile und Tab-Leiste.
 * `free` heisst: ganz zu sehen, von nichts Festem verdeckt.
 */
const position = (locator) =>
  locator.evaluate((el) => {
    const header = document.querySelector("header");
    const nav = document.querySelector("nav");
    const freeTop = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
    const freeBottom = nav.getBoundingClientRect().top;
    const box = el.getBoundingClientRect();
    return {
      top: Math.round(box.top),
      bottom: Math.round(box.bottom),
      left: Math.round(box.left),
      right: Math.round(box.right),
      height: Math.round(box.height),
      freeTop: Math.round(freeTop),
      freeBottom: Math.round(freeBottom),
      free: box.height > 0 && box.top >= freeTop - 0.5 && box.bottom <= freeBottom + 0.5,
    };
  });
const isFree = async (locator) => (await position(locator)).free;
const scrollToEnd = (page) =>
  page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));

// Adresse der Wein-Seite, für die Messung im langsamen Netz am Ende
let wineUrl = null;

/**
 * Keller mit Weinen, ein Wein und die beiden Formulare auf einem Gerät. Gespeichert wird
 * nichts: Entnommenes kommt mit «Rückgängig» zurück, Formulare werden abgebrochen.
 */
async function cellarWithWines(profile, title, turned, takeShots) {
  const context = await browser.newContext({ ...profile, storageState: cellarSession });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  const complaints = [];
  page.on("pageerror", (error) => complaints.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") complaints.push(message.text());
  });
  const snap = async (name) => {
    if (takeShots) await shot(page, `samsung-s24-${turned ? "quer-" : ""}${name}`);
  };
  const button = (name) => page.getByRole("button", { name, exact: true });
  const link = (name) => page.getByRole("link", { name, exact: true });
  const field = (label) => seen(page.getByLabel(label, { exact: true }));
  const heading = (name) => page.getByRole("heading", { level: 1, name });
  // Eine Buchung ist erst fertig, wenn der Server geantwortet hat.
  const booked = async (tap) => {
    const answer = page.waitForResponse((response) => response.request().method() === "POST");
    await tap();
    await (await answer).finished();
  };

  try {
    // --- Keller ---
    await page.goto(`${BASE}/`);
    await cellarReady(page);
    const before = await cellarHeadline(page);
    await checkRules(page, `${title} · Keller mit Weinen`);
    await snap("keller-weine");

    const add = link("Scan");
    const scan = async () => {
      const box = await add.boundingBox();
      const bar = await page.locator("nav").boundingBox();
      return { middle: Math.round(box.x + box.width / 2 - bar.x - bar.width / 2), top: Math.round(box.y), bottom: Math.round(box.y + box.height), height: box.height, width: box.width, barTop: Math.round(bar.y) };
    };
    const addBox = await scan();
    check(
      `${title} · Scan-Knopf: in der Tab-Leiste ungefähr in der Mitte, gross genug, ragt wenig hinaus`,
      Math.abs(addBox.middle) <= 40 && addBox.height >= px(48) - 0.5 && addBox.width >= px(48) && addBox.barTop - addBox.top <= 16 && addBox.bottom <= profile.viewport.height,
      JSON.stringify(addBox),
    );
    await scrollToEnd(page);
    const lastCard = await position(cellarCards(page).last());
    const addAtEnd = await scan();
    check(
      `${title} · Der Scan-Knopf bleibt beim Rollen stehen, die letzte Karte kommt an ihm vorbei`,
      addAtEnd.bottom === addBox.bottom && lastCard.bottom <= addAtEnd.top,
      `Karte bis ${lastCard.bottom}, Knopf ab ${addAtEnd.top}`,
    );
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));

    const search = await field("Suche").evaluate((input) => {
      const style = getComputedStyle(input);
      const pen = document.createElement("canvas").getContext("2d");
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      return {
        placeholder: input.placeholder,
        text: Math.ceil(pen.measureText(input.placeholder).width),
        // Platz für den Text: Breite ohne Rand und Innenabstand. (clientWidth taugt hier
        // nicht – Chrome zählt bei Textfeldern den Innenabstand nicht mit.)
        room: Math.floor(
          input.getBoundingClientRect().width -
            parseFloat(style.borderLeftWidth) -
            parseFloat(style.borderRightWidth) -
            parseFloat(style.paddingLeft) -
            parseFloat(style.paddingRight),
        ),
        type: input.type,
        enter: input.enterKeyHint,
        caps: input.getAttribute("autocapitalize"),
        correct: input.getAttribute("autocorrect"),
      };
    });
    check(
      `${title} · Suche: Der Beispieltext «${search.placeholder}» ist ganz zu lesen`,
      search.text > 0 && search.text <= search.room,
      `${search.text} von ${search.room} px`,
    );
    check(
      `${title} · Suche: Tastatur mit «Suchen», ohne Grossschreibung und Korrektur`,
      search.type === "search" && search.enter === "search" && search.caps === "none" && search.correct === "off",
      JSON.stringify(search),
    );

    // --- Filter ---
    const white = seen(page.getByRole("button", { name: /^Weiss / }));
    await white.tap();
    check(`${title} · Ein Tipp auf «Weiss» filtert`, await eventually(async () => (await cellarHeadline(page)) !== before && (await white.getAttribute("aria-pressed")) === "true"), await cellarHeadline(page));
    await checkRules(page, `${title} · Keller mit einem Tipp gefiltert`);
    await snap("keller-schnellfilter");
    await white.tap();
    check(`${title} · Der zweite Tipp löst den Filter`, await eventually(async () => (await cellarHeadline(page)) === before), await cellarHeadline(page));

    await button("Filter").tap();
    await field("Lagerort").selectOption({ label: "Bern" });
    const narrowed = await eventually(async () => / in Bern · /.test(await cellarHeadline(page)));
    check(`${title} · Filter «Bern»: Oben steht die Zahl der Flaschen an diesem Ort`, narrowed, await cellarHeadline(page));
    await checkRules(page, `${title} · Keller mit offenem Filter`);
    await snap("keller-filter");
    await button("Suche und Filter zurücksetzen").tap();
    await button("Filter").tap();
    check(`${title} · «Zurücksetzen» zeigt wieder alle Flaschen`, (await cellarHeadline(page)) === before, await cellarHeadline(page));

    // --- Ein Wein ---
    await cellarCards(page).filter({ hasText: WINE.producer }).tap({ position: { x: 32, y: 32 } });
    await heading(WINE.title).waitFor();
    const minus = button(`Eine Flasche in ${WINE.place} entnehmen`);
    await minus.waitFor();
    wineUrl ??= page.url();
    await checkRules(page, `${title} · Wein`);
    await snap("wein");

    const rows = await page.evaluate(() =>
      [...document.querySelectorAll("main li")]
        .filter((li) => li.getClientRects().length > 0 && li.querySelector("button[aria-label$='entnehmen']"))
        .map((li) => {
          const name = li.querySelector("p");
          const box = name.getBoundingClientRect();
          const minus = li.querySelector("button[aria-label$='entnehmen']").getBoundingClientRect();
          const plus = li.querySelector("button[aria-label$='dazulegen']").getBoundingClientRect();
          return {
            name: name.textContent.trim(),
            lines: Math.round(box.height / parseFloat(getComputedStyle(name).lineHeight)),
            beside: Math.abs((box.top + box.bottom) / 2 - (minus.top + minus.bottom) / 2) <= 2,
            buttons: [minus.width, minus.height, plus.width, plus.height].map(Math.round),
          };
        }),
    );
    const size = px(profile.viewport.width >= 360 ? 56 : 48);
    check(
      `${title} · Wein: Jeder Lagerort steht auf einer Zeile neben «−» und «+» (${size} px)`,
      rows.length === 2 && rows.every((row) => row.lines === 1 && row.beside && row.buttons.every((side) => Math.abs(side - size) <= 0.5)),
      JSON.stringify(rows),
    );

    // --- Entnehmen und «Rückgängig» ---
    // Der Hinweis steht unten über der Tab-Leiste. Läge er dort auf der Zeile, die gerade
    // bedient wird, steht er oben. In beiden Lagen: ganz im Bild, flach, die Zeile frei.
    const bar = page.getByRole("status").filter({ hasText: "entnommen" });
    for (const low of [false, true]) {
      // Oben im Bild die erste Zeile; knapp über der Tab-Leiste die letzte (sie kommt am tiefsten).
      const place = low ? "Bern" : WINE.place;
      const where = low ? "Zeile knapp über der Tab-Leiste" : "Zeile oben im Bild";
      const minusHere = button(`Eine Flasche in ${place} entnehmen`);
      const counted = await seen(page.locator(`[aria-label$=" in ${place}"]`)).getAttribute("aria-label");
      const start = Number.parseInt(counted, 10);
      await minusHere.evaluate((el, low) => {
        const header = document.querySelector("header");
        const top = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
        const floor = document.querySelector("nav").getBoundingClientRect().top;
        const box = el.getBoundingClientRect();
        window.scrollBy({ top: low ? box.bottom - (floor - 8) : box.top - (top + 16), behavior: "instant" });
      }, low);
      const before = await position(minusHere);
      if (low && before.bottom <= before.freeBottom - 96) {
        // Hoher Bildschirm, kurze Seite: So tief kommt hier keine Zeile.
        console.log(`  (${title} · «Rückgängig», ${where}: kommt auf diesem Bildschirm nicht vor)`);
        continue;
      }
      await booked(() => minusHere.tap());
      await bar.waitFor();
      await field(bottlesIn(start - 1, place)).waitFor();
      const barBox = await position(bar);
      const rowBox = await position(minusHere);
      const undoBox = await position(button("Rückgängig"));
      const gap = low ? barBox.top - barBox.freeTop : barBox.freeBottom - barBox.bottom;
      check(
        `${title} · «Rückgängig», ${where}: Hinweis ${low ? "oben" : "unten über der Tab-Leiste"}, ganz im Bild`,
        barBox.free &&
          rowBox.free &&
          (low ? barBox.bottom < rowBox.top : barBox.top > rowBox.bottom) &&
          gap >= 8 &&
          gap <= 24 &&
          barBox.left >= 0 &&
          barBox.right <= profile.viewport.width &&
          undoBox.height >= px(48) - 0.5,
        JSON.stringify({ hinweis: barBox, zeile: rowBox }),
      );
      // Was liegt an der Stelle, die eben angetippt wurde?
      const underFinger = await minusHere.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
      });
      check(`${title} · «Rückgängig», ${where}: Unter dem Finger liegt weiter «−»`, underFinger);
      check(`${title} · «Rückgängig», ${where}: Der Hinweis ist flach (höchstens 72 px)`, barBox.height <= 72, `${barBox.height} px`);
      await checkRules(page, `${title} · Wein mit «Rückgängig», ${where}`);
      await snap(low ? "wein-rueckgaengig-oben" : "wein-rueckgaengig");
      await booked(() => button("Rückgängig").tap());
      await field(bottlesIn(start, place)).waitFor();
      check(
        `${title} · «Rückgängig», ${where}: legt die Flasche zurück und verschwindet`,
        await eventually(async () => (await bar.count()) === 0),
      );
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));

    // --- Flaschen verschieben ---
    await button("Flaschen verschieben").tap();
    await field("Von").waitFor();
    await checkRules(page, `${title} · Wein, «Flaschen verschieben»`);
    check(
      `${title} · Verschieben: Zifferntastatur für die Anzahl`,
      (await field("Anzahl Flaschen").getAttribute("inputmode")) === "numeric",
    );
    await snap("wein-verschieben");
    await button("Abbrechen").tap();
    await button("Flaschen verschieben").waitFor();

    // --- Löschen: Die Rückfrage darf nicht hinter der Tab-Leiste verschwinden ---
    await button("Wein löschen").tap();
    await button("Ja, löschen").waitFor();
    const deleteFree = async () => (await isFree(button("Ja, löschen"))) && (await isFree(button("Abbrechen")));
    check(`${title} · Rückfrage beim Löschen: «Ja, löschen» und «Abbrechen» sind ganz zu sehen`, await eventually(deleteFree));
    await checkRules(page, `${title} · Wein mit Rückfrage zum Löschen`);
    await snap("wein-loeschen");
    await answer(button("Abbrechen"), "tap");
    await button("Wein löschen").waitFor();

    // --- Wein bearbeiten ---
    await link("Bearbeiten").tap();
    await heading("Wein bearbeiten").waitFor();
    await field("Jahrgang").waitFor();
    await checkRules(page, `${title} · Wein bearbeiten`);
    await snap("wein-bearbeiten");

    const keys = {
      vintage: await field("Jahrgang").getAttribute("inputmode"),
      count: await field("Anzahl Flaschen").first().getAttribute("inputmode"),
      price: await field("Preis pro Flasche in CHF").getAttribute("inputmode"),
      producer: await field("Produzent").getAttribute("autocapitalize"),
    };
    check(
      `${title} · Formular: Zifferntastatur für Jahrgang und Anzahl, mit Komma für den Preis`,
      keys.vintage === "numeric" && keys.count === "numeric" && keys.price === "decimal" && keys.producer === "words",
      JSON.stringify(keys),
    );
    const smallest = await page.evaluate(() =>
      Math.min(
        ...[...document.querySelectorAll("main input, main select, main textarea")]
          .filter((el) => el.getClientRects().length > 0)
          .map((el) => parseFloat(getComputedStyle(el).fontSize)),
      ),
    );
    check(`${title} · Formular: Schrift in allen Feldern ≥ 16 px (sonst zoomen manche Handys)`, smallest >= 16, `${smallest} px`);

    // «Weiter» auf der Tastatur: Das nächste Feld liegt erst hinter der Tab-Leiste und
    // muss von selbst ganz ins Bild rollen.
    await field("Land").evaluate((el) => {
      const navTop = document.querySelector("nav").getBoundingClientRect().top;
      window.scrollBy({ top: el.getBoundingClientRect().bottom - navTop + 4, behavior: "instant" });
    });
    const hiddenBefore = !(await isFree(field("Region")));
    await field("Land").tap();
    await page.keyboard.press("Enter");
    const moved = await eventually(() => field("Region").evaluate((el) => el === document.activeElement));
    check(
      `${title} · Formular: «Weiter» auf der Tastatur führt ins nächste Feld, und es ist ganz zu sehen`,
      hiddenBefore && moved && (await eventually(() => isFree(field("Region")))),
      `vorher verdeckt: ${hiddenBefore}, angewählt: ${moved}, ${JSON.stringify(await position(field("Region")))}`,
    );

    // Speichern mit einer Lücke: Das Feld mit dem Fehler rollt von ganz unten ins Bild.
    await field("Name des Weins").fill("");
    await scrollToEnd(page);
    await button("Speichern").tap();
    const focused = await eventually(() => field("Name des Weins").evaluate((el) => el === document.activeElement));
    const complaint = seen(page.getByText("Bitte gib den Namen des Weins ein."));
    const label = seen(page.locator("label").filter({ hasText: /^Name des Weins$/ }));
    const errorFree = async () =>
      (await isFree(label)) && (await isFree(field("Name des Weins"))) && (await isFree(complaint));
    check(
      `${title} · Formular: Nach «Speichern» mit Lücke stehen Beschriftung, Feld und Meldung im Bild`,
      focused && (await eventually(errorFree)),
      `angewählt: ${focused}`,
    );

    // Abbrechen nach einer Änderung: Rückfrage, dann zurück zum Wein. Nichts ist gespeichert.
    await button("Abbrechen").tap();
    await button("Ja, verwerfen").waitFor();
    const cancelFree = async () => (await isFree(button("Ja, verwerfen"))) && (await isFree(button("Weiter bearbeiten")));
    check(`${title} · Rückfrage beim Abbrechen: beide Knöpfe sind ganz zu sehen`, await eventually(cancelFree));
    await checkRules(page, `${title} · Wein bearbeiten mit Fehlermeldung und Rückfrage`);
    await answer(button("Ja, verwerfen"), "tap");
    await heading(WINE.title).waitFor();

    // --- Wein erfassen ---
    await link("Zum Keller").tap();
    await cellarReady(page);
    await link("Scan").tap();
    await heading("Scan").waitFor();
    // Der Knopf bleibt stehen und federt nach dem Tipp noch zurück: erst dann messen.
    await page.waitForTimeout(700);
    await checkRules(page, `${title} · Scan: wofür ist das Foto?`);
    await snap("scan-auswahl");
    await openScan(page, "In den Keller", "tap");
    await heading("Wein erfassen").waitFor();
    // Seit Phase 4 beginnt «Wein erfassen» mit dem Foto.
    await button("Etikett fotografieren").waitFor();
    await checkRules(page, `${title} · Wein erfassen: Foto-Schritt`);
    await snap("wein-erfassen-foto");
    await button("Ohne Foto suchen").tap();
    await field("Welcher Wein ist es?").waitFor();
    await checkRules(page, `${title} · Wein erfassen: Suche ohne Foto`);
    await snap("wein-erfassen-suche");
    await answer(button("Selbst ausfüllen"), "tap");
    await field("Name des Weins").waitFor();
    await checkRules(page, `${title} · Wein erfassen`);
    await seen(page.locator("label").filter({ hasText: /^Rot$/ })).tap();
    await button("Anderes Glas wählen").tap();
    await page.getByRole("radio", { name: "Cabernet / Merlot Empfehlung", exact: true }).waitFor();
    await checkRules(page, `${title} · Wein erfassen mit Glas-Auswahl`);
    await snap("wein-erfassen");
    await button("Abbrechen").tap();
    await answer(button("Ja, verwerfen"), "tap");
    await heading("Keller").waitFor();
    await cellarReady(page);
    check(
      `${title} · «Wein erfassen» abgebrochen: zurück im Keller, kein Entwurf bleibt liegen`,
      (await page.evaluate((key) => window.localStorage.getItem(key), DRAFT_KEY)) === null,
    );

    // --- Nichts gespeichert ---
    await page.goto(`${BASE}/`);
    await cellarReady(page);
    const after = await cellarHeadline(page);
    check(
      `${title} · Am Keller hat sich nichts geändert`,
      after === before && (await cellarCards(page).filter({ hasText: WINE.title }).count()) === 1,
      `${before} → ${after}`,
    );
    check(`${title} · Keine Fehler im Browser`, complaints.length === 0, complaints.slice(0, 3).join(" | ").slice(0, 400));
  } catch (error) {
    await shot(page, `fehler-${title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}`).catch(() => {});
    check(`${title} · Keller mit Weinen: Ablauf`, false, String(error).slice(0, 800));
  }
  await context.close();
}

// --- Einmal mit dem Finger anmelden, die Sitzung für alle Geräte weiterverwenden -------------
console.log("— Anmelden per Fingertipp (Galaxy S24) —");
const first = await browser.newContext(await deviceProfile(SHOT_PHONE));
const firstPage = await first.newPage();
await firstPage.goto(`${BASE}/login`);

const head = await firstPage.evaluate(() => ({
  viewport: document.querySelector('meta[name="viewport"]')?.content ?? "",
  colorScheme: document.querySelector('meta[name="color-scheme"]')?.content ?? "",
  themeColor: document.querySelector('meta[name="theme-color"]')?.content ?? "",
  lang: document.documentElement.lang,
}));
check("Seite richtet sich nach der Breite des Handys", head.viewport.includes("width=device-width"), head.viewport);
check(
  "Zoomen mit zwei Fingern ist nicht gesperrt",
  !/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/.test(head.viewport),
  head.viewport,
);
check("Inhalt darf bis unter Statusleiste und Gestenbalken (viewport-fit=cover)", head.viewport.includes("viewport-fit=cover"));
check("Browser-Leiste im Weinrot der App", head.themeColor.toLowerCase() === "#7a1628", head.themeColor);
check("Dunkelmodus des Handys färbt die App nicht um (only light)", head.colorScheme === "only light", head.colorScheme);

const fields = await firstPage.evaluate(() => {
  const email = document.querySelector("#email");
  const password = document.querySelector("#password");
  const button = document.querySelector("button[type=submit]");
  return {
    emailType: email.type,
    emailMode: email.inputMode,
    emailAuto: email.autocomplete,
    emailCaps: email.getAttribute("autocapitalize"),
    passwordAuto: password.autocomplete,
    fieldFont: parseFloat(getComputedStyle(email).fontSize),
    touchAction: getComputedStyle(button).touchAction,
  };
});
check(
  "E-Mail-Feld: Tastatur mit @, keine Grossschreibung, Passwort-Manager kann ausfüllen",
  fields.emailType === "email" && fields.emailMode === "email" && fields.emailAuto === "username" && fields.emailCaps === "none",
  JSON.stringify(fields),
);
check("Passwort-Feld: Passwort-Manager kann ausfüllen", fields.passwordAuto === "current-password", fields.passwordAuto);
check("Schrift in Feldern ≥ 16 px (sonst zoomen manche Handys beim Antippen)", fields.fieldFont >= 16, `${fields.fieldFont}px`);
check("Doppeltes Antippen zoomt nicht (touch-action)", fields.touchAction === "manipulation", fields.touchAction);

await shot(firstPage, "samsung-s24-login");
await firstPage.getByLabel("E-Mail-Adresse").tap();
await firstPage.getByLabel("E-Mail-Adresse").fill(EMAIL);
await firstPage.getByLabel("Passwort", { exact: true }).tap();
await firstPage.getByLabel("Passwort", { exact: true }).fill(PASSWORD);
await firstPage.getByRole("button", { name: "Anmelden" }).tap();
await firstPage.waitForURL(`${BASE}/`, { timeout: 15_000 });
await cellarReady(firstPage);
check("Anmelden nur mit Fingertipps klappt", firstPage.url() === `${BASE}/`);
check(
  `Das Konto ${EMAIL} ist leer (hier werden die leeren Zustände geprüft)`,
  await firstPage.getByRole("heading", { name: EMPTY_CELLAR }).isVisible(),
);
const session = await first.storageState();
await first.close();

// Zweites Konto: der Keller mit den Beispielweinen
const seeded = await browser.newContext(await deviceProfile(SHOT_PHONE));
const seededPage = await seeded.newPage();
await login(seededPage, CELLAR_EMAIL, CELLAR_PASSWORD);
await cellarReady(seededPage);
const hasWines = await cellarCards(seededPage).filter({ hasText: WINE.producer }).isVisible();
check(`Das Konto ${CELLAR_EMAIL} hat die Beispielweine (sonst: npm run seed -- --reset)`, hasWines);
const cellarSession = await seeded.storageState();
await seeded.close();

// --- Jedes Gerät, hoch und quer ------------------------------------------------------------
for (const phone of PHONES) {
  for (const turned of [false, true]) {
    const name = turned ? `${phone} landscape` : phone;
    const profile = await deviceProfile(name);
    const title = `${phone} ${turned ? "quer" : "hoch"} (${profile.viewport.width}×${profile.viewport.height})`;
    console.log(`— ${title} —`);

    // Login-Seite, nicht angemeldet
    const guest = await browser.newContext(profile);
    const guestPage = await guest.newPage();
    await guestPage.goto(`${BASE}/login`);
    await checkRules(guestPage, `${title} · Login`);
    if (!turned) {
      const fits = await guestPage.evaluate(() => {
        const button = document.querySelector("button[type=submit]");
        return button.getBoundingClientRect().bottom <= window.innerHeight;
      });
      check(`${title} · Login passt ohne Rollen auf den Bildschirm`, fits);
    } else {
      const top = await guestPage.evaluate(() => document.querySelector("#email").getBoundingClientRect().top);
      check(`${title} · Login: erstes Feld ist ohne Rollen zu sehen`, top < profile.viewport.height - 56, `${Math.round(top)}px`);
      if (phone === SHOT_PHONE) await shot(guestPage, "samsung-s24-quer-login");
    }

    // Falsches Passwort: Die Meldung macht das Formular länger. Meldung und Knopf müssen
    // trotzdem beide zu sehen sein, ohne dass man selbst rollen muss.
    await guestPage.getByLabel("E-Mail-Adresse").fill(EMAIL);
    await guestPage.getByLabel("Passwort", { exact: true }).fill("falsch");
    await guestPage.getByRole("button", { name: "Anmelden" }).tap();
    await guestPage.getByRole("alert").filter({ hasText: /stimmen nicht/ }).waitFor({ timeout: 10_000 });
    const errorInView = () =>
      guestPage.evaluate(() => {
        const inView = (el) => {
          const box = el.getBoundingClientRect();
          return box.top >= 0 && box.bottom <= window.innerHeight;
        };
        return inView(document.querySelector("[role=alert]")) && inView(document.querySelector("button[type=submit]"));
      });
    for (let tries = 0; tries < 20 && !(await errorInView()); tries++) await guestPage.waitForTimeout(100);
    check(`${title} · Login nach falschem Passwort: Meldung und «Anmelden» sind zu sehen`, await errorInView());
    await checkRules(guestPage, `${title} · Login mit Fehlermeldung`);
    if (phone === PHONES[0] && !turned) await shot(guestPage, "samsung-s9-login-fehler");
    await guest.close();

    // Angemeldet: Rahmen und alle Tabs
    const context = await browser.newContext({ ...profile, storageState: session });
    const page = await context.newPage();
    await page.goto(`${BASE}/`);
    await cellarReady(page);

    const frame = await chrome(page);
    const colors = await themeColors(page);
    check(
      `${title} · Rahmen: Kopf weinrot, Tab-Leiste weiss, nur der aktive Tab weinrot beschriftet`,
      frame.headerColor === colors.brand &&
        frame.navColor === colors.surface &&
        frame.activeTabColors.length === 1 &&
        frame.activeTabColors[0] === colors.action,
      `Band ${frame.headerColor}, Leiste ${frame.navColor}, aktiv ${frame.activeTabColors.join(" / ")}`,
    );
    check(
      `${title} · Aktiver Tab hebt sich nicht nur durch die Farbe ab: kräftigere Schrift, getöntes Symbol`,
      frame.tabWeights.join(",") === "andere 400,aktiv 700,andere 400,andere 400" && frame.tintedIcons.join(",") === "page",
      `${frame.tabWeights.join(", ")} · getönt: ${frame.tintedIcons.join(", ")}`,
    );
    check(`${title} · Tab-Leiste sitzt am unteren Rand`, frame.navBottom === frame.viewport.height, JSON.stringify(frame));
    check(`${title} · alle vier Tab-Wörter einzeilig`, frame.oneLine);
    check(`${title} · jeder Tab mindestens 48 px hoch`, frame.tabHeights.every((h) => h >= px(48) - 0.5), frame.tabHeights.join("/"));
    if (turned) {
      check(`${title} · Kopfzeile rollt weg, Tab-Leiste flach`, frame.headerPosition === "static" && frame.navHeight <= 64, `${frame.headerPosition}, ${frame.navHeight}px`);
      // Wie viel bleibt für den Inhalt? Mindestens zwei Drittel der Höhe.
      check(`${title} · mindestens zwei Drittel der Höhe für den Inhalt`, frame.navHeight <= frame.viewport.height / 3, `${frame.navHeight} von ${frame.viewport.height}px`);
    } else {
      check(`${title} · Kopfzeile bleibt oben stehen`, frame.headerPosition === "sticky", frame.headerPosition);
      const left = frame.viewport.height - frame.headerHeight - frame.navHeight;
      check(`${title} · mindestens drei Viertel der Höhe für den Inhalt`, left >= frame.viewport.height * 0.75, `${left} von ${frame.viewport.height}px`);
    }

    for (const [word, tab] of TABS) {
      await page.locator("nav").getByRole("link", { name: word, exact: true }).tap();
      await page.getByRole("heading", { level: 1, name: tab }).waitFor({ timeout: 15_000 });
      if (tab === "Keller") await cellarReady(page);
      if (tab === "Einstellungen") await page.getByText(EMAIL).waitFor();
      await checkRules(page, `${title} · ${tab}`);
      if (tab === "Glas-Finder") {
        // Ruhig beim Öffnen: ein Hauptknopf, Riedels Liste zugeklappt.
        const photo = await position(seen(page.getByRole("button", { name: "Etikett fotografieren", exact: true })));
        check(`${title} · Glas-Finder: «Etikett fotografieren» ist ohne Rollen zu sehen, die Liste ist zu`,
          photo.free && (await seen(page.locator("main section")).count()) === 0, JSON.stringify(photo));
        const list = seen(page.getByRole("button", { name: "Deine sechs Gläser nachschlagen", exact: true }));
        await list.tap();
        const shelf = seen(page.getByRole("img", { name: /^Deine sechs Gläser/ }));
        await shelf.waitFor();
        const box = await shelf.boundingBox();
        check(`${title} · Glas-Finder: sechs Gläser im Regal passen auf den Bildschirm`,
          (await shelf.locator("g").count()) === 6 && box.x >= 0 && box.x + box.width <= page.viewportSize().width, JSON.stringify(box));
        await checkRules(page, `${title} · Glas-Finder mit offener Liste`);
        await list.tap();
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
      }
      if (tab === "Keller") {
        // Im Hochformat steht auch die Zeile unter der Zeichnung ohne Rollen im Bild.
        const picture = await drawing(page);
        const fits = Boolean(picture) && picture.insideCard && (turned || picture.titleInView);
        check(
          `${title} · Keller: Flasche im Regal passt in die Karte`,
          fits,
          JSON.stringify(picture),
        );
      }
      if (tab === "Keller" && !turned) {
        const text = await position(seen(page.getByText("Sobald du den ersten Wein erfasst, liegt er hier")));
        const add = await position(page.getByRole("link", { name: "Scan", exact: true }));
        check(
          `${title} · Keller: Der Scan-Knopf liegt nicht auf dem leeren Zustand`,
          text.free && text.bottom <= add.top,
          `Text bis ${text.bottom}, Knopf ab ${add.top}`,
        );
      }
      if (phone === SHOT_PHONE) {
        await shot(page, `samsung-s24-${turned ? "quer-" : ""}${tab.toLowerCase()}`);
      }
    }

    // Rückfrage beim Abmelden: darf nicht hinter der Tab-Leiste verschwinden
    await page.getByRole("button", { name: "Abmelden", exact: true }).tap();
    await page.getByText("Wirklich abmelden?").waitFor();
    const cancelIsFree = () =>
      page.evaluate(() => {
        const cancel = [...document.querySelectorAll("button")].find(
          (b) => b.textContent.trim() === "Abbrechen" && b.getClientRects().length > 0,
        );
        const nav = document.querySelector("nav");
        const header = document.querySelector("header");
        const box = cancel.getBoundingClientRect();
        const headerBottom = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
        return box.bottom <= nav.getBoundingClientRect().top && box.top >= headerBottom;
      });
    for (let tries = 0; tries < 20 && !(await cancelIsFree()); tries++) await page.waitForTimeout(100);
    check(`${title} · Rückfrage «Abbrechen» ist ganz zu sehen`, await cancelIsFree());
    await answer(page.getByRole("button", { name: "Abbrechen" }), "tap");

    // --- Bildschirme aus Phase 5 und 6: Formular der Merkliste, Lagerort ändern, Glas-Finder ---
    // Nichts davon wird gespeichert; das Konto bleibt leer.
    const visibleButton = (name) => seen(page.getByRole("button", { name, exact: true }));
    await visibleButton("Uetikon ändern").tap();
    await seen(page.getByLabel("Name des Lagerorts", { exact: true })).waitFor();
    await checkRules(page, `${title} · Einstellungen: Lagerort ändern`);
    if (phone === SHOT_PHONE) await shot(page, `samsung-s24-${turned ? "quer-" : ""}lagerort-aendern`);
    await visibleButton("Abbrechen").tap();

    await page.goto(`${BASE}/glas-finder`);
    await visibleButton("Wein eintippen").tap();
    await seen(page.getByLabel("Welcher Wein?", { exact: true })).fill("Bordeaux");
    await seen(page.getByRole("heading", { name: "Es kommt auf den Wein an" })).waitFor();
    await checkRules(page, `${title} · Glas-Finder mit Treffern`);
    await seen(page.getByLabel("Welcher Wein?", { exact: true })).fill("Humagne Rouge");
    await visibleButton("Ähnlichstes Glas suchen").waitFor();
    await checkRules(page, `${title} · Glas-Finder: nicht auf Riedels Liste`);
    if (phone === SHOT_PHONE) await shot(page, `samsung-s24-${turned ? "quer-" : ""}glas-finder-suche`);

    await page.goto(`${BASE}/merkliste/neu`);
    await visibleButton("Ohne Foto suchen").waitFor();
    await checkRules(page, `${title} · Wein merken: Foto`);
    await byHand(page, "tap");
    await visibleButton("Speichern").waitFor();
    await visibleButton("Weitere Angaben eintragen").tap();
    await seen(page.getByLabel("Region", { exact: true })).waitFor();
    await checkRules(page, `${title} · Wein merken: Formular`);
    if (phone === SHOT_PHONE) await shot(page, `samsung-s24-${turned ? "quer-" : ""}wein-merken`);
    await page.evaluate(() => window.localStorage.removeItem("maurice-wein-depot:entwurf:merken"));
    await context.close();

    if (hasWines) await cellarWithWines(profile, title, turned, phone === SHOT_PHONE);
  }
}
await browser.close();

// --- Dunkelmodus: Chrome kann Seiten eigenmächtig abdunkeln -----------------------------------
console.log("— Handy im Dunkelmodus (Chrome dunkelt Seiten ab) —");
/** Farbe des Bildpunkts links oben in einem PNG, als [r, g, b]. */
function firstPixel(png) {
  const parts = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") parts.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(parts));
  return [raw[1], raw[2], raw[3]];
}
const colorAt = async (page, x, y) =>
  firstPixel(await page.screenshot({ clip: { x, y, width: 1, height: 1 }, scale: "css" }));
const brightness = ([r, g, b]) => Math.round((r + g + b) / 3);

// Startoption, mit der Chromium jede Seite abdunkelt (entspricht der Einstellung
// «Dunkles Design auf Websites anwenden» in Chrome auf dem Handy).
const dark = await launchBrowser({ args: ["--blink-settings=forceDarkModeEnabled=true"] });
const darkContext = await dark.newContext({ ...(await deviceProfile(SHOT_PHONE)), colorScheme: "dark" });
const darkPage = await darkContext.newPage();
// Gegenprobe: Eine weisse Seite wird tatsächlich abgedunkelt – auch mit der Angabe
// color-scheme «light». Erst «only light» verhindert das.
await darkPage.setContent(
  '<html><head><meta name="color-scheme" content="light"></head><body style="margin:0;background:#fff"><p style="color:#000">Gegenprobe</p></body></html>',
);
const control = await colorAt(darkPage, 300, 300);
if (brightness(control) > 128) {
  console.log(`  (nicht prüfbar: dieser Browser dunkelt auch die Gegenprobe nicht ab – ${control.join(",")})`);
} else {
  await darkPage.goto(`${BASE}/login`);
  await darkPage.getByRole("button", { name: "Anmelden" }).waitFor();
  const red = await colorAt(darkPage, 20, 20);
  const paper = await colorAt(darkPage, 8, 700);
  check("Gegenprobe wird abgedunkelt, die App nicht: Kopf bleibt weinrot", red[0] > 100 && red[0] < 150 && red[1] < 45 && red[2] < 60, red.join(","));
  check("Gegenprobe wird abgedunkelt, die App nicht: Grund bleibt hell", brightness(paper) > 230, paper.join(","));
  await shot(darkPage, "samsung-s24-dunkelmodus-login");
}
await dark.close();

// --- Datenmenge und Tempo im Mobilfunknetz ------------------------------------------------------
console.log("— Langsames Mobilfunknetz, gebremster Prozessor —");
const slow = await launchBrowser();

/** Neues Handy (leerer Zwischenspeicher) mit gebremstem Netz und Prozessor. Gibt die Funktion zum Laden zurück. */
async function slowPhone(storageState) {
  const context = await slow.newContext({ ...(await deviceProfile(SHOT_PHONE)), storageState });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  // Etwa «langsames 4G»: 1.6 Mbit/s, 150 ms Verzögerung; Prozessor viermal langsamer.
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  let transferred = 0;
  cdp.on("Network.loadingFinished", (event) => (transferred += event.encodedDataLength));

  /** Lädt eine Adresse und gibt übertragene kB und die Zeit bis zum ersten Bild zurück. */
  return async function load(url) {
    transferred = 0;
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    const firstPaint = await page.evaluate(
      () => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
    );
    return { kB: Math.round(transferred / 1024), firstPaint: firstPaint === null ? null : Math.round(firstPaint) };
  };
}

/** Die Obergrenzen gelten für den leeren Keller wie für den mit Weinen. */
function checkSpeed(what, measured, maxKB, maxMs) {
  check(`${what}: höchstens ${maxKB} kB`, measured.kB <= maxKB, `${measured.kB} kB`);
  check(
    `${what}: erstes Bild nach höchstens ${maxMs / 1000} s`,
    measured.firstPaint !== null && measured.firstPaint <= maxMs,
    `${measured.firstPaint} ms`,
  );
}

const loadEmpty = await slowPhone(session);
checkSpeed("Leerer Keller, erster Aufruf", await loadEmpty(`${BASE}/`), 450, 2500);
checkSpeed("Leerer Keller, jeder weitere Start", await loadEmpty(`${BASE}/`), 100, 1500);
if (hasWines) {
  const loadCellar = await slowPhone(cellarSession);
  checkSpeed("Keller mit Weinen, erster Aufruf", await loadCellar(`${BASE}/`), 450, 2500);
  checkSpeed("Keller mit Weinen, jeder weitere Start", await loadCellar(`${BASE}/`), 100, 1500);
  if (wineUrl) checkSpeed("Seite eines Weins, direkt geöffnet", await loadCellar(wineUrl), 100, 1500);
}
await slow.close();

checkServerLog();
summary();
console.log(`Screenshots: ${SHOTS}`);
