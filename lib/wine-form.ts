// Das Formular «Wein erfassen» und «Wein bearbeiten» ohne Oberfläche – und dasselbe in
// kurz für die Merkliste («Wein merken», siehe lib/wish.ts): welche Angaben es
// gibt, wie Eingaben gelesen und geprüft werden und was davon in die Datenbank geht.
// Läuft im Browser (Prüfung beim Antippen von «Speichern», Glas-Empfehlung live) und
// auf dem Server (dieselbe Prüfung nochmals – dem Browser wird nichts geglaubt).

import { parseTaste, tasteText } from "@/lib/taste";
import {
  GLASS_KEYS,
  normalizeTerm,
  type GlassKey,
  type WineColor,
  type WineForGlass,
} from "@/lib/glasses";
import type { Database } from "@/lib/supabase/database.types";
import { normalizeShopUrl } from "@/lib/buy-links";
import { formatAmount } from "@/lib/wine-text";

export type SourceType = Database["public"]["Enums"]["source_type"];
export type InfoSource = Database["public"]["Enums"]["info_source"];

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
  /** Nur Merkliste: eigener Shop-Link. Dort stehen «wo entdeckt» und «Preis gesehen» in `purchasedAt` und `purchasePrice`. */
  buyUrl: string;
  /** 0 = keine Bewertung */
  rating: number;
  notes: string;
  stock: StockRowValues[];
  /** Leer = Empfehlung übernehmen, sonst das von Hand gewählte Glas */
  glass: GlassKey | "";
  /** Bei einer Wahl von Hand: für alle gleichen Weine merken */
  rememberGlass: boolean;
  /** Pfad des Etikett-Fotos im Bucket, leer = kein Foto */
  photoPath: string;
  // --- Wein-Info (SPEC §6): von der KI geschätzt, jedes Feld von Hand änderbar ---
  infoDescription: string;
  infoServingTemp: string;
  infoDecant: string;
  /** Passende Gerichte, mit Komma getrennt */
  infoFood: string;
  /** Geschmacksprofil der KI als Text, siehe lib/taste.ts */
  infoTaste: string;
  infoDrinkFrom: string;
  infoDrinkUntil: string;
  /** Die Wein-Info steht noch so da, wie die KI sie geschrieben hat */
  infoAi: boolean;
  /** Felder, die die KI gefüllt hat und die seither niemand geändert hat («bitte prüfen») */
  aiFields: AiField[];
};

/** Die Felder der Wein-Info. */
export const INFO_FIELDS = [
  "infoDescription",
  "infoServingTemp",
  "infoDecant",
  "infoFood",
  "infoTaste",
  "infoDrinkFrom",
  "infoDrinkUntil",
] as const;

export type InfoField = (typeof INFO_FIELDS)[number];

/** Felder, die der Etikett-Scan füllen kann. */
export const AI_FIELDS = [
  "producer",
  "name",
  "vintage",
  "country",
  "region",
  "appellation",
  "grapes",
  "color",
  "sparkling",
  "sweet",
  "oaked",
  ...INFO_FIELDS,
] as const;

export type AiField = (typeof AI_FIELDS)[number];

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

/** Die Wein-Info, wie sie in der Tabelle `wines` steht. */
export type WineInfoInput = {
  info_description: string | null;
  info_serving_temp: string | null;
  info_decant: string | null;
  info_food: string[];
  info_taste: number[] | null;
  info_drink_from: number | null;
  info_drink_until: number | null;
  /** `null`: Es gibt keine Wein-Info */
  info_source: InfoSource | null;
};

/**
 * Meldungen zu einzelnen Feldern. Schlüssel: der Name des Felds in `WineFormValues`,
 * `stock` für den Bestand als Ganzes und `stock.<Nummer>` für eine einzelne Zeile.
 */
export type WineFormErrors = Record<string, string>;

/** Was das Formular der Merkliste ergibt: Die Farbe darf fehlen, Bestand gibt es keinen. */
export type WishInput = Omit<WineInput, "color" | "source_type" | "purchased_at" | "purchase_price" | "gift_from"> & {
  color: WineColor | null;
  seen_at: string | null;
  price_seen: number | null;
  buy_url: string | null;
};

export type ParsedWishForm =
  | { ok: true; wish: WishInput; info: WineInfoInput; photoPath: string | null }
  | { ok: false; errors: WineFormErrors };

