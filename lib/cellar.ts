// Die Liste im Keller ohne Oberfläche: suchen, filtern, sortieren, Flaschen zählen.
// Läuft im Browser – die Liste wird einmal geladen und dort gefiltert, ohne Wartezeit
// beim Tippen.

import { CATEGORIES, CATEGORY_NAMES, categoryOf, type WineCategory } from "@/lib/category";
import { DRINK_STATUSES, DRINK_STATUS_NAMES, drinkStatus, type DrinkStatus } from "@/lib/drinking";
import { GLASS_SHORT_NAMES, normalizeTerm, type GlassKey, type WineColor } from "@/lib/glasses";
import { formatBottles, formatWines } from "@/lib/wine-text";

/** Bestand eines Weins an einem Lagerort. */
export type CellarStock = { locationId: string; count: number };

/** Ein Wein, wie ihn die Liste braucht. */
export type CellarWine = {
  id: string;
  producer: string | null;
  name: string;
  vintage: number | null;
  country: string | null;
  region: string | null;
  appellation: string | null;
  grapes: readonly string[];
  color: WineColor;
  sparkling: boolean;
  sweet: boolean;
  glass: GlassKey;
  /** Pfad des Etikett-Fotos, falls es eines gibt */
  label_photo_path: string | null;
  /** Trinkfenster aus der Wein-Info, falls bekannt */
  info_drink_from: number | null;
  info_drink_until: number | null;
  /** Auch Zeilen mit 0 Flaschen: Dort lag der Wein einmal. */
  stock: readonly CellarStock[];
};

export type CellarLocation = { id: string; name: string };

export type CellarFilter = {
  search: string;
  /** Leer = alle Lagerorte */
  locationId: string;
  category: WineCategory | "";
  glass: GlassKey | "";
  /** Trinkreife: nur Weine mit Trinkfenster können passen */
  drink: DrinkStatus | "";
  /** Schalter «Ausgetrunkene anzeigen» */
  showEmpty: boolean;
};

export const NO_FILTER: CellarFilter = {
  search: "",
  locationId: "",
  category: "",
  glass: "",
  drink: "",
  showEmpty: false,
};

/** Trinkreife eines Weins im Jahr `year` – `null` ohne Trinkfenster (SPEC §8: dann kein Badge). */
export function wineDrinkStatus(
  wine: Pick<CellarWine, "info_drink_from" | "info_drink_until">,
  year: number,
): DrinkStatus | null {
  return drinkStatus({ from: wine.info_drink_from, until: wine.info_drink_until }, year);
}

/** Flaschen eines Weins: an einem Lagerort oder, ohne Angabe, überall zusammen. */
export function bottleCount(wine: Pick<CellarWine, "stock">, locationId = ""): number {
  let sum = 0;
  for (const row of wine.stock) {
    if (!locationId || row.locationId === locationId) sum += row.count;
  }
  return sum;
}

/** Wörter der Suche, vergleichbar gemacht («Château» = «chateau», «St.» = «saint»). */
export function searchWords(search: string): string[] {
  return search
    .split(/\s+/)
    .map(normalizeTerm)
    .filter(Boolean);
}

/** Alles, worin gesucht wird: Produzent, Name, Jahrgang, Herkunft und Rebsorten. */
export function searchText(wine: CellarWine): string {
  return normalizeTerm(
    [
      wine.producer,
      wine.name,
      wine.vintage,
      wine.appellation,
      wine.region,
      wine.country,
      ...wine.grapes,
    ]
      .filter((part) => part !== null && part !== "")
      .join(" "),
  );
}

/**
 * Die Weine, die zu Suche und Filtern passen. Jedes Wort der Suche muss vorkommen, auch
 * als Wortanfang oder mitten im Wort («barol» findet Barolo).
 *
 * Mit Lagerort: Weine, von denen dort Flaschen liegen. Mit «Ausgetrunkene anzeigen»
 * kommen die Weine dazu, von denen es nirgends mehr eine Flasche gibt – bei gewähltem
 * Lagerort nur jene, die einmal dort lagen.
 *
 * `year`: das laufende Jahr, für den Filter «Trinkreife».
 */
