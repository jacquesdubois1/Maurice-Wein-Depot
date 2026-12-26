// Was die KI vom Etikett liest und über den Wein schätzt (SPEC §6) – ohne Oberfläche
// und ohne den Aufruf selbst. Hier steht, wie eine Antwort der KI geprüft wird (ihr wird
// nichts geglaubt) und wie sie ins Formular kommt. Läuft auf dem Server und im Browser.

import { readTaste, tasteText } from "@/lib/taste";
import { namesChampagne, namesRose, normalizeTerm, type WineColor } from "@/lib/glasses";
import {
  AI_FIELDS,
  INFO_FIELDS,
  LIMITS,
  MAX_GRAPES,
  type AiField,
  type WineFormValues,
} from "@/lib/wine-form";

/** KI-Einschätzung zu einem Wein. Was die KI nicht sicher weiss, bleibt leer. */
export type ScannedInfo = {
  description: string | null;
  servingTemp: string | null;
  decant: string | null;
  food: string[];
  /** Geschmacksprofil, siehe lib/taste.ts */
  taste: number[] | null;
  drinkFrom: number | null;
  drinkUntil: number | null;
};

/** Ein Wein, wie ihn die KI vom Foto gelesen hat. */
export type ScannedWine = {
  producer: string | null;
  name: string | null;
  vintage: number | null;
  country: string | null;
  region: string | null;
  appellation: string | null;
  /** Hauptsorte zuerst */
  grapes: string[];
  color: WineColor | null;
  sparkling: boolean | null;
  sweet: boolean | null;
  oaked: boolean | null;
  info: ScannedInfo | null;
};

/** Mehr Weine zeigt die Auswahl «Welchen Wein meinst du?» nicht. */
export const MAX_SCANNED_WINES = 20;

/** So viele Vorschläge zeigt die Suche ohne Foto höchstens. */
export const MAX_FOUND_WINES = 4;

/** Länge dessen, was sich bei der Suche ohne Foto eintippen lässt. */
export const MIN_QUERY_LENGTH = 2;
export const MAX_QUERY_LENGTH = 120;

/** So viele Gerichte nennt die Wein-Info höchstens (SPEC §6: 3–5 Stichworte). */
const MAX_SCANNED_FOOD = 5;

const COLOR_WORDS: Record<string, WineColor> = {
  rot: "rot",
  weiss: "weiss",
  rose: "rose",
};

// --- Antwort der KI prüfen ---------------------------------------------------

function record(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Eine Zeile Text, gekürzt auf die Länge des Felds. Leeres und Platzhalter werden `null`. */
function line(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\s+/g, " ").trim();
  if (cleaned === "" || /^(null|unbekannt|unknown|n\/a|k\.\s?a\.|-|–)$/i.test(cleaned)) return null;
  return cleaned.slice(0, max).trim();
}

function flag(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

function year(value: unknown, min: number, max: number): number | null {
  const number = typeof value === "string" && /^\d{4}$/.test(value.trim()) ? Number(value) : value;
  return typeof number === "number" && Number.isInteger(number) && number >= min && number <= max
    ? number
    : null;
}

function list(value: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(value)) return [];
  const items: string[] = [];
  const seen = new Set<string>();
  for (const entry of value) {
    const item = line(entry, maxLength);
    const key = item ? normalizeTerm(item) : "";
    if (!item || !key || seen.has(key)) continue;
    seen.add(key);
    items.push(item);
    if (items.length === maxItems) break;
  }
  return items;
}

/**
 * Prüft die Wein-Info aus einer Antwort der KI. Ein Trinkfenster gibt es nur mit
 * Jahrgang (SPEC §6); ein Fenster, das vor dem Jahrgang beginnt oder vor seinem Anfang
 * endet, fällt weg. Steht am Ende nichts da, gibt es keine Wein-Info.
 */
