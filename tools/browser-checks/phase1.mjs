// Phase 1 im Handy-Browser: Login, Standard-Lagerorte, Tab-Leiste, Abmelden.
// Das Konto (TEST_EMAIL) muss leer sein: Geprüft wird auch der Keller ohne Wein.
// Aufruf und Voraussetzungen: siehe README.md in diesem Ordner.
import {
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
  launchBrowser,
  phone,
  screenshot,
  sessionCookie,
  sleep,
  summary,
  tapNow,
} from "./lib.mjs";

const browser = await launchBrowser();
const context = await browser.newContext(phone(360));
const page = await context.newPage();
const shot = (name) => screenshot(page, name);

// Unerwartete Fehler sammeln. Die absichtlich falsche Adresse liefert erwartet 404.
const unexpected = [];
page.on("pageerror", (error) => unexpected.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error" && !/Failed to load resource/.test(message.text())) {
    unexpected.push(message.text());
  }
});
page.on("response", (response) => {
  const { pathname } = new URL(response.url());
  if (response.status() >= 400 && pathname !== "/gibt-es-nicht") {
    unexpected.push(`${response.status()} ${pathname}`);
  }
});

console.log("— Ohne Login —");
await page.goto(`${BASE}/`);
check("Startseite leitet ohne Login auf /login um", page.url() === `${BASE}/login`, page.url());
await page.waitForLoadState("networkidle");
check(
  "Login-Seite zeigt nur E-Mail und Passwort",
  (await page.locator("input:not([type=checkbox]):not([type=hidden])").count()) === 2,
);
check("Kein Registrieren-Link", (await page.getByText(/registrier|konto erstellen|sign up/i).count()) === 0);
await checkRules(page, "Login");
await shot("01-login");

const api = await page.request.get(`${BASE}/api/scan`);
check("API ohne Login: 401", api.status() === 401, String(api.status()));

console.log("— Falsches Passwort —");
await page.getByLabel("E-Mail-Adresse").fill(EMAIL);
await page.getByLabel("Passwort", { exact: true }).fill("falsch");
await page.getByRole("button", { name: "Anmelden" }).click();
const alert = page.getByRole("alert").filter({ hasText: /stimmen nicht/ });
await alert.waitFor({ timeout: 10_000 });
check("Verständliche Meldung", (await alert.textContent()).includes("E-Mail-Adresse oder Passwort stimmen nicht"));
check("E-Mail-Adresse bleibt stehen", (await page.getByLabel("E-Mail-Adresse").inputValue()) === EMAIL);
check("Bleibt auf der Login-Seite", page.url() === `${BASE}/login`);
await checkRules(page, "Login mit Fehlermeldung");
await shot("02-login-fehler");

await page.getByLabel("Passwort anzeigen").check();
check(
  "«Passwort anzeigen» macht das Passwort lesbar",
  (await page.getByLabel("Passwort", { exact: true }).getAttribute("type")) === "text",
);
await page.getByLabel("Passwort anzeigen").uncheck();

console.log("— Ohne Netz —");
await page.getByLabel("Passwort", { exact: true }).fill(PASSWORD);
await context.setOffline(true);
await page.getByRole("button", { name: "Anmelden" }).click();
await page.getByRole("alert").filter({ hasText: /Keine Verbindung/ }).waitFor({ timeout: 5_000 });
check(
  "Klartext statt Absturz, Eingaben bleiben stehen",
  (await page.getByLabel("Passwort", { exact: true }).inputValue()) === PASSWORD,
);
await context.setOffline(false);

console.log("— Richtiges Passwort —");
await page.getByRole("button", { name: "Anmelden" }).click();
await page.waitForURL(`${BASE}/`, { timeout: 15_000 });
check("Login führt in den Keller", page.url() === `${BASE}/`);
await cellarReady(page, { timeout: 10_000 });
check("Der Keller ist noch leer und sagt das", await page.getByRole("heading", { name: EMPTY_CELLAR }).isVisible());
check("Tab «Keller» ist aktiv", (await page.locator('nav a[aria-current="page"]').textContent()).trim() === "Keller");
await checkRules(page, "Keller");
await shot("03-keller");

const cookies = (await context.cookies()).filter((cookie) => cookie.name.startsWith("sb-"));
const days = cookies.length
  ? Math.round((Math.max(...cookies.map((cookie) => cookie.expires)) - Date.now() / 1000) / 86_400)
  : 0;
check("Sitzungs-Cookie gilt rund 400 Tage", days >= 399, `${days} Tage`);

console.log("— Tab-Leiste —");
check(
  "Vier Tabs, Merkliste ganz links",
  (await page.locator("nav a span").allTextContents()).join(",") === "Merkliste,Keller,Gläser,Mehr",
);
check("In der Mitte der Scan-Knopf", (await page.locator("nav li").nth(2).getByRole("link", { name: "Scan: Wein erfassen", exact: true }).isVisible()));
for (const [tab, label, route, file] of [
  ["Merkliste", "Merkliste", "/merkliste", "04-merkliste"],
  ["Gläser", "Glas-Finder", "/glas-finder", "05-glas-finder"],
  ["Mehr", "Einstellungen", "/einstellungen", "06-einstellungen"],
]) {
  await page.locator("nav").getByRole("link", { name: tab, exact: true }).click();
  await page.waitForURL(`${BASE}${route}`);
  await page.getByRole("heading", { level: 1, name: label }).waitFor();
  if (route === "/einstellungen") await page.getByText(EMAIL).waitFor();
  check(`Tab «${tab}» öffnet ${route} und ist aktiv`, (await page.locator('nav a[aria-current="page"]').textContent()).trim() === tab);
  if (route === "/einstellungen") {
    await page.getByText("Uetikon").waitFor({ timeout: 10_000 });
    const card = page.locator("section").filter({ has: page.getByRole("heading", { name: "Lagerorte", exact: true }) });
    const places = (await card.getByRole("listitem").locator("p:first-child").allTextContents()).map((text) => text.trim());
    check("Lagerorte «Uetikon» und «Bern» sind angelegt", places.join(",") === "Uetikon,Bern", places.join(", "));
  }
  await checkRules(page, label);
  await shot(file);
}

