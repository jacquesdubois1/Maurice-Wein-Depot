// Gemeinsame Helfer für die Prüfläufe im Handy-Browser.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

export const BASE = process.env.BASE_URL ?? "http://localhost:3000";
export const EMAIL = process.env.TEST_EMAIL ?? "test@example.com";
export const PASSWORD = process.env.TEST_PASSWORD ?? "nur-lokal-zum-testen";
export const SHOTS =
  process.env.SHOTS_DIR ?? path.join(os.tmpdir(), "maurice-wein-depot-screenshots");
mkdirSync(SHOTS, { recursive: true });

/** Samsung-Handy im Hochformat, deutsche Schweiz. */
export const phone = (width = 360) => ({
  viewport: { width, height: 760 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "de-CH",
});

// Playwright ist bewusst keine Abhängigkeit des Projekts (siehe README.md hier).
// Gesucht wird dort, wo Node es findet: global installiert oder über NODE_PATH.
let playwrightModule;
async function playwright() {
  if (!playwrightModule) {
    try {
      const resolved = createRequire(import.meta.url).resolve("playwright");
      const loaded = await import(resolved);
      playwrightModule = loaded.default ?? loaded;
    } catch {
      console.error(
        "Playwright wurde nicht gefunden. Siehe tools/browser-checks/README.md.",
      );
      process.exit(2);
    }
  }
  return playwrightModule;
}

export async function launchBrowser(options = {}) {
  return (await playwright()).chromium.launch(options);
}

/**
 * Geräteprofil aus Playwright (Bildschirmgrösse, Pixeldichte, Touch, Kennung des Browsers),
 * z. B. "Galaxy S24" oder "Galaxy S24 landscape". Sprache: Deutsch (Schweiz).
 */
export async function deviceProfile(name) {
  const profile = (await playwright()).devices[name];
  if (!profile) throw new Error(`Playwright kennt das Gerät «${name}» nicht.`);
  return { ...profile, locale: "de-CH" };
}

const results = [];

export function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "  ok  " : "FEHLER"}  ${name}${detail ? `  – ${detail}` : ""}`);
}

export function summary() {
  const failed = results.filter((result) => !result.ok);
  console.log(
    `\n${results.length - failed.length} von ${results.length} Prüfungen bestanden.`,
  );
  if (failed.length > 0) process.exitCode = 1;
}

/** «#7a1628» oder «#fff» so geschrieben, wie der Browser Farben meldet: «rgb(122, 22, 40)». */
function rgb(hex) {
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hex);
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  const parts = short ? short.slice(1).map((digit) => digit + digit) : long?.slice(1);
  return parts ? `rgb(${parts.map((part) => parseInt(part, 16)).join(", ")})` : null;
}

/**
 * Farben der App, gelesen aus der geladenen Seite (Quelle: app/globals.css) – die Prüfungen
 * kennen also keine eigenen Farbwerte. Was sich nicht lesen lässt, ist null.
 */
export async function themeColors(page) {
  const raw = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const read = (name) => root.getPropertyValue(name).trim();
    return {
      brand: read("--color-brand"),
      brandStrong: read("--color-brand-strong"),
      action: read("--color-action"),
      surface: read("--color-surface"),
    };
  });
  return Object.fromEntries(Object.entries(raw).map(([name, value]) => [name, rgb(value)]));
}

/**
 * Die App zeigt in der Vorgabe «Normal» alles auf 15/16 der Masse aus SPEC §9
 * (app/globals.css). Masse in den Prüfläufen damit umrechnen: px(48) = 45.
 */
export const SCALE = 15 / 16;
export const px = (value) => value * SCALE;

/**
 * Vorgaben aus SPEC §9 in der Darstellung «Normal»: Schrift mindestens 16.9 px (18 px in
 * «Gross»), Antippbares mindestens 45 px hoch (48 px in «Gross»), kein Querscrollen. Dazu zwei Regeln der Gestaltung (CLAUDE.md): keine Schrift fetter
 * als 700, und Weinrot heisst im Inhalt (<main>) «antippbar oder gewählt»: Es steht nur auf
 * Knöpfen, Links und Auswahlfeldern – nie als Schmuck, auch nicht in einer Zeichnung. Der Kopf
 * jeder Seite ([data-frame]) gehört zum Rahmen und ist ausgenommen.
 * Gibt die Verstösse als Liste zurück.
 */
export async function audit(page) {
  const { brand, brandStrong, action } = await themeColors(page);
  return page.evaluate(({ brand, brandStrong, action, scale }) => {
    // «Gross» ist in den Einstellungen wählbar; dann gelten die vollen Masse.
    const factor = { gross: 1, klein: 14 / 16 }[document.documentElement.dataset.text] ?? scale;
    const problems = [];
    const visible = (el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return (
        rect.width > 0 &&
        rect.height > 0 &&
        style.visibility !== "hidden" &&
        style.display !== "none"
      );
    };

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const text = node.textContent.trim();
      const el = node.parentElement;
      if (!text || !el || !visible(el)) continue;
      if (el.closest("script, style, noscript, next-route-announcer, nextjs-portal")) continue;
      const style = getComputedStyle(el);
      const size = parseFloat(style.fontSize);
      if (size < 18 * factor - 0.01) problems.push(`Schrift ${size}px: «${text.slice(0, 40)}»`);
      const weight = Number(style.fontWeight);
      if (weight > 700) problems.push(`Schrift zu fett (${weight}): «${text.slice(0, 40)}»`);
    }

    const tappable = "a[href], button, input, select, textarea, [role='button']";
    for (const el of document.querySelectorAll(tappable)) {
      if (!visible(el) || el.closest("nextjs-portal")) continue;
      let rect = el.getBoundingClientRect();
      // Bei Kästchen zählt die ganze beschriftete Zeile als Ziel.
      if (el.matches("input[type=checkbox], input[type=radio]")) {
        const label = el.closest("label");
        if (label) rect = label.getBoundingClientRect();
      }
      if (rect.height < 48 * factor - 0.5) {
        const what = (el.textContent || el.getAttribute("aria-label") || el.getAttribute("name") || "")
          .trim()
          .slice(0, 30);
        problems.push(`nur ${rect.height.toFixed(1)}px hoch: <${el.tagName.toLowerCase()}> «${what}»`);
      }
    }

    const doc = document.documentElement;
    if (doc.scrollWidth > window.innerWidth) {
      problems.push(`breiter als der Bildschirm: ${doc.scrollWidth} > ${window.innerWidth}`);
    }

    if (!brand || !brandStrong || !action) {
      problems.push("Farben der Marke nicht lesbar (--color-brand, --color-brand-strong, --color-action)");
    } else {
      const red = new Set([brand, brandStrong, action]);
      for (const el of document.querySelectorAll("main, main *")) {
        if (!visible(el) || el.matches("[data-frame]") || el.closest("button, [role=radiogroup]") || (el.closest("a") && !el.matches("svg *"))) continue;
        const style = getComputedStyle(el);
        const found = [
          style.color,
          style.backgroundColor,
          style.borderTopColor,
          style.borderRightColor,
          style.borderBottomColor,
          style.borderLeftColor,
          // Zeichnungen: Fläche und Strich
          style.fill,
          style.stroke,
        ].some((color) => red.has(color));
        if (found) {
          const what = el.textContent.trim().slice(0, 30);
          problems.push(`Rot ohne Bedienung im Inhalt: <${el.tagName.toLowerCase()}> «${what}»`);
        }
      }
    }
    return problems;
  }, { brand, brandStrong, action, scale: SCALE });
}

/** Prüft die Vorgaben und meldet das Ergebnis unter dem angegebenen Namen. */
export async function checkRules(page, name) {
  const problems = await audit(page);
  check(
    `${name}: Schrift ≥ 17 px und höchstens 700 fett, Antippbares ≥ 45 px, kein Querscrollen, Rot nur auf Antippbarem`,
    problems.length === 0,
    problems.join(" | "),
  );
}

export async function login(page, email = EMAIL, password = PASSWORD) {
  await page.goto(`${BASE}/login`);
  await page.getByLabel("E-Mail-Adresse").fill(email);
  await page.getByLabel("Passwort", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await page.waitForURL(`${BASE}/`);
}

/** Überschrift des leeren Kellers (components/cellar/cellar.tsx). */
export const EMPTY_CELLAR = "Noch keine Flasche im Keller";

/** Wartet, bis der Keller seine Daten zeigt: den leeren Zustand oder den ersten Wein. */
export async function cellarReady(page, options = {}) {
  await page
    .getByRole("heading", { name: EMPTY_CELLAR })
    .or(page.getByRole("main").getByRole("listitem").first())
    .first()
    .waitFor(options);
}

/** Über den Scan-Knopf zum Foto: zuerst wählen, wofür es ist («In den Keller», «Auf die Merkliste», …). */
export async function openScan(page, goal, how = "click", options) {
  await page.locator("nav").getByRole("link", { name: "Scan", exact: true })[how](options);
  await page.getByRole("main").getByRole("link", { name: new RegExp(`^${goal}`) }).filter({ visible: true })[how](options);
}

/**
 * «Wein erfassen» beginnt seit Phase 4 mit dem Foto. Für alles, was nur das Formular
 * braucht: «Ohne Foto suchen», «Selbst ausfüllen» und warten, bis das Formular dasteht. Liegt ein Entwurf
 * bereit, steht das Formular schon da.
 */
export async function byHand(page, how = "click", options) {
  // Verlassene Seiten bleiben unsichtbar im Dokument: nur nehmen, was zu sehen ist.
  const manual = page.getByRole("button", { name: "Ohne Foto suchen", exact: true }).filter({ visible: true });
  const save = page.getByRole("button", { name: "Speichern", exact: true }).filter({ visible: true });
  await manual.or(save).first().waitFor(options);
  if (await manual.isVisible()) {
    await manual[how](options);
    await answer(page.getByRole("button", { name: "Selbst ausfüllen", exact: true }).filter({ visible: true }), how);
  }
  await save.waitFor(options);
}

/**
 * Auf eine Rückfrage antworten wie ein Mensch: nicht im selben Augenblick. Kurz nach dem
 * Aufklappen zählt ein Tipp auf «Ja, …» oder «Abbrechen» nicht – Schutz vor doppeltem
 * Antippen (components/ui/confirm.tsx).
 */
export async function answer(locator, how = "click") {
  await locator.waitFor();
  await sleep(0.9);
  await locator[how]();
}

/** Tippt sofort auf die Mitte eines Elements – ohne die Wartezeiten, die Playwright sonst einlegt. */
export async function tapNow(page, locator) {
  const box = await locator.boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

/**
 * Wartet, bis die Seite stillsteht. Rückfragen und Formulare rollen weich ins Bild (rund
 * 0.3 s). Ein Screenshot mitten im Rollen zeigt Kopfzeile und Tab-Leiste um einige Pixel
 * verschoben, obwohl sie auf dem Handy fest am Rand stehen – nachgemessen in Phase 3.
 */
export async function settled(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let last = window.scrollY;
        let still = 0;
        const tick = () => {
          still = window.scrollY === last ? still + 1 : 0;
          last = window.scrollY;
          if (still >= 6) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        setTimeout(resolve, 2000);
      }),
  );
}

/** Screenshot nach SHOTS/<name>.png – erst, wenn nichts mehr rollt. */
export async function screenshot(page, name, options = {}) {
  await settled(page);
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`), ...options });
}