export type ParsedWineForm =
  | {
      ok: true;
      wine: WineInput;
      stock: StockInput[];
      glass: GlassKey | "";
      rememberGlass: boolean;
      info: WineInfoInput;
      /** Pfad des Fotos, wie er im Formular steht – ob er zum Konto gehört, prüft der Server. */
      photoPath: string | null;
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
  buyUrl: 2000,
  detail: 200,
  notes: 4000,
  infoDescription: 1000,
  infoServingTemp: 60,
  infoDecant: 200,
  food: 60,
} as const;

/** So viele Rebsorten nimmt ein Wein höchstens auf. */
export const MAX_GRAPES = 12;
/** So viele passende Gerichte nimmt die Wein-Info höchstens auf. */
export const MAX_FOOD = 8;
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
    buyUrl: "",
    rating: 0,
    notes: "",
    stock: locationIds.length > 0 ? [{ locationId: locationIds[0], count: "1", detail: "" }] : [],
    glass: "",
    rememberGlass: false,
    photoPath: "",
    infoDescription: "",
    infoServingTemp: "",
    infoDecant: "",
    infoFood: "",
    infoTaste: "",
    infoDrinkFrom: "",
    infoDrinkUntil: "",
    infoAi: false,
    aiFields: [],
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
    buyUrl: text(input.buyUrl, 4000),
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
    photoPath: text(input.photoPath, 200),
    infoDescription: text(input.infoDescription, 20_000),
    infoServingTemp: text(input.infoServingTemp),
    infoDecant: text(input.infoDecant),
    infoFood: text(input.infoFood),
    infoTaste: text(input.infoTaste, 20),
    infoDrinkFrom: text(input.infoDrinkFrom, 20),
    infoDrinkUntil: text(input.infoDrinkUntil, 20),
    infoAi: input.infoAi === true,
    aiFields: Array.isArray(input.aiFields)
      ? AI_FIELDS.filter((field) => (input.aiFields as unknown[]).includes(field))
      : [],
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
 * Passende Gerichte aus einem Textfeld: getrennt mit Komma, Strichpunkt oder
 * Zeilenumbruch, jedes nur einmal.
 */
export function parseFood(input: string): string[] {
  const dishes: string[] = [];
  const seen = new Set<string>();
  for (const part of input.split(/[,;\n]/)) {
    const dish = part.replace(/\s+/g, " ").trim();
    const key = normalizeTerm(dish);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    dishes.push(dish);
  }
  return dishes;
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
  food: `Das sind zu viele Gerichte. Platz ist für höchstens ${MAX_FOOD}.`,
  drinkFormat: "Bitte gib das Jahr mit vier Ziffern ein, zum Beispiel 2030.",
  drinkRange: "Dieses Jahr kann nicht stimmen. Bitte prüfe die Jahreszahl.",
  drinkOrder: "Das Trinkfenster endet vor seinem Anfang. Bitte prüfe die beiden Jahre.",
  buyUrl: "Das ist keine Adresse einer Webseite. Sie sieht zum Beispiel so aus: weinhandlung.ch/mein-wein",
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
  const parsed = parseFields(values, options);
  if (!parsed.ok) return parsed;
  const { color } = parsed.wine;
  // Ohne Farbe kommt parseFields in diesen beiden Arten nicht bis hierher.
  if (color === null) return { ok: false, errors: { color: FORM_MESSAGES.color } };
  return {
    ok: true,
    wine: { ...parsed.wine, color },
    stock: parsed.stock,
    glass: parsed.glass,
    rememberGlass: parsed.rememberGlass,
    info: parsed.info,
    photoPath: parsed.photoPath,
  };
}

/**
 * Liest und prüft das kurze Formular der Merkliste (SPEC §8): Nur der Name muss sein.
 * Wo der Wein entdeckt wurde und was er dort kostete, steht in den Feldern
 * `purchasedAt` und `purchasePrice` – beim Kauf werden daraus «Gekauft bei» und «Preis».
 */
export function parseWishForm(values: WineFormValues, options: { currentYear: number }): ParsedWishForm {
  const parsed = parseFields({ ...values, sourceType: "gekauft" }, { mode: "wish", locationIds: [], ...options });
  if (!parsed.ok) return parsed;
  const wine = parsed.wine;
  return {
    ok: true,
    wish: {
      producer: wine.producer,
      name: wine.name,
      vintage: wine.vintage,
      country: wine.country,
      region: wine.region,
      appellation: wine.appellation,
      grapes: wine.grapes,
      color: wine.color,
      sparkling: wine.sparkling,
      sweet: wine.sweet,
      oaked: wine.oaked,
      rating: wine.rating,
      notes: wine.notes,
      seen_at: wine.purchased_at,
      price_seen: wine.purchase_price,
      buy_url: parsed.buyUrl,
    },
    info: parsed.info,
    photoPath: parsed.photoPath,
  };
}