console.log("— Angemeldet bleiben —");
await page.reload();
await page.getByText(EMAIL).waitFor();
check("Nach Neuladen weiterhin angemeldet", page.url() === `${BASE}/einstellungen`);
await page.goto(`${BASE}/login`);
check("Angemeldet auf /login → direkt in den Keller", page.url() === `${BASE}/`, page.url());
const reopened = await browser.newContext({ ...phone(360), storageState: await context.storageState() });
const reopenedPage = await reopened.newPage();
await reopenedPage.goto(`${BASE}/`);
await cellarReady(reopenedPage);
check("Nach Schliessen und Öffnen des Browsers weiterhin angemeldet", reopenedPage.url() === `${BASE}/`);
await reopened.close();

console.log("— Unbekannte Adresse —");
await page.goto(`${BASE}/gibt-es-nicht`);
check("Deutsche Hinweisseite", await page.getByRole("heading", { name: "Diese Seite gibt es nicht" }).isVisible());
await checkRules(page, "Hinweisseite");

console.log("— Bildschirmbreiten —");
for (const width of [320, 384, 412]) {
  const narrow = await browser.newContext({ ...phone(width), storageState: await context.storageState() });
  const narrowPage = await narrow.newPage();
  for (const route of ["/", "/merkliste", "/glas-finder", "/einstellungen"]) {
    await narrowPage.goto(`${BASE}${route}`);
    if (route === "/") await cellarReady(narrowPage);
    if (route === "/einstellungen") await narrowPage.getByText("Bern").waitFor();
    await checkRules(narrowPage, `${width} px ${route}`);
  }
  const labels = await narrowPage.locator("nav a:not([data-scan])").evaluateAll((links) =>
    links.map((link) => {
      const span = link.querySelector("span");
      const lineHeight = parseFloat(getComputedStyle(span).lineHeight);
      return {
        lines: Math.round(span.getBoundingClientRect().height / lineHeight),
        cut: span.scrollWidth > Math.ceil(span.getBoundingClientRect().width),
      };
    }),
  );
  check(
    `${width} px: Tab-Beschriftungen einzeilig und vollständig`,
    labels.every((label) => label.lines === 1 && !label.cut),
    JSON.stringify(labels),
  );
  await narrow.close();
}

console.log("— Abmelden —");
await page.goto(`${BASE}/einstellungen`);
await page.getByText(EMAIL).waitFor();
await page.getByRole("button", { name: "Abmelden", exact: true }).click();
check("Abmelden fragt zuerst nach", await page.getByText("Wirklich abmelden?").isVisible());
// Die Rückfrage klappt nach unten auf und rollt dann ins Bild.
const cancelIsFree = () =>
  page.evaluate(() => {
    const cancel = [...document.querySelectorAll("button")].find(
      (b) => b.textContent.trim() === "Abbrechen" && b.getClientRects().length > 0,
    );
    const bar = document.querySelector("nav");
    return Boolean(cancel && bar) && cancel.getBoundingClientRect().bottom <= bar.getBoundingClientRect().top;
  });
for (let tries = 0; tries < 20 && !(await cancelIsFree()); tries++) await page.waitForTimeout(100);
check("Rückfrage steht ganz über der Tab-Leiste, «Abbrechen» ist nicht verdeckt", await cancelIsFree());
await checkRules(page, "Rückfrage beim Abmelden");
await shot("07-abmelden-rueckfrage");
await answer(page.getByRole("button", { name: "Abbrechen" }));
check("«Abbrechen» bricht ab", await page.getByRole("button", { name: "Abmelden", exact: true }).isVisible());
// Ein zweiter Tipp gleich nach dem ersten (Doppeltipp) zählt nicht – auch nicht, wenn er
// «Ja, abmelden» trifft, das an der Stelle des Knopfs aufklappen kann.
await page.getByRole("button", { name: "Abmelden", exact: true }).click();
await sleep(0.4);
await tapNow(page, page.getByRole("button", { name: "Ja, abmelden" }));
await sleep(1.2);
check(
  "Ein sofortiger Tipp auf «Ja, abmelden» meldet nicht ab: Die Rückfrage bleibt offen",
  page.url() === `${BASE}/einstellungen` && (await page.getByRole("button", { name: "Ja, abmelden" }).isVisible()),
);
await page.getByRole("button", { name: "Ja, abmelden" }).click();
await page.waitForURL(`${BASE}/login`, { timeout: 15_000 });
check("Abmelden führt auf die Login-Seite", page.url() === `${BASE}/login`);
await page.goto(`${BASE}/`);
check("Danach ist der Keller gesperrt", page.url() === `${BASE}/login`, page.url());
check("Sitzungs-Cookie ist gelöscht", (await sessionCookie(context)) === "");

check("Keine unerwarteten Fehler im Browser", unexpected.length === 0, unexpected.slice(0, 3).join(" | "));
checkServerLog();

await browser.close();
summary();
console.log(`Screenshots: ${SHOTS}`);