export function filterCellar(wines: readonly CellarWine[], filter: CellarFilter, year: number): CellarWine[] {
  const words = searchWords(filter.search);

  return wines.filter((wine) => {
    if (filter.category && categoryOf(wine) !== filter.category) return false;
    if (filter.glass && wine.glass !== filter.glass) return false;
    if (filter.drink && wineDrinkStatus(wine, year) !== filter.drink) return false;

    const total = bottleCount(wine);
    if (total === 0) {
      if (!filter.showEmpty) return false;
      if (filter.locationId && !wine.stock.some((row) => row.locationId === filter.locationId)) {
        return false;
      }
    } else if (filter.locationId && bottleCount(wine, filter.locationId) === 0) {
      return false;
    }

    if (words.length === 0) return true;
    const text = searchText(wine);
    return words.every((word) => text.includes(word));
  });
}

/** Ein Filter, der sich mit einem Tipp setzen und wieder lösen lässt. */
export type QuickFilter = {
  key: string;
  /** Die Arten stehen im Keller als farbige Kacheln, der Rest als runde Knöpfe. */
  category?: WineCategory;
  label: string;
  active: boolean;
  /** Was sich mit dem Tipp ändert: setzen oder, wenn er schon gilt, lösen */
  change: Partial<CellarFilter>;
};

/**
 * Die gängigen Filter als runde Knöpfe unter der Suche: Kategorien, Lagerorte, Trinkreife. Es
 * steht nur da, wovon es im Keller Flaschen gibt und was die Liste wirklich teilt – bei
 * nur Rotweinen gibt es keinen Knopf «Rot». Ein gesetzter Filter bleibt immer sichtbar,
 * damit er sich dort auch wieder lösen lässt.
 */
export function quickFilters(
  wines: readonly CellarWine[],
  filter: CellarFilter,
  locations: readonly CellarLocation[],
  year: number,
): QuickFilter[] {
  const full = wines.filter((wine) => bottleCount(wine) > 0);
  const splits = (test: (wine: CellarWine) => boolean) => full.some(test) && !full.every(test);

  const categories = CATEGORIES.filter(
    (category) => filter.category === category || splits((wine) => categoryOf(wine) === category),
  );
  const places = locations.filter(
    ({ id }) => filter.locationId === id || (locations.length > 1 && full.some((wine) => bottleCount(wine, id) > 0)),
  );
  const drinks = DRINK_STATUSES.filter(
    // «Noch lagern» sucht man selten: Es steht in der ausführlichen Auswahl.
    (status) =>
      filter.drink === status || (status !== "lagern" && splits((wine) => wineDrinkStatus(wine, year) === status)),
  );

  return [
    ...categories.map((category) => ({
      key: `art-${category}`,
      category,
      label: CATEGORY_NAMES[category],
      active: filter.category === category,
      change: { category: filter.category === category ? ("" as const) : category },
    })),
    ...places.map(({ id, name }) => ({
      key: `ort-${id}`,
      label: name,
      active: filter.locationId === id,
      change: { locationId: filter.locationId === id ? "" : id },
    })),
    ...drinks.map((status) => ({
      key: `reife-${status}`,
      label: DRINK_STATUS_NAMES[status],
      active: filter.drink === status,
      change: { drink: filter.drink === status ? ("" as const) : status },
    })),
  ];
}

/** Weine je Art, wie sie die Kacheln zeigen: Suche und übrige Filter zählen mit, die Art nicht. */
export function categoryCounts(
  wines: readonly CellarWine[],
  filter: CellarFilter,
  year: number,
): Record<WineCategory, number> {
  const counts: Record<WineCategory, number> = { rot: 0, weiss: 0, rose: 0, schaum: 0 };
  for (const wine of filterCellar(wines, { ...filter, category: "" }, year)) counts[categoryOf(wine)] += 1;
  return counts;
}