export function readInfo(raw: unknown, vintage: number | null): ScannedInfo | null {
  const input = record(raw);
  let drinkFrom = vintage === null ? null : year(input.drink_from, vintage, vintage + 100);
  let drinkUntil = vintage === null ? null : year(input.drink_until, vintage, vintage + 100);
  if (drinkFrom !== null && drinkUntil !== null && drinkFrom > drinkUntil) {
    drinkFrom = null;
    drinkUntil = null;
  }

  // Mehrere Sätze: Zeilenumbrüche der KI werden zu Leerzeichen.
  const description = line(input.description, LIMITS.infoDescription);
  const info: ScannedInfo = {
    description,
    servingTemp: line(input.serving_temp, LIMITS.infoServingTemp),
    decant: line(input.decant, LIMITS.infoDecant),
    food: list(input.food, MAX_SCANNED_FOOD, LIMITS.food),
    taste: readTaste(input.taste),
    drinkFrom,
    drinkUntil,
  };

  const empty =
    info.description === null &&
    info.servingTemp === null &&
    info.decant === null &&
    info.food.length === 0 &&
    info.taste === null &&
    info.drinkFrom === null &&
    info.drinkUntil === null;
  return empty ? null : info;
}

function readWine(raw: unknown, currentYear: number, withInfo: boolean): ScannedWine | null {
  const input = record(raw);
  const vintage = year(input.vintage, 1800, currentYear + 1);
  const color = typeof input.color === "string" ? (COLOR_WORDS[normalizeTerm(input.color)] ?? null) : null;

  // Champagner ist immer Schaumwein und nie rot. Einen Rosé erkennt man am Namen: Auf den
  // meisten Etiketten steht die Farbe sonst nicht.
  const label = [input.name, input.appellation, input.region].filter((part) => typeof part === "string").join(" · ");
  const champagne = namesChampagne(label);
  const champagneColor = color === "rose" || namesRose(label) ? "rose" : "weiss";

  const wine: ScannedWine = {
    producer: line(input.producer, LIMITS.producer),
    name: line(input.name, LIMITS.name),
    vintage,
    country: line(input.country, LIMITS.country),
    region: line(input.region, LIMITS.region),
    appellation: line(input.appellation, LIMITS.appellation),
    grapes: list(input.grapes, MAX_GRAPES, LIMITS.grape),
    color: champagne ? champagneColor : color,
    sparkling: champagne || flag(input.sparkling),
    sweet: flag(input.sweet),
    oaked: flag(input.oaked),
    info: withInfo ? readInfo(input.info, vintage) : null,
  };

  // Ohne Namen, Produzent, Appellation und Rebsorte ist es kein erkannter Wein.
  const recognised =
    wine.name !== null || wine.producer !== null || wine.appellation !== null || wine.grapes.length > 0;
  return recognised ? wine : null;
}

/**
 * Macht aus der Antwort der KI die Liste der erkannten Weine. Stehen mehrere Weine im
 * Bild (Foto einer Weinkarte), gibt es zu keinem eine Wein-Info: Sie wird für den
 * gewählten Wein später ergänzt.
 */
export function readScan(raw: unknown, options: { currentYear: number }): ScannedWine[] {
  const input = record(raw);
  const entries = Array.isArray(input.wines) ? input.wines.slice(0, MAX_SCANNED_WINES) : [];
  const single = entries.length === 1;
  return entries.flatMap((entry) => {
    const wine = readWine(entry, options.currentYear, single);
    return wine ? [wine] : [];
  });
}

/** Steht dieser Jahrgang im eingetippten Text, ganz («2019») oder kurz («19»)? */
function typedYear(query: string, vintage: unknown): boolean {
  const full = String(vintage);
  return /^\d{4}$/.test(full) && new RegExp(`(?<!\\d)(?:${full}|${full.slice(2)})(?!\\d)`).test(query);
}

/**
 * Antwort auf die Suche ohne Foto. Einen Jahrgang gibt es nur, wenn er eingetippt wurde: Einen
 * geratenen würde man leicht übersehen, und an ihm hängen Trinkfenster und Duplikat-Prüfung.
 */