type ParsedFields =
  | {
      ok: true;
      wine: Omit<WineInput, "color"> & { color: WineColor | null };
      stock: StockInput[];
      glass: GlassKey | "";
      rememberGlass: boolean;
      info: WineInfoInput;
      photoPath: string | null;
      buyUrl: string | null;
    }
  | { ok: false; errors: WineFormErrors };

function parseFields(
  values: WineFormValues,
  options: { mode: "create" | "edit" | "wish"; locationIds: readonly string[]; currentYear: number },
): ParsedFields {
  const errors: WineFormErrors = {};
  const wish = options.mode === "wish";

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
  if (!values.color && !wish) errors.color = FORM_MESSAGES.color;

  let buyUrl: string | null = null;
  if (wish && values.buyUrl.trim() !== "") {
    buyUrl = normalizeShopUrl(values.buyUrl);
    if (!buyUrl) errors.buyUrl = FORM_MESSAGES.buyUrl;
    else if (buyUrl.length > LIMITS.buyUrl) errors.buyUrl = TOO_LONG(LIMITS.buyUrl);
  }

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
  // Die Merkliste kennt keinen Bestand.
  (wish ? [] : values.stock).forEach((row, index) => {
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

  // --- Wein-Info ---
  const infoDescription = limited(
    "infoDescription",
    values.infoDescription.replace(/\r\n?/g, "\n").trim() || null,
  );
  const infoServingTemp = limited("infoServingTemp", line(values.infoServingTemp));
  const infoDecant = limited("infoDecant", line(values.infoDecant));

  const food = parseFood(values.infoFood);
  if (food.length > MAX_FOOD) {
    errors.infoFood = FORM_MESSAGES.food;
  } else if (food.some((dish) => dish.length > LIMITS.food)) {
    errors.infoFood = TOO_LONG(LIMITS.food);
  }

  const drinkYear = (field: "infoDrinkFrom" | "infoDrinkUntil"): number | null => {
    const value = values[field].trim();
    if (value === "") return null;
    if (!/^\d{4}$/.test(value)) {
      errors[field] = FORM_MESSAGES.drinkFormat;
      return null;
    }
    const year = Number(value);
    if (year < 1800 || year > 2300) {
      errors[field] = FORM_MESSAGES.drinkRange;
      return null;
    }
    return year;
  };
  const drinkFrom = drinkYear("infoDrinkFrom");
  const drinkUntil = drinkYear("infoDrinkUntil");
  if (drinkFrom !== null && drinkUntil !== null && drinkFrom > drinkUntil) {
    errors.infoDrinkUntil = FORM_MESSAGES.drinkOrder;
  }

  const hasInfo =
    infoDescription !== null ||
    infoServingTemp !== null ||
    infoDecant !== null ||
    food.length > 0 ||
    drinkFrom !== null ||
    drinkUntil !== null;

  if (options.mode === "create") {
    const rowErrors = Object.keys(errors).some((key) => key.startsWith("stock."));
    if (values.stock.length === 0) {
      errors.stock = FORM_MESSAGES.stockMissing;
    } else if (!rowErrors && stock.reduce((sum, row) => sum + row.bottle_count, 0) < 1) {
      errors.stock = FORM_MESSAGES.stockNone;
    }
  }

  if (Object.keys(errors).length > 0 || !name) {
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
      color: values.color === "" ? null : values.color,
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
    info: {
      info_description: infoDescription,
      info_serving_temp: infoServingTemp,
      info_decant: infoDecant,
      info_food: food,
      // Ohne die übrigen Angaben verschwindet auch das Profil: Es lässt sich nicht einzeln leeren.
      info_taste: hasInfo ? parseTaste(values.infoTaste) : null,
      info_drink_from: drinkFrom,
      info_drink_until: drinkUntil,
      // Von Hand geändert heisst «bearbeitet» – dann überschreibt die KI nichts mehr von selbst.
      info_source: hasInfo ? (values.infoAi ? "ki" : "bearbeitet") : null,
    },
    photoPath: values.photoPath.trim() || null,
    buyUrl,
  };
}

/** Steht in zwei Formularständen dieselbe Wein-Info? */
export function sameInfo(a: WineFormValues, b: WineFormValues): boolean {
  return INFO_FIELDS.every((field) => a[field].trim() === b[field].trim());
}

/** Ist im Formular irgendetwas zur Wein-Info eingetragen? */
export function hasInfoValues(values: WineFormValues): boolean {
  return INFO_FIELDS.some((field) => values[field].trim() !== "");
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

type WineForForm = WineInput &
  WineInfoInput & {
    glass: GlassKey;
    glass_source: Database["public"]["Enums"]["glass_source"];
    label_photo_path: string | null;
  };

/** Ein Eintrag der Merkliste, soweit ihn das Formular braucht. */
export type WishForForm = WishInput &
  WineInfoInput & {
    label_photo_path: string | null;
  };

/** Füllt das Formular der Merkliste mit einem gespeicherten Eintrag. */
export function wishToFormValues(wish: WishForForm): WineFormValues {
  return {
    ...emptyWineForm([]),
    producer: wish.producer ?? "",
    name: wish.name,
    vintage: wish.vintage === null ? "" : String(wish.vintage),
    country: wish.country ?? "",
    region: wish.region ?? "",
    appellation: wish.appellation ?? "",
    grapes: wish.grapes.join(", "),
    color: wish.color ?? "",
    sparkling: wish.sparkling,
    sweet: wish.sweet,
    oaked: wish.oaked === null ? "" : wish.oaked ? "ja" : "nein",
    purchasedAt: wish.seen_at ?? "",
    purchasePrice: wish.price_seen === null ? "" : formatAmount(wish.price_seen),
    buyUrl: wish.buy_url ?? "",
    rating: wish.rating ?? 0,
    notes: wish.notes ?? "",
    photoPath: wish.label_photo_path ?? "",
    infoDescription: wish.info_description ?? "",
    infoServingTemp: wish.info_serving_temp ?? "",
    infoDecant: wish.info_decant ?? "",
    infoFood: wish.info_food.join(", "),
    infoTaste: tasteText(wish.info_taste),
    infoDrinkFrom: wish.info_drink_from === null ? "" : String(wish.info_drink_from),
    infoDrinkUntil: wish.info_drink_until === null ? "" : String(wish.info_drink_until),
    infoAi: wish.info_source === "ki",
  };
}

/**
 * «Gekauft → in den Keller» (SPEC §8): das Formular «Wein erfassen», gefüllt mit dem
 * gemerkten Wein. Eine Flasche am ersten Lagerort ist vorgeschlagen; «wo entdeckt» und
 * der gesehene Preis stehen als «Gekauft bei» und «Preis pro Flasche» da. Der eigene
 * Shop-Link hat im Keller kein Feld – er kommt in die Notizen, damit er nicht verloren geht.
 */
export function wishToCellarValues(wish: WishForForm, locationIds: readonly string[]): WineFormValues {
  const values = wishToFormValues(wish);
  const link = wish.buy_url ? `Shop: ${wish.buy_url}` : "";
  return {
    ...values,
    stock: emptyWineForm(locationIds).stock,
    buyUrl: "",
    notes: [values.notes, link].filter(Boolean).join("\n\n"),
  };
}

/**
 * Füllt das Formular mit einem gespeicherten Wein. Im Abschnitt «Bestand» stehen die Orte,
 * an denen Flaschen liegen oder zu denen etwas notiert ist. Ein von Hand gewähltes Glas
 * bleibt gewählt; alle anderen werden beim Speichern neu berechnet (SPEC §7). Kommt die
 * Empfehlung heute zu einem anderen Glas, setzt `keptGlass` das gespeicherte ein.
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
    buyUrl: "",
    rating: wine.rating ?? 0,
    notes: wine.notes ?? "",
    stock: stock
      .filter((row) => row.count > 0 || row.detail.trim() !== "")
      .map((row) => ({ locationId: row.locationId, count: String(row.count), detail: row.detail })),
    glass: wine.glass_source === "manuell" ? wine.glass : "",
    rememberGlass: false,
    photoPath: wine.label_photo_path ?? "",
    infoDescription: wine.info_description ?? "",
    infoServingTemp: wine.info_serving_temp ?? "",
    infoDecant: wine.info_decant ?? "",
    infoFood: wine.info_food.join(", "),
    infoTaste: tasteText(wine.info_taste),
    infoDrinkFrom: wine.info_drink_from === null ? "" : String(wine.info_drink_from),
    infoDrinkUntil: wine.info_drink_until === null ? "" : String(wine.info_drink_until),
    infoAi: wine.info_source === "ki",
    aiFields: [],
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
/** Und hier der Entwurf eines Weins für die Merkliste. */
export const NEW_WISH_DRAFT_KEY = "maurice-wein-depot:entwurf:merken";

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
