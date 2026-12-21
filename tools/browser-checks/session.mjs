// Bleibt man angemeldet – auch auf zwei Geräten mit demselben Konto?
// Voraussetzung: lokale Umgebung mit kurzer Token-Laufzeit, siehe README.md hier:
//   JWT_EXP=120 tools/local-supabase/start.sh   (vorher stop.sh)
// Ein Token gilt dann 120 s; ab 90 s Restlaufzeit muss proxy.ts es erneuern.
// Dauert rund zweieinhalb Minuten.
import {
  BASE,
  EMAIL,
  check,
  launchBrowser,
  login,
  phone,
  sessionCookie,
  sleep,
  summary,
} from "./lib.mjs";

const browser = await launchBrowser();
const first = await browser.newContext(phone());
const second = await browser.newContext(phone());
const firstPage = await first.newPage();
const secondPage = await second.newPage();

await login(firstPage);
await login(secondPage);
await firstPage.getByText("Uetikon").waitFor();
await secondPage.getByText("Uetikon").waitFor();
let token = await sessionCookie(first);
check("Zwei Geräte sind mit demselben Konto angemeldet", token !== "" && token !== (await sessionCookie(second)));

console.log("  … 40 s warten (Token läuft ab)");
await sleep(40);
await firstPage.reload();
await firstPage.getByText("Uetikon").waitFor({ timeout: 15_000 });
check("Gerät 1: Token im Hintergrund erneuert, Seite lädt normal", (await sessionCookie(first)) !== token);
token = await sessionCookie(first);

console.log("  … 40 s warten");
await sleep(40);
await firstPage.goto(`${BASE}/einstellungen`);
await firstPage.getByText(EMAIL).waitFor({ timeout: 15_000 });
check("Gerät 1: zweite Erneuerung mit dem neuen Token klappt", (await sessionCookie(first)) !== token);
token = await sessionCookie(first);

console.log("  … Gerät 2 meldet sich ab");
await secondPage.goto(`${BASE}/einstellungen`);
await secondPage.getByText(EMAIL).waitFor({ timeout: 15_000 });
await secondPage.getByRole("button", { name: "Abmelden", exact: true }).click();
await secondPage.getByRole("button", { name: "Ja, abmelden" }).click();
await secondPage.waitForURL(`${BASE}/login`, { timeout: 15_000 });
check("Gerät 2 ist abgemeldet", secondPage.url() === `${BASE}/login`);

console.log("  … 40 s warten");
await sleep(40);
await firstPage.goto(`${BASE}/`);
await firstPage.getByText("Uetikon").waitFor({ timeout: 15_000 });
check(
  "Gerät 1 bleibt angemeldet, obwohl Gerät 2 sich abgemeldet hat",
  firstPage.url() === `${BASE}/` && (await sessionCookie(first)) !== token,
);
await secondPage.goto(`${BASE}/`);
check("Gerät 2 bleibt abgemeldet", secondPage.url() === `${BASE}/login`);

await browser.close();
summary();