export function readSearch(raw: unknown, options: { query: string; currentYear: number }): ScannedWine[] {
  const input = record(raw);
  const entries = Array.isArray(input.wines) ? input.wines.slice(0, MAX_FOUND_WINES) : [];
  return entries.flatMap((entry) => {
    const found = record(entry);
    const vintage = typedYear(options.query, found.vintage) ? found.vintage : null;
    const wine = readWine({ ...found, vintage }, options.currentYear, true);
    return wine ? [wine] : [];
  });
}

/** «Selbst ausfüllen» nach dem Eintippen: Name und Jahrgang am Schluss kommen ins Formular mit. */
export function typedWine(query: string): { name: string; vintage: string } {
  const cleaned = query.replace(/\s+/g, " ").trim();
  const match = /^(.+?),? ((?:19|20)\d{2})$/.exec(cleaned);
  return { name: (match ? match[1] : cleaned).slice(0, LIMITS.name).trim(), vintage: match ? match[2] : "" };
}

// --- Ins Formular übernehmen -------------------------------------------------

/** Kurzer Name eines erkannten Weins für die Auswahl «Welchen Wein meinst du?». */
export function scannedTitle(wine: ScannedWine): { title: string; detail: string } {
  const name = wine.name ?? wine.appellation ?? wine.grapes[0] ?? wine.producer ?? "Wein ohne Namen";
  const title = wine.vintage ? `${name} ${wine.vintage}` : name;
  const detail = [wine.producer && wine.producer !== name ? wine.producer : null, wine.region ?? wine.country]
    .filter(Boolean)
    .join(" · ");
  return { title, detail };
}

function scannedValues(wine: ScannedWine): Partial<Record<AiField, string | boolean>> {
  const info = wine.info;
  return {
    producer: wine.producer ?? "",
    name: wine.name ?? "",
    vintage: wine.vintage === null ? "" : String(wine.vintage),
    country: wine.country ?? "",
    region: wine.region ?? "",
    appellation: wine.appellation ?? "",
    grapes: wine.grapes.join(", "),
    color: wine.color ?? "",
    sparkling: wine.sparkling === true,
    sweet: wine.sweet === true,
    // Das Kästchen kennt nur «ja» und «unbekannt» (zählt wie «ohne Holz»).
    oaked: wine.oaked === true ? "ja" : "",
    infoDescription: info?.description ?? "",
    infoServingTemp: info?.servingTemp ?? "",
    infoDecant: info?.decant ?? "",
    infoFood: info?.food.join(", ") ?? "",
    infoTaste: tasteText(info?.taste),
    infoDrinkFrom: info?.drinkFrom == null ? "" : String(info.drinkFrom),
    infoDrinkUntil: info?.drinkUntil == null ? "" : String(info.drinkUntil),
  };
}

const isEmpty = (value: unknown) => value === "" || value === false;

/**
 * Trägt einen erkannten Wein ins Formular ein. Die KI füllt nur Felder, die leer sind
 * oder die sie selbst gefüllt hat – was jemand von Hand eingetragen hat, bleibt stehen.
 * Jedes gefüllte Feld ist danach in `aiFields` vermerkt («bitte prüfen»).
 */
export function applyScan(values: WineFormValues, wine: ScannedWine): WineFormValues {
  const scanned = scannedValues(wine);
  const next: WineFormValues = { ...values };
  const marked = new Set<AiField>(values.aiFields);

  // Die Wein-Info gehört zusammen: Sie wird nur als Ganzes übernommen, und nur, wenn im
  // Formular noch keine von Hand steht.
  const infoFree = INFO_FIELDS.every((field) => isEmpty(values[field]) || marked.has(field));
  const hasInfo = wine.info !== null;

  for (const field of AI_FIELDS) {
    const isInfo = (INFO_FIELDS as readonly string[]).includes(field);
    if (isInfo && (!infoFree || !hasInfo)) continue;
    if (!isInfo && !isEmpty(values[field]) && !marked.has(field)) continue;

    const value = scanned[field];
    (next as Record<AiField, unknown>)[field] = value;
    if (isEmpty(value)) marked.delete(field);
    else marked.add(field);
  }

  if (infoFree && hasInfo) next.infoAi = true;
  next.aiFields = AI_FIELDS.filter((field) => marked.has(field));
  return next;
}