export async function sessionCookie(context) {
  const cookies = (await context.cookies()).filter((cookie) => cookie.name.startsWith("sb-"));
  return cookies
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((cookie) => cookie.value)
    .join("");
}

export const sleep = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

/** Zeilen einer Server-Ausgabe, die nach Fehler oder Warnung aussehen. */
export function serverComplaints(output) {
  // «next dev» protokolliert jede Anfrage und jede Server Action samt Argumenten
  // (z. B. {"error":null}) – das sind keine Meldungen.
  const requestLine = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) |^[└├│]/;
  return output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => !requestLine.test(line) && /error|⨯|⚠|warn/i.test(line));
}

/**
 * Manche Fehler stehen nur in der Ausgabe des Servers (z. B. beim Vorab-Rendern), die Seite
 * funktioniert trotzdem. Mit SERVER_LOG=<Datei mit der Ausgabe von «next start»> wird auch
 * das geprüft.
 */
export function checkServerLog() {
  const file = process.env.SERVER_LOG;
  if (!file) {
    console.log("  (Server-Log nicht geprüft – SERVER_LOG ist nicht gesetzt)");
    return;
  }
  const complaints = serverComplaints(readFileSync(file, "utf8"));
  check("Server-Log ohne Fehler und Warnungen", complaints.length === 0, complaints.slice(0, 3).join(" | "));
}
