// Das Formular «Wein erfassen» und «Wein bearbeiten» ohne Oberfläche: welche Angaben es
// gibt, wie Eingaben gelesen und geprüft werden und was davon in die Datenbank geht.
// Läuft im Browser (Prüfung beim Antippen von «Speichern», Glas-Empfehlung live) und
// auf dem Server (dieselbe Prüfung nochmals – dem Browser wird nichts geglaubt).

import {
  GLASS_KEYS,
  normalizeTerm,
  type GlassKey,
  type WineColor,
  type WineForGlass,
} from "@/lib/glasses";
import type { Database } from "@/lib/supabase/database.types";
import { formatAmount } from "@/lib/wine-text";

export type SourceType = Database["public"]["Enums"]["source_type"];

/** Im Eichenfass ausgebaut? Leer heisst «weiss ich nicht». */
export type OakChoice = "" | "ja" | "nein";

/** Eine Zeile im Abschnitt «Bestand»: Lagerort, Anzahl und wo genau die Flaschen liegen. */
export type StockRowValues = {
  locationId: string;
  count: string;
  detail: string;
};

/** Stand des Formulars, so wie er in den Feldern steht (alles Getippte als Text). */
export type WineFormValues = {
  producer: string;
  name: string;
  vintage: string;
  country: string;
  region: string;
  appellation: string;
  /** Mit Komma getrennt, die wichtigste Sorte zuerst */
  grapes: string;
  color: WineColor | "";
  sparkling: boolean;
  sweet: boolean;
  oaked: OakChoice;
  sourceType: SourceType;
  purchasedAt: string;
  purchasePrice: string;
  giftFrom: string;
  /** 0 = keine Bewertung */
  rating: number;
  notes: string;
  stock: StockRowValues[];
  /** Leer = Empfehlung übernehmen, sonst das von Hand gewählte Glas */
  glass: GlassKey | "";
  /** Bei einer Wahl von Hand: für alle gleichen Weine merken */
  rememberGlass: boolean;
};

/** Angaben eines Weins, wie sie in der Tabelle `wines` stehen (ohne Glas, Foto und Wein-Info). */
export type WineInput = {
  producer: string | null;
  name: string;
  vintage: number | null;
  country: string | null;
  region: string | null;
  appellation: string | null;
  grapes: string[];
  color: WineColor;
  sparkling: boolean;
  sweet: boolean;
  oaked: boolean | null;
  source_type: SourceType;
  purchased_at: string | null;
  purchase_price: number | null;
  gift_from: string | null;
  rating: number | null;
  notes: string | null;
};

export type StockInput = {
  location_id: string;
  bottle_count: number;
  location_detail: string | null;
};

/**
 * Meldungen zu einzelnen Feldern. Schlüssel: der Name des Felds in `WineFormValues`,
 * `stock` für den Bestand als Ganzes und `stock.<Nummer>` für eine einzelne Zeile.
 */
export type WineFormErrors = Record<string, string>;

export type ParsedWineForm =
  | {
      ok: true;
      wine: WineInput;
      stock: StockInput[];
      glass: GlassKey | "";
      rememberGlass: boolean;
    }
  | { ok: false; errors: WineFormErrors };

export const COLORS: readonly WineColor[] = ["rot", "weiss", "rose"];
export const SOURCE_TYPES: readonly SourceType[] = ["gekauft", "geschenkt"];

/** Höchstlängen der Textfelder in Zeichen. */
export const LIMITS = {
  producer: 200,
  name: 200,
  country: 80,
  region: 120,
  appellation: 120,
  grape: 60,
  purchasedAt: 200,
  giftFrom: 200,
  detail: 200,
  notes: 4000,
} as const;

/** So viele Rebsorten nimmt ein Wein höchstens auf. */
export const MAX_GRAPES = 12;
/** Mehr Flaschen an einem Ort gibt es nicht – grössere Zahlen sind Tippfehler. */
export const MAX_BOTTLES = 9999;
const MAX_PRICE = 999_999.99;

// --- Leeres Formular ----------------------------------------------------------

/** Neuer Wein: eine Flasche am ersten Lagerort, gekauft, sonst alles leer. */
export function emptyWineForm(locationIds: readonly string[]): WineFormValues {
  return {
    producer: "",
    name: "",
    vintage: "",
    country: "",
    region: "",
    appellation: "",
    grapes: "",
    color: "",
    sparkling: false,
    sweet: false,
    oaked: "",
    sourceType: "gekauft",
    purchasedAt: "",
    purchasePrice: "",
    giftFrom: "",
    rating: 0,
    notes: "",
    stock: locationIds.length > 0 ? [{ locationId: locationIds[0], count: "1", detail: "" }] : [],
    glass: "",
    rememberGlass: false,
  };
}