// --- Meldungen ---------------------------------------------------------------

/** Warum es keine Angaben der KI gibt. */
export type AiFailure =
  /** Tageslimit erreicht */
  | "limit"
  /** Die KI hat zu lange gebraucht */
  | "timeout"
  /** Kein Netz oder der Dienst antwortet nicht */
  | "unreachable"
  /** Der Dienst hat den Aufruf abgelehnt oder Unbrauchbares geliefert */
  | "failed"
  /** Es ist kein Schlüssel für die KI hinterlegt */
  | "config"
  /** Das Foto fehlt oder ist für die KI zu gross */
  | "photo";

export const AI_FAILURES: readonly AiFailure[] = ["limit", "timeout", "unreachable", "failed", "config", "photo"];

/** Meldungen zum Etikett-Scan: verständlich, und immer mit dem Weg, wie es weitergeht. */
export const SCAN_MESSAGES: Record<AiFailure | "nothing" | "upload", string> = {
  limit:
    "Für heute sind die KI-Abfragen aufgebraucht. Dein Foto ist gespeichert. Bitte fülle die Angaben von Hand aus. Morgen liest die App wieder Etiketten.",
  timeout:
    "Das Lesen des Etiketts hat zu lange gedauert. Dein Foto ist noch da. Du kannst es nochmals versuchen oder die Angaben von Hand ausfüllen.",
  unreachable:
    "Das Etikett konnte nicht gelesen werden, weil die Verbindung fehlt. Dein Foto ist noch da. Du kannst die Angaben von Hand ausfüllen.",
  failed:
    "Das Etikett konnte gerade nicht gelesen werden. Dein Foto ist noch da. Du kannst es nochmals versuchen oder die Angaben von Hand ausfüllen.",
  config:
    "Das Lesen von Etiketten ist noch nicht eingerichtet. Dein Foto ist gespeichert. Bitte fülle die Angaben von Hand aus.",
  photo:
    "Dieses Foto kann die App nicht lesen. Bitte fülle die Angaben von Hand aus oder nimm ein neues Foto auf.",
  nothing:
    "Auf dem Foto war kein Wein zu erkennen. Dein Foto ist noch da. Bitte fülle die Angaben von Hand aus.",
  upload:
    "Das Foto konnte nicht hochgeladen werden. Du kannst es nochmals versuchen oder die Angaben von Hand ausfüllen und das Foto später hinzufügen.",
};

/** Dasselbe für die Suche ohne Foto. Der andere Weg ist «Selbst ausfüllen». */
export const SEARCH_MESSAGES: typeof SCAN_MESSAGES = {
  limit: "Für heute sind die KI-Abfragen aufgebraucht. Morgen sucht die App wieder. Bis dahin kannst du die Angaben selbst ausfüllen.",
  timeout: "Die Suche hat zu lange gedauert. Versuche es nochmals oder fülle die Angaben selbst aus.",
  unreachable: "Der Wein konnte nicht gesucht werden, weil die Verbindung fehlt. Du kannst die Angaben selbst ausfüllen.",
  failed: "Der Wein konnte gerade nicht gesucht werden. Versuche es nochmals oder fülle die Angaben selbst aus.",
  config: "Die Suche ist noch nicht eingerichtet. Du kannst die Angaben selbst ausfüllen.",
  photo: "Der Wein konnte gerade nicht gesucht werden. Versuche es nochmals oder fülle die Angaben selbst aus.",
  upload: "Der Wein konnte gerade nicht gesucht werden. Versuche es nochmals oder fülle die Angaben selbst aus.",
  nothing: "Dazu wurde kein Wein gefunden. Schreibe den Produzenten oder die Region dazu, oder fülle die Angaben selbst aus.",
};

