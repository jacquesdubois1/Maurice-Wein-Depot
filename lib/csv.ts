// CSV-Export (SPEC §8): Keller mit einer Bestandsspalte pro Lagerort, und die Merkliste.
// Geschrieben für Excel in der Schweiz: Strichpunkt als Trennzeichen, Zeilenenden CRLF,
// vorangestelltes BOM, damit Umlaute stimmen. Bewusst ohne Abhängigkeiten, damit sich
// alles einzeln testen lässt (lib/csv.test.ts).

import { GLASS_NAMES, type GlassKey, type WineColor } from "@/lib/glasses";

export type CsvValue = string | number | boolean | null | undefined;

const SEPARATOR = ";";
const BOM = "\uFEFF";

/**
 * Eine Zelle. Zahlen und Ja/Nein bleiben, wie sie sind. Text, der mit =, +, -, @, Tab
 * oder Zeilenumbruch beginnt, bekommt ein Hochkomma davor: Excel würde ihn sonst als
 * Formel ausführen – und Notizen oder Namen können von einem Etikett-Scan stammen.
 */
export function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "ja" : "nein";
  const text = /^[=+\-@\t\r\n]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Die ganze Datei: Kopfzeile und Zeilen. */
export function toCsv(header: readonly string[], rows: readonly (readonly CsvValue[])[]): string {
  const lines = [header, ...rows].map((row) => row.map(csvCell).join(SEPARATOR));
  return `${BOM}${lines.join("\r\n")}\r\n`;
}

const COLOR_WORDS: Record<WineColor, string> = { rot: "Rot", weiss: "Weiss", rose: "Rosé" };

const yesNo = (value: boolean | null): string => (value === null ? "" : value ? "ja" : "nein");
const price = (value: number | null): string => (value === null ? "" : Number(value).toFixed(2));
const glassName = (glass: GlassKey | null): string => (glass ? GLASS_NAMES[glass] : "");

/** «2026-12-21T10:15:00+00:00» → «21.12.2026» (Datum in Zürich). */
function day(value: string | null): string {
  if (!value) return "";
  const plain = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (plain) return `${plain[3]}.${plain[2]}.${plain[1]}`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
}

type WineFacts = {
  producer: string | null;
  name: string;
  vintage: number | null;
  color: WineColor | null;
  sparkling: boolean;
  sweet: boolean;
  oaked: boolean | null;
  country: string | null;
  region: string | null;
  appellation: string | null;
  grapes: string[];
  glass: GlassKey | null;
  rating: number | null;
  notes: string | null;
  info_description: string | null;
  info_serving_temp: string | null;
  info_decant: string | null;
  info_food: string[];
  info_drink_from: number | null;
  info_drink_until: number | null;
  created_at: string;
};

const WINE_HEADER = ["Produzent", "Name", "Jahrgang", "Farbe", "Schaumwein", "Süsswein", "Im Holz ausgebaut", "Land", "Region", "Appellation", "Rebsorten"];
const INFO_HEADER = ["Glas", "Bewertung (1–5)", "Notizen", "Trinkreif ab", "Trinkreif bis", "Serviertemperatur", "Dekantieren", "Passt zu", "Beschreibung"];

const wineCells = (wine: WineFacts): CsvValue[] => [
  wine.producer,
  wine.name,
  wine.vintage,
  wine.color ? COLOR_WORDS[wine.color] : "",
  yesNo(wine.sparkling),
  yesNo(wine.sweet),
  yesNo(wine.oaked),
  wine.country,
  wine.region,
  wine.appellation,
  wine.grapes.join(", "),
];

const infoCells = (wine: WineFacts): CsvValue[] => [
  glassName(wine.glass),
  wine.rating,
  wine.notes,
  wine.info_drink_from,
  wine.info_drink_until,
  wine.info_serving_temp,
  wine.info_decant,
  wine.info_food.join(", "),
  wine.info_description,
];

export type ExportWine = WineFacts & {
  color: WineColor;
  glass: GlassKey;
  source_type: "gekauft" | "geschenkt";
  purchased_at: string | null;
  purchase_price: number | null;
  gift_from: string | null;
  stock: { locationId: string; count: number; detail: string | null }[];
};

export type ExportLocation = { id: string; name: string };

/**
 * Der Keller: eine Zeile pro Wein, für jeden Lagerort eine Spalte «Bestand …» und daneben
 * das Total. Ist irgendwo vermerkt, wo genau die Flaschen liegen, kommt pro Ort eine
 * Spalte «Platz …» dazu.
 */
export function cellarCsv(wines: readonly ExportWine[], locations: readonly ExportLocation[]): string {
  const withDetail = locations.filter((location) =>
    wines.some((wine) => wine.stock.some((row) => row.locationId === location.id && row.detail?.trim())),
  );
  const header = [
    ...WINE_HEADER,
    ...locations.map((location) => `Bestand ${location.name}`),
    "Bestand total",
    ...withDetail.map((location) => `Platz ${location.name}`),
    "Gekauft oder geschenkt",
    "Gekauft bei",
    "Preis pro Flasche (CHF)",
    "Geschenkt von",
    ...INFO_HEADER,
    "Erfasst am",
  ];
  const rows = wines.map((wine) => {
    const at = (id: string) => wine.stock.find((row) => row.locationId === id);
    return [
      ...wineCells(wine),
      ...locations.map((location) => at(location.id)?.count ?? 0),
      wine.stock.reduce((sum, row) => sum + row.count, 0),
      ...withDetail.map((location) => at(location.id)?.detail?.trim() ?? ""),
      wine.source_type === "geschenkt" ? "geschenkt" : "gekauft",
      wine.purchased_at,
      price(wine.purchase_price),
      wine.gift_from,
      ...infoCells(wine),
      day(wine.created_at),
    ];
  });
  return toCsv(header, rows);
}

export type ExportWish = WineFacts & {
  seen_at: string | null;
  seen_on: string | null;
  price_seen: number | null;
  buy_url: string | null;
  bought_at: string | null;
};

/** Die Merkliste: eine Zeile pro gemerktem Wein. */
export function wishlistCsv(wishes: readonly ExportWish[]): string {
  const header = [...WINE_HEADER, "Entdeckt bei", "Entdeckt am", "Preis (CHF)", "Shop-Link", ...INFO_HEADER, "Gemerkt am", "Gekauft am"];
  const rows = wishes.map((wish) => [
    ...wineCells(wish),
    wish.seen_at,
    day(wish.seen_on),
    price(wish.price_seen),
    wish.buy_url,
    ...infoCells(wish),
    day(wish.created_at),
    day(wish.bought_at),
  ]);
  return toCsv(header, rows);
}

/** Dateiname mit Datum, z. B. «wein-depot-keller-2026-12-21.csv». */
export function exportFileName(kind: "keller" | "merkliste", now: Date = new Date()): string {
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(now);
  return `wein-depot-${kind}-${date}.csv`;
}