// --- Fremde Daten in die Form des Formulars bringen ---------------------------

function text(value: unknown, max = 10_000): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | "" {
  return allowed.includes(value as T) ? (value as T) : "";
}

/**
 * Macht aus beliebigen Daten einen Formularstand. Gebraucht für alles, was von aussen
 * kommt: den Aufruf aus dem Browser und den Entwurf aus dem Speicher des Handys.
 * Unbekanntes fällt weg, Fehlendes wird leer. Geprüft wird hier noch nichts.
 */
export function coerceWineFormValues(raw: unknown): WineFormValues {
  const input = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const rows = Array.isArray(input.stock) ? input.stock.slice(0, 50) : [];
  const rating = typeof input.rating === "number" ? Math.round(input.rating) : 0;

  return {
    producer: text(input.producer),
    name: text(input.name),
    vintage: text(input.vintage, 20),
    country: text(input.country),
    region: text(input.region),
    appellation: text(input.appellation),
    grapes: text(input.grapes),
    color: oneOf(input.color, COLORS),
    sparkling: input.sparkling === true,
    sweet: input.sweet === true,
    oaked: oneOf(input.oaked, ["ja", "nein"] as const),
    sourceType: oneOf(input.sourceType, SOURCE_TYPES) || "gekauft",
    purchasedAt: text(input.purchasedAt),
    purchasePrice: text(input.purchasePrice, 40),
    giftFrom: text(input.giftFrom),
    rating: rating >= 1 && rating <= 5 ? rating : 0,
    notes: text(input.notes, 20_000),
    stock: rows.map((row) => {
      const item = (typeof row === "object" && row !== null ? row : {}) as Record<string, unknown>;
      return {
        locationId: text(item.locationId, 60),
        count: text(item.count, 20),
        detail: text(item.detail),
      };
    }),
    glass: oneOf(input.glass, GLASS_KEYS),
    rememberGlass: input.rememberGlass === true,
  };
}

// --- Einzelne Eingaben lesen --------------------------------------------------

/** Eine Zeile Text: Ränder weg, mehrfache Leerzeichen zu einem. Leer wird `null`. */
function line(value: string): string | null {
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned === "" ? null : cleaned;
}

/**
 * Rebsorten aus einem Textfeld: getrennt mit Komma, Strichpunkt, Schrägstrich, «+», «&»,
 * «und» oder Zeilenumbruch. Prozentangaben vom Etikett fallen weg («Merlot 60 %»), jede
 * Sorte kommt nur einmal vor. Die Reihenfolge bleibt: Die erste ist die Hauptsorte.
 */
export function parseGrapes(input: string): string[] {
  const grapes: string[] = [];
  const seen = new Set<string>();
  // Zuerst die Prozentangaben: «62,5 %» enthält selbst ein Komma. Sie trennen wie ein
  // Komma, damit auch «60 % Merlot 40 % Cabernet Franc» zwei Sorten ergibt.
  const names = input.replace(/\(?\s*\d+(?:[.,]\d+)?\s*%\s*\)?/g, ",");
  for (const part of names.split(/[,;/+&\n]|\s+und\s+/i)) {
    const grape = part.replace(/\s+/g, " ").trim();
    const key = normalizeTerm(grape);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    grapes.push(grape);
  }
  return grapes;
}

/**
 * Preis in Franken aus einem Textfeld. Versteht «24.50», «24,50», «24.-», «CHF 24.50»
 * und «1'250.00». Leer ergibt `null`, Unlesbares «ungültig».
 */
