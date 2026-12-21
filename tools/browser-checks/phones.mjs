// Smartphone zuerst: die App auf Samsung-Geräteprofilen, hoch und quer, mit dem Finger bedient.
// Geprüft wird, was ein Handy von einer Website am Computer unterscheidet: Platz, Daumen,
// Bildschirmtastatur, Querformat, Dunkelmodus.
import { inflateSync } from "node:zlib";
import path from "node:path";

import {
  BASE,
  EMAIL,
  PASSWORD,
  SHOTS,
  check,
  checkRules,
  deviceProfile,
  launchBrowser,
  summary,
  themeColors,
} from "./lib.mjs";

// Kleines, übliches und grosses Samsung (Breite 320 / 360 / 480 px).
const PHONES = ["Galaxy S9+", "Galaxy S24", "Galaxy A55"];
const SHOT_PHONE = "Galaxy S24";
const TABS = ["Keller", "Merkliste", "Glas-Finder", "Einstellungen"];

const browser = await launchBrowser();

/** Masse von Kopfzeile und Tab-Leiste, wie sie gerade auf dem Bildschirm stehen. */
const chrome = (page) =>
  page.evaluate(() => {
    const header = document.querySelector("header");
    const nav = document.querySelector("nav");
    const labels = [...nav.querySelectorAll("a span")];
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      headerPosition: getComputedStyle(header).position,
      headerHeight: Math.round(header.getBoundingClientRect().height),
      navBottom: Math.round(nav.getBoundingClientRect().bottom),
      navHeight: Math.round(nav.getBoundingClientRect().height),
      oneLine: labels.every((label) => label.getClientRects().length === 1),
      tabHeights: [...nav.querySelectorAll("a")].map((a) => Math.round(a.getBoundingClientRect().height)),
      headerColor: getComputedStyle(header).backgroundColor,
      navColor: getComputedStyle(nav).backgroundColor,
      activeTabColors: [...nav.querySelectorAll('a[aria-current="page"]')].map((a) => getComputedStyle(a).color),
    };
  });