/** So viele Weine stehen höchstens unter «Jetzt trinkreif». */
export const READY_LIMIT = 3;

/** «Jetzt trinkreif»: Weine mit Flaschen im Trinkfenster, zuerst jene, die bald getrunken sein wollen. */
export function readyNow(wines: readonly CellarWine[], year: number): CellarWine[] {
  const ready = (status: DrinkStatus) =>
    wines.filter((wine) => bottleCount(wine) > 0 && wineDrinkStatus(wine, year) === status);
  return [...ready("bald"), ...ready("reif")].slice(0, READY_LIMIT);
}

/** Ist ausser dem Schalter «Ausgetrunkene anzeigen» etwas eingestellt? */
export function isNarrowed(filter: CellarFilter): boolean {
  return (
    searchWords(filter.search).length > 0 ||
    filter.locationId !== "" ||
    filter.category !== "" ||
    filter.glass !== "" ||
    filter.drink !== ""
  );
}

/** Die eingestellten Filter in Worten, für die Beschriftung des Knopfs «Filter». */
export function filterSummary(filter: CellarFilter, locations: readonly CellarLocation[]): string[] {
  const location = locations.find((item) => item.id === filter.locationId);
  return [
    location?.name,
    filter.category ? CATEGORY_NAMES[filter.category] : null,
    filter.glass ? `Glas ${GLASS_SHORT_NAMES[filter.glass]}` : null,
    filter.drink ? DRINK_STATUS_NAMES[filter.drink] : null,
    filter.showEmpty ? "mit Ausgetrunkenen" : null,
  ].filter((part): part is string => Boolean(part));
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Feste Reihenfolge: nach Produzent (ohne Produzent zählt der Name), dann Name, dann
 * Jahrgang, der älteste zuerst. Akzente und Gross-/Kleinschreibung spielen keine Rolle.
 * Bewusst ohne `localeCompare`: Server und Handy sortieren so garantiert gleich.
 */
export function sortCellar<T extends Pick<CellarWine, "id" | "producer" | "name" | "vintage">>(
  wines: readonly T[],
): T[] {
  const keyed = wines.map((wine) => ({
    wine,
    first: normalizeTerm(wine.producer || wine.name),
    second: normalizeTerm(wine.name),
    // Ohne Jahrgang ans Ende
    vintage: wine.vintage ?? Number.MAX_SAFE_INTEGER,
  }));
  keyed.sort(
    (a, b) =>
      compareText(a.first, b.first) ||
      compareText(a.second, b.second) ||
      a.vintage - b.vintage ||
      compareText(a.wine.id, b.wine.id),
  );
  return keyed.map((item) => item.wine);
}

/**
 * Bestand je Ort in der Reihenfolge der Lagerorte: «Uetikon 4 · Bern 2». Orte ohne
 * Flaschen fallen weg. Ohne Flaschen: «Ausgetrunken».
 */
export function stockLine(
  wine: Pick<CellarWine, "stock">,
  locations: readonly CellarLocation[],
): string {
  const parts: string[] = [];
  for (const location of locations) {
    const count = bottleCount(wine, location.id);
    if (count > 0) parts.push(`${location.name} ${count}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "Ausgetrunken";
}

/**
 * Die Zeile über der Liste (SPEC §8): die Zahl der Flaschen, mit Ort-Filter die Zahl an
 * diesem Ort – jeweils für die Weine, die gerade angezeigt werden.
 */
export function cellarHeadline(
  shown: readonly CellarWine[],
  filter: CellarFilter,
  locations: readonly CellarLocation[],
): { bottles: string; wines: string } {
  const location = locations.find((item) => item.id === filter.locationId);
  const count = shown.reduce((sum, wine) => sum + bottleCount(wine, location?.id), 0);
  return {
    bottles: location ? `${formatBottles(count)} in ${location.name}` : formatBottles(count),
    wines: formatWines(shown.length),
  };
}