export function parsePrice(input: string): number | null | "ungültig" {
  let value = input
    .trim()
    .replace(/^(chf|sfr\.?|fr\.?)\s*/i, "")
    .replace(/\s*(chf|sfr\.?|fr\.?|franken)$/i, "")
    .replace(/[\s'’`´]/g, "");
  if (value === "") return null;

  // «24.-» und «24.–» heissen: keine Rappen
  value = value.replace(/[.,][-–—]+$/, "");

  const separator = Math.max(value.lastIndexOf("."), value.lastIndexOf(","));
  const whole = (separator < 0 ? value : value.slice(0, separator)).replace(/[.,]/g, "");
  const cents = separator < 0 ? "" : value.slice(separator + 1);

  if (!/^\d*$/.test(whole) || !/^\d{0,2}$/.test(cents) || whole + cents === "") return "ungültig";

  const amount = Number(`${whole || "0"}.${cents.padEnd(2, "0")}`);
  return amount <= MAX_PRICE ? amount : "ungültig";
}

/** Anzahl Flaschen aus einem Textfeld: ganze Zahl von 0 bis 9999, sonst `null`. */
export function parseCount(input: string): number | null {
  const value = input.trim();
  return /^\d{1,4}$/.test(value) ? Number(value) : null;
}

// --- Das ganze Formular prüfen ------------------------------------------------

const TOO_LONG = (max: number) => `Dieser Text ist zu lang. Platz ist für höchstens ${max} Zeichen.`;

export const FORM_MESSAGES = {
  name: "Bitte gib den Namen des Weins ein.",
  color: "Bitte wähle die Farbe des Weins.",
  vintageFormat: "Bitte gib den Jahrgang als Jahreszahl mit vier Ziffern ein, zum Beispiel 2019.",
  vintageRange: "Dieser Jahrgang kann nicht stimmen. Bitte prüfe die Jahreszahl.",
  grapes: `Das sind zu viele Rebsorten. Platz ist für höchstens ${MAX_GRAPES}.`,
  price: "Bitte gib den Preis als Zahl ein, zum Beispiel 24.50.",
  stockMissing: "Bitte gib an, wo die Flaschen liegen.",
  stockNone: "Bitte gib an, wie viele Flaschen es sind. Mindestens eine.",
  rowLocation: "Bitte wähle einen Lagerort.",
  rowTwice: "Dieser Lagerort kommt zweimal vor. Bitte zähle die Flaschen in einer Zeile zusammen.",
  rowCount: "Bitte gib die Anzahl als ganze Zahl ein, zum Beispiel 6.",
} as const;

/**
 * Liest und prüft das Formular. `mode` «create»: Es muss mindestens eine Flasche geben,
 * sonst wäre der neue Wein sofort «ausgetrunken» und in der Liste nicht zu sehen.
 * `currentYear` begrenzt den Jahrgang (höchstens das kommende Jahr).
 */
export function parseWineForm(
  values: WineFormValues,
  options: { mode: "create" | "edit"; locationIds: readonly string[]; currentYear: number },
): ParsedWineForm {
  const errors: WineFormErrors = {};

  const limited = (field: keyof typeof LIMITS & keyof WineFormValues, value: string | null) => {
    if (value && value.length > LIMITS[field]) errors[field] = TOO_LONG(LIMITS[field]);
    return value;
  };

  const producer = limited("producer", line(values.producer));
  const name = limited("name", line(values.name));
  const country = limited("country", line(values.country));
  const region = limited("region", line(values.region));
  const appellation = limited("appellation", line(values.appellation));
  const notes = limited("notes", values.notes.replace(/\r\n?/g, "\n").trim() || null);

  // Nur die Felder der gewählten Herkunft werden gelesen; die anderen sind ausgeblendet.
  const bought = values.sourceType === "gekauft";
  const purchasedAt = bought ? limited("purchasedAt", line(values.purchasedAt)) : null;
  const giftFrom = bought ? null : limited("giftFrom", line(values.giftFrom));

  if (!name) errors.name = FORM_MESSAGES.name;
  if (!values.color) errors.color = FORM_MESSAGES.color;

  let vintage: number | null = null;
  const vintageText = values.vintage.trim();
  if (vintageText !== "") {
    if (!/^\d{4}$/.test(vintageText)) {
      errors.vintage = FORM_MESSAGES.vintageFormat;
    } else {
      vintage = Number(vintageText);
      if (vintage < 1800 || vintage > options.currentYear + 1) {
        errors.vintage = FORM_MESSAGES.vintageRange;
      }
    }
  }

  const grapes = parseGrapes(values.grapes);
  if (grapes.length > MAX_GRAPES) {
    errors.grapes = FORM_MESSAGES.grapes;
  } else if (grapes.some((grape) => grape.length > LIMITS.grape)) {
    errors.grapes = TOO_LONG(LIMITS.grape);
  }

  let price: number | null = null;
  if (bought) {
    const parsed = parsePrice(values.purchasePrice);
    if (parsed === "ungültig") errors.purchasePrice = FORM_MESSAGES.price;
    else price = parsed;
  }

  const stock: StockInput[] = [];
  const used = new Set<string>();
  values.stock.forEach((row, index) => {
    const count = parseCount(row.count);
    const detail = line(row.detail);
    if (!options.locationIds.includes(row.locationId)) {
      errors[`stock.${index}`] = FORM_MESSAGES.rowLocation;
    } else if (used.has(row.locationId)) {
      errors[`stock.${index}`] = FORM_MESSAGES.rowTwice;
    } else if (count === null) {
      errors[`stock.${index}`] = FORM_MESSAGES.rowCount;
    } else if (detail && detail.length > LIMITS.detail) {
      errors[`stock.${index}`] = TOO_LONG(LIMITS.detail);
    } else {
      stock.push({ location_id: row.locationId, bottle_count: count, location_detail: detail });
    }
    used.add(row.locationId);
  });

  if (options.mode === "create") {
    const rowErrors = Object.keys(errors).some((key) => key.startsWith("stock."));
    if (values.stock.length === 0) {
      errors.stock = FORM_MESSAGES.stockMissing;
    } else if (!rowErrors && stock.reduce((sum, row) => sum + row.bottle_count, 0) < 1) {
      errors.stock = FORM_MESSAGES.stockNone;
    }
  }

  if (Object.keys(errors).length > 0 || !name || !values.color) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    wine: {
      producer,
      name,
      vintage,
      country,
      region,
      appellation,
      grapes,
      color: values.color,
      sparkling: values.sparkling,
      sweet: values.sweet,
      oaked: values.oaked === "" ? null : values.oaked === "ja",
      source_type: values.sourceType,
      purchased_at: purchasedAt,
      purchase_price: price,
      gift_from: giftFrom,
      rating: values.rating >= 1 && values.rating <= 5 ? values.rating : null,
      notes,
    },
    stock,
    glass: values.glass,
    rememberGlass: values.glass !== "" && values.rememberGlass,
  };
}

/**
 * Was die Glas-Empfehlung vom Formular wissen muss – für die Anzeige live beim Tippen.
 * Ohne Farbe gibt es noch keine Empfehlung.
 */
export function glassInputFromForm(values: WineFormValues): WineForGlass | null {
  if (!values.color) return null;
  return {
    name: values.name,
    appellation: values.appellation,
    region: values.region,
    grapes: parseGrapes(values.grapes),
    color: values.color,
    sparkling: values.sparkling,
    sweet: values.sweet,
    oaked: values.oaked === "" ? null : values.oaked === "ja",
    country: values.country,
  };
}

// --- Bearbeiten ---------------------------------------------------------------

/** Bestand eines Weins an einem Ort, wie er beim Öffnen des Formulars war. */
export type StockBaseline = { locationId: string; count: number; detail: string };

/** Änderung an einer Bestandszeile. `bottle_count: null` heisst: Anzahl nicht anfassen. */
export type StockChange = {
  location_id: string;
  bottle_count: number | null;
  location_detail: string | null;
};

type WineForForm = WineInput & { glass: GlassKey; glass_source: Database["public"]["Enums"]["glass_source"] };

/**
 * Füllt das Formular mit einem gespeicherten Wein. Im Abschnitt «Bestand» stehen die Orte,
 * an denen Flaschen liegen oder zu denen etwas notiert ist. Ein von Hand gewähltes Glas
 * bleibt gewählt; alle anderen werden beim Speichern neu berechnet (SPEC §7).
 */
export function wineToFormValues(
  wine: WineForForm,
  stock: readonly StockBaseline[],
): WineFormValues {
  return {
    producer: wine.producer ?? "",
    name: wine.name,
    vintage: wine.vintage === null ? "" : String(wine.vintage),
    country: wine.country ?? "",
    region: wine.region ?? "",
    appellation: wine.appellation ?? "",
    grapes: wine.grapes.join(", "),
    color: wine.color,
    sparkling: wine.sparkling,
    sweet: wine.sweet,
    oaked: wine.oaked === null ? "" : wine.oaked ? "ja" : "nein",
    sourceType: wine.source_type,
    purchasedAt: wine.purchased_at ?? "",
    purchasePrice: wine.purchase_price === null ? "" : formatAmount(wine.purchase_price),
    giftFrom: wine.gift_from ?? "",
    rating: wine.rating ?? 0,
    notes: wine.notes ?? "",
    stock: stock
      .filter((row) => row.count > 0 || row.detail.trim() !== "")
      .map((row) => ({ locationId: row.locationId, count: String(row.count), detail: row.detail })),
    glass: wine.glass_source === "manuell" ? wine.glass : "",
    rememberGlass: false,
  };
}

/** Macht aus beliebigen Daten den Bestand, wie er beim Öffnen des Formulars war. */
export function coerceStockBaseline(raw: unknown): StockBaseline[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 50).flatMap((row) => {
    const item = (typeof row === "object" && row !== null ? row : {}) as Record<string, unknown>;
    const count = typeof item.count === "number" && Number.isInteger(item.count) ? item.count : null;
    if (typeof item.locationId !== "string" || count === null || count < 0) return [];
    return [{ locationId: item.locationId.slice(0, 60), count, detail: text(item.detail) }];
  });
}