/** Dasselbe für den Glas-Finder: Dort wird nichts gespeichert, der andere Weg ist das Eintippen. */
export const FINDER_SCAN_MESSAGES: typeof SCAN_MESSAGES = {
  limit: "Für heute sind die KI-Abfragen aufgebraucht. Morgen liest die App wieder Etiketten. Bis dahin kannst du den Wein eintippen.",
  timeout: "Das Lesen des Etiketts hat zu lange gedauert. Versuche es nochmals oder tippe den Wein ein.",
  unreachable: "Das Etikett konnte nicht gelesen werden, weil die Verbindung fehlt. Du kannst den Wein eintippen.",
  failed: "Das Etikett konnte gerade nicht gelesen werden. Versuche es nochmals oder tippe den Wein ein.",
  config: "Das Lesen von Etiketten ist noch nicht eingerichtet. Du kannst den Wein eintippen.",
  photo: "Dieses Foto kann die App nicht lesen. Nimm ein neues Foto auf oder tippe den Wein ein.",
  nothing: "Auf dem Foto war kein Wein zu erkennen. Geh näher ans Etikett oder tippe den Wein ein.",
  upload: "Das Foto konnte nicht hochgeladen werden. Versuche es nochmals oder tippe den Wein ein.",
};

/** Meldungen zu «Wein-Info ergänzen» und «Neu erzeugen». */
export const INFO_MESSAGES: Record<AiFailure | "nothing", string> = {
  limit:
    "Für heute sind die KI-Abfragen aufgebraucht. Morgen geht es wieder. Du kannst die Wein-Info auch von Hand eintragen.",
  timeout: "Das hat zu lange gedauert. Bitte versuche es nochmals.",
  unreachable:
    "Die Wein-Info konnte nicht geholt werden, weil die Verbindung fehlt. Bitte versuche es später nochmals.",
  failed: "Die Wein-Info konnte gerade nicht geholt werden. Bitte versuche es später nochmals.",
  config: "Die KI-Einschätzung ist noch nicht eingerichtet. Du kannst die Wein-Info von Hand eintragen.",
  photo: "Die Wein-Info konnte gerade nicht geholt werden. Bitte versuche es später nochmals.",
  nothing:
    "Zu diesem Wein weiss die KI zu wenig für eine ehrliche Einschätzung. Du kannst die Wein-Info von Hand eintragen.",
};

/** Antwort von `POST /api/scan` und `POST /api/wine-search`. */
export type ScanResponse = { ok: true; wines: ScannedWine[] } | { ok: false; reason: AiFailure };

/** Liest die Antwort von `/api/scan` – auch ihr wird nichts geglaubt. */
export function readScanResponse(raw: unknown, options: { currentYear: number }): ScanResponse {
  const input = record(raw);
  if (input.ok === true) return { ok: true, wines: readScanned(input.wines, options) };
  const reason = AI_FAILURES.find((item) => item === input.reason);
  return { ok: false, reason: reason ?? "failed" };
}

/** Bereits geprüfte Weine nochmals in Form bringen (Antwort des eigenen Servers). */
function readScanned(raw: unknown, options: { currentYear: number }): ScannedWine[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_SCANNED_WINES).flatMap((entry) => {
    const input = record(entry);
    const info = record(input.info);
    const wine = readWine(
      {
        ...input,
        info:
          input.info === null || input.info === undefined
            ? null
            : {
                description: info.description,
                serving_temp: info.servingTemp,
                decant: info.decant,
                food: info.food,
                taste: info.taste,
                drink_from: info.drinkFrom,
                drink_until: info.drinkUntil,
              },
      },
      options.currentYear,
      true,
    );
    return wine ? [wine] : [];
  });
}