const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`) });

// Zeichnung über einem leeren Zustand (Flasche im Keller, Gläser im Glas-Finder)
const drawing = (page) =>
  page.evaluate(() => {
    const svg = document.querySelector("main section svg");
    if (!svg) return null;
    const card = svg.closest("section").getBoundingClientRect();
    const box = svg.getBoundingClientRect();
    const title = svg.closest("section").querySelector("h2").getBoundingClientRect();
    return {
      width: Math.round(box.width),
      height: Math.round(box.height),
      glasses: svg.querySelectorAll("g").length,
      insideCard: box.width > 0 && box.left >= card.left && box.right <= card.right,
      titleInView: title.bottom <= document.querySelector("nav").getBoundingClientRect().top,
    };
  });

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
check("Browser-Leiste im Rot der App", head.themeColor.toLowerCase() === "#d5111d", head.themeColor);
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
await firstPage.getByText("Uetikon").waitFor();
check("Anmelden nur mit Fingertipps klappt", firstPage.url() === `${BASE}/`);
const session = await first.storageState();
await first.close();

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
    await page.getByText("Uetikon").waitFor();

    const frame = await chrome(page);
    const colors = await themeColors(page);
    check(
      `${title} · Rot nur oben: Band rot, Tab-Leiste hell, nur der aktive Tab rot beschriftet`,
      frame.headerColor === colors.brand &&
        frame.navColor === colors.surface &&
        frame.activeTabColors.length === 1 &&
        frame.activeTabColors[0] === colors.brandStrong,
      `Band ${frame.headerColor}, Leiste ${frame.navColor}, aktiv ${frame.activeTabColors.join(" / ")}`,
    );
    check(`${title} · Tab-Leiste sitzt am unteren Rand`, frame.navBottom === frame.viewport.height, JSON.stringify(frame));
    check(`${title} · alle vier Tab-Wörter einzeilig`, frame.oneLine);
    check(`${title} · jeder Tab mindestens 48 px hoch`, frame.tabHeights.every((h) => h >= 48), frame.tabHeights.join("/"));
    if (turned) {
      check(`${title} · Kopfzeile rollt weg, Tab-Leiste flach`, frame.headerPosition === "static" && frame.navHeight <= 64, `${frame.headerPosition}, ${frame.navHeight}px`);
      // Wie viel bleibt für den Inhalt? Mindestens zwei Drittel der Höhe.
      check(`${title} · mindestens zwei Drittel der Höhe für den Inhalt`, frame.navHeight <= frame.viewport.height / 3, `${frame.navHeight} von ${frame.viewport.height}px`);
    } else {
      check(`${title} · Kopfzeile bleibt oben stehen`, frame.headerPosition === "sticky", frame.headerPosition);
      const left = frame.viewport.height - frame.headerHeight - frame.navHeight;
      check(`${title} · mindestens drei Viertel der Höhe für den Inhalt`, left >= frame.viewport.height * 0.75, `${left} von ${frame.viewport.height}px`);
    }

    for (const tab of TABS) {
      await page.locator("nav").getByRole("link", { name: tab }).tap();
      await page.getByRole("heading", { level: 1, name: tab }).waitFor({ timeout: 15_000 });
      if (tab === "Keller") await page.getByText("Uetikon").waitFor();
      if (tab === "Einstellungen") await page.getByText(EMAIL).waitFor();
      await checkRules(page, `${title} · ${tab}`);
      if (tab === "Keller" || tab === "Glas-Finder") {
        // Im Hochformat steht auch die Zeile unter der Zeichnung ohne Rollen im Bild.
        const picture = await drawing(page);
        const fits = Boolean(picture) && picture.insideCard && (turned || picture.titleInView);
        check(
          tab === "Keller"
            ? `${title} · Keller: Flasche im Regal passt in die Karte`
            : `${title} · Glas-Finder: sechs Gläser im Regal, passen in die Karte`,
          fits && (tab === "Keller" || picture.glasses === 6),
          JSON.stringify(picture),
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
        const cancel = [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Abbrechen");
        const nav = document.querySelector("nav");
        const header = document.querySelector("header");
        const box = cancel.getBoundingClientRect();
        const headerBottom = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
        return box.bottom <= nav.getBoundingClientRect().top && box.top >= headerBottom;
      });
    for (let tries = 0; tries < 20 && !(await cancelIsFree()); tries++) await page.waitForTimeout(100);
    check(`${title} · Rückfrage «Abbrechen» ist ganz zu sehen`, await cancelIsFree());
    await page.getByRole("button", { name: "Abbrechen" }).tap();
    await context.close();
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
  check("Gegenprobe wird abgedunkelt, die App nicht: Kopf bleibt rot", red[0] > 180 && red[1] < 60 && red[2] < 70, red.join(","));
  check("Gegenprobe wird abgedunkelt, die App nicht: Grund bleibt hell", brightness(paper) > 230, paper.join(","));
  await shot(darkPage, "samsung-s24-dunkelmodus-login");
}
await dark.close();

// --- Datenmenge und Tempo im Mobilfunknetz ------------------------------------------------------
console.log("— Langsames Mobilfunknetz, gebremster Prozessor —");
const slow = await launchBrowser();
const slowContext = await slow.newContext({ ...(await deviceProfile(SHOT_PHONE)), storageState: session });
const slowPage = await slowContext.newPage();
const cdp = await slowContext.newCDPSession(slowPage);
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
async function load(url) {
  transferred = 0;
  await slowPage.goto(url);
  await slowPage.waitForLoadState("networkidle");
  const firstPaint = await slowPage.evaluate(
    () => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
  );
  return { kB: Math.round(transferred / 1024), firstPaint: firstPaint === null ? null : Math.round(firstPaint) };
}

const firstVisit = await load(`${BASE}/`);
check("Erster Aufruf: höchstens 450 kB", firstVisit.kB <= 450, `${firstVisit.kB} kB`);
check("Erster Aufruf: erstes Bild nach höchstens 2.5 s", firstVisit.firstPaint !== null && firstVisit.firstPaint <= 2500, `${firstVisit.firstPaint} ms`);
const nextStart = await load(`${BASE}/`);
check("Jeder weitere Start: höchstens 100 kB", nextStart.kB <= 100, `${nextStart.kB} kB`);
check("Jeder weitere Start: erstes Bild nach höchstens 1.5 s", nextStart.firstPaint !== null && nextStart.firstPaint <= 1500, `${nextStart.firstPaint} ms`);
await slow.close();

summary();
console.log(`Screenshots: ${SHOTS}`);