/**
 * Was sich am Bestand geändert hat, verglichen mit dem Stand beim Öffnen des Formulars.
 * Eine Anzahl, die niemand angefasst hat, wird nicht mitgeschickt: Wurde inzwischen auf
 * dem anderen Gerät eine Flasche entnommen, bleibt diese Buchung stehen. Eine Zeile, die
 * im Formular entfernt wurde, geht auf 0 Flaschen.
 */
export function stockChanges(
  rows: readonly StockInput[],
  baseline: readonly StockBaseline[],
): StockChange[] {
  const changes: StockChange[] = [];

  for (const row of rows) {
    const before = baseline.find((item) => item.locationId === row.location_id);
    const countChanged = !before || before.count !== row.bottle_count;
    const detailChanged = !before || (line(before.detail) ?? "") !== (row.location_detail ?? "");
    if (!countChanged && !detailChanged) continue;
    changes.push({
      location_id: row.location_id,
      bottle_count: countChanged ? row.bottle_count : null,
      location_detail: row.location_detail,
    });
  }

  for (const before of baseline) {
    if (rows.some((row) => row.location_id === before.locationId)) continue;
    if (before.count === 0 && line(before.detail) === null) continue;
    changes.push({ location_id: before.locationId, bottle_count: 0, location_detail: null });
  }

  return changes;
}

// --- Entwurf (SPEC §8: «Entwurf sichern») -------------------------------------

/** Unter diesem Namen liegt der Entwurf eines neuen Weins im Speicher des Handys. */
export const NEW_WINE_DRAFT_KEY = "maurice-wein-depot:entwurf:wein-neu";

const DRAFT_VERSION = 1;

export type WineDraft = {
  /** Zeitpunkt der letzten Änderung (ISO) */
  savedAt: string;
  values: WineFormValues;
};

export function serializeDraft(values: WineFormValues, savedAt: Date): string {
  return JSON.stringify({ version: DRAFT_VERSION, savedAt: savedAt.toISOString(), values });
}

/**
 * Liest einen Entwurf. Unlesbares oder ein Entwurf aus einer älteren Fassung der App
 * ergibt `null`. Zeilen mit Lagerorten, die es nicht mehr gibt, fallen weg.
 */
export function parseDraft(json: string | null, locationIds: readonly string[]): WineDraft | null {
  if (!json) return null;
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { version, savedAt, values } = data as Record<string, unknown>;
  if (version !== DRAFT_VERSION || typeof savedAt !== "string" || Number.isNaN(Date.parse(savedAt))) {
    return null;
  }
  const coerced = coerceWineFormValues(values);
  const stock = coerced.stock.filter((row) => locationIds.includes(row.locationId));
  return {
    savedAt,
    values: { ...coerced, stock: stock.length > 0 ? stock : emptyWineForm(locationIds).stock },
  };
}

/** Steht in zwei Formularständen dasselbe? */
export function sameFormValues(a: WineFormValues, b: WineFormValues): boolean {
  return JSON.stringify(coerceWineFormValues(a)) === JSON.stringify(coerceWineFormValues(b));
}

/** Wann der Entwurf gesichert wurde, in Worten: «heute um 14:32 Uhr», «gestern um …», «am 12.12. um …». */
export function formatDraftTime(savedAt: string, now: Date): string {
  const saved = new Date(savedAt);
  const two = (value: number) => String(value).padStart(2, "0");
  const time = `${two(saved.getHours())}:${two(saved.getMinutes())} Uhr`;

  const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((startOfDay(now) - startOfDay(saved)) / 86_400_000);

  if (days <= 0) return `heute um ${time}`;
  if (days === 1) return `gestern um ${time}`;
  return `am ${saved.getDate()}.${saved.getMonth() + 1}. um ${time}`;
}
