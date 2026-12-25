import { describe, expect, it } from "vitest";

import {
  NO_FILTER,
  bottleCount,
  cellarHeadline,
  filterCellar,
  filterSummary,
  isNarrowed,
  categoryCounts,
  quickFilters,
  readyNow,
  searchWords,
  sortCellar,
  stockLine,
  wineDrinkStatus,
  type CellarWine,
} from "./cellar";

const UETIKON = { id: "ort-uetikon", name: "Uetikon" };
const BERN = { id: "ort-bern", name: "Bern" };
const LOCATIONS = [UETIKON, BERN];

function wine(overrides: Partial<CellarWine> & Pick<CellarWine, "id" | "name">): CellarWine {
  return {
    producer: null,
    vintage: null,
    country: null,
    region: null,
    appellation: null,
    grapes: [],
    color: "rot",
    sparkling: false,
    sweet: false,
    glass: "cabernet_merlot",
    label_photo_path: null,
    info_drink_from: null,
    info_drink_until: null,
    stock: [],
    ...overrides,
  };
}

const LYNCH = wine({
  id: "lynch",
  producer: "Château Lynch-Bages",
  name: "Pauillac",
  vintage: 2015,
  country: "Frankreich",
  region: "Bordeaux",
  appellation: "Pauillac",
  grapes: ["Cabernet Sauvignon", "Merlot"],
  stock: [
    { locationId: UETIKON.id, count: 4 },
    { locationId: BERN.id, count: 2 },
  ],
});

const ARVINE = wine({
  id: "arvine",
  producer: "Domaine des Muses",
  name: "Petite Arvine",
  vintage: 2022,
  country: "Schweiz",
  region: "Wallis",
  grapes: ["Petite Arvine"],
  color: "weiss",
  glass: "riesling",
  stock: [{ locationId: BERN.id, count: 3 }],
});

const BAROLO = wine({
  id: "barolo",
  producer: "G. D. Vajra",
  name: "Bricco delle Viole",
  vintage: 2018,
  country: "Italien",
  region: "Piemont",
  appellation: "Barolo",
  grapes: ["Nebbiolo"],
  glass: "pinot_noir",
  stock: [
    { locationId: UETIKON.id, count: 1 },
    { locationId: BERN.id, count: 0 },
  ],
});

/** Ausgetrunken; lag einmal in Uetikon. */
const EMILION = wine({
  id: "emilion",
  producer: "Château Figeac",
  name: "St-Émilion Grand Cru",
  vintage: 2010,
  appellation: "Saint-Émilion",
  grapes: ["Merlot"],
  stock: [{ locationId: UETIKON.id, count: 0 }],
});

const CELLAR = [LYNCH, ARVINE, BAROLO, EMILION];

const ids = (wines: readonly CellarWine[]) => wines.map((item) => item.id);

describe("Flaschen zählen", () => {
  it("zählt überall zusammen oder an einem Lagerort", () => {
    expect(bottleCount(LYNCH)).toBe(6);
    expect(bottleCount(LYNCH, UETIKON.id)).toBe(4);
    expect(bottleCount(ARVINE, UETIKON.id)).toBe(0);
    expect(bottleCount(EMILION)).toBe(0);
  });
});

describe("Suche", () => {
  const search = (text: string) => ids(filterCellar(CELLAR, { ...NO_FILTER, showEmpty: true, search: text }, 2026));

  it("findet über Produzent, Name, Region und Rebsorte (SPEC §8)", () => {
    expect(search("Vajra")).toEqual(["barolo"]);
    expect(search("Viole")).toEqual(["barolo"]);
    expect(search("Wallis")).toEqual(["arvine"]);
    expect(search("Nebbiolo")).toEqual(["barolo"]);
  });

  it("findet auch über Appellation, Land und Jahrgang", () => {
    expect(search("Barolo")).toEqual(["barolo"]);
    expect(search("Schweiz")).toEqual(["arvine"]);
    expect(search("2015")).toEqual(["lynch"]);
  });

  it("achtet nicht auf Gross- und Kleinschreibung, Akzente und Bindestriche", () => {
    expect(search("chateau")).toEqual(["lynch", "emilion"]);
    expect(search("CHÂTEAU LYNCH BAGES")).toEqual(["lynch"]);
    expect(search("lynch-bages")).toEqual(["lynch"]);
  });

  it("setzt «St.» und «Saint» gleich", () => {
    expect(search("St. Emilion")).toEqual(["emilion"]);
    expect(search("saint-émilion")).toEqual(["emilion"]);
  });

  it("findet schon beim Tippen: Ein Wortanfang genügt", () => {
    expect(search("barol")).toEqual(["barolo"]);
    expect(search("nebb")).toEqual(["barolo"]);
    expect(search("arv")).toEqual(["arvine"]);
  });

  it("verlangt jedes Wort, in beliebiger Reihenfolge", () => {
    expect(search("merlot 2015")).toEqual(["lynch"]);
    expect(search("2015 pauillac lynch")).toEqual(["lynch"]);
    expect(search("merlot wallis")).toEqual([]);
  });

  it("zeigt bei leerer Suche alles", () => {
    expect(search("")).toEqual(ids(CELLAR));
    expect(search("   ")).toEqual(ids(CELLAR));
    expect(search(" - ")).toEqual(ids(CELLAR));
    expect(searchWords("  Château   Lynch-Bages ")).toEqual(["chateau", "lynch bages"]);
  });
});

describe("Filter", () => {
  it("blendet ausgetrunkene Weine aus, solange der Schalter aus ist", () => {
    expect(ids(filterCellar(CELLAR, NO_FILTER, 2026))).toEqual(["lynch", "arvine", "barolo"]);
    expect(ids(filterCellar(CELLAR, { ...NO_FILTER, showEmpty: true }, 2026))).toEqual(ids(CELLAR));
  });

  it("zeigt mit Lagerort nur Weine, von denen dort Flaschen liegen", () => {
    expect(ids(filterCellar(CELLAR, { ...NO_FILTER, locationId: UETIKON.id }, 2026))).toEqual(["lynch", "barolo"]);
    // Vom Barolo steht in Bern eine Zeile mit null Flaschen: Er liegt dort nicht.
    expect(ids(filterCellar(CELLAR, { ...NO_FILTER, locationId: BERN.id }, 2026))).toEqual(["lynch", "arvine"]);
  });

  it("zeigt mit Lagerort und «Ausgetrunkene anzeigen» auch, was dort einmal lag", () => {
    const uetikon = filterCellar(CELLAR, { ...NO_FILTER, locationId: UETIKON.id, showEmpty: true }, 2026);
    expect(ids(uetikon)).toEqual(["lynch", "barolo", "emilion"]);
    const bern = filterCellar(CELLAR, { ...NO_FILTER, locationId: BERN.id, showEmpty: true }, 2026);
    expect(ids(bern)).toEqual(["lynch", "arvine"]);
  });

  it("filtert nach Farbe und nach Glas", () => {
    expect(ids(filterCellar(CELLAR, { ...NO_FILTER, category: "weiss" }, 2026))).toEqual(["arvine"]);
    expect(ids(filterCellar(CELLAR, { ...NO_FILTER, category: "rose" }, 2026))).toEqual([]);
    expect(ids(filterCellar(CELLAR, { ...NO_FILTER, glass: "pinot_noir" }, 2026))).toEqual(["barolo"]);
  });

  it("verbindet Suche und Filter", () => {
    expect(
      ids(filterCellar(CELLAR, { search: "merlot", locationId: UETIKON.id, category: "rot", glass: "", drink: "", showEmpty: false }, 2026)),
    ).toEqual(["lynch"]);
  });

  it("nennt die eingestellten Filter in Worten", () => {
    expect(filterSummary(NO_FILTER, LOCATIONS)).toEqual([]);
    expect(
      filterSummary(
        { search: "x", locationId: BERN.id, category: "rose", glass: "syrah_shiraz", drink: "bald", showEmpty: true },
        LOCATIONS,
      ),
    ).toEqual(["Bern", "Rosé", "Glas Syrah / Shiraz", "Bald trinken", "mit Ausgetrunkenen"]);
    // Ein Lagerort, den es nicht mehr gibt, wird nicht genannt.
    expect(filterSummary({ ...NO_FILTER, locationId: "weg" }, LOCATIONS)).toEqual([]);
  });

  it("weiss, ob etwas eingestellt ist", () => {
    expect(isNarrowed(NO_FILTER)).toBe(false);
    expect(isNarrowed({ ...NO_FILTER, showEmpty: true })).toBe(false);
    expect(isNarrowed({ ...NO_FILTER, search: "  " })).toBe(false);
    expect(isNarrowed({ ...NO_FILTER, search: "barolo" })).toBe(true);
    expect(isNarrowed({ ...NO_FILTER, category: "rot" })).toBe(true);
  });
});

describe("Reihenfolge", () => {
  it("sortiert nach Produzent, Name und Jahrgang, ohne auf Akzente zu achten", () => {
    const sorted = sortCellar([
      wine({ id: "5", producer: "Zind-Humbrecht", name: "Riesling" }),
      wine({ id: "3", producer: "Écard", name: "Savigny", vintage: 2019 }),
      wine({ id: "2", producer: "domaine Leflaive", name: "Puligny" }),
      wine({ id: "4", producer: "Écard", name: "Savigny", vintage: 2017 }),
      wine({ id: "1", producer: "Château Margaux", name: "Margaux" }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(["1", "2", "4", "3", "5"]);
  });

  it("ordnet Weine ohne Produzent nach ihrem Namen ein und ohne Jahrgang ans Ende", () => {
    const sorted = sortCellar([
      wine({ id: "c", producer: "Gantenbein", name: "Pinot Noir", vintage: null }),
      wine({ id: "a", producer: null, name: "Dôle Blanche" }),
      wine({ id: "b", producer: "Gantenbein", name: "Pinot Noir", vintage: 2020 }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("verändert die übergebene Liste nicht", () => {
    const input = [LYNCH, ARVINE];
    sortCellar(input);
    expect(ids(input)).toEqual(["lynch", "arvine"]);
  });
});

describe("Anzeige", () => {
  it("nennt den Bestand je Ort in der Reihenfolge der Lagerorte", () => {
    expect(stockLine(LYNCH, LOCATIONS)).toBe("Uetikon 4 · Bern 2");
    expect(stockLine(LYNCH, [BERN, UETIKON])).toBe("Bern 2 · Uetikon 4");
    expect(stockLine(BAROLO, LOCATIONS)).toBe("Uetikon 1");
    expect(stockLine(EMILION, LOCATIONS)).toBe("Ausgetrunken");
  });

  it("zeigt oben die Gesamtzahl der Flaschen", () => {
    const shown = filterCellar(CELLAR, NO_FILTER, 2026);
    expect(cellarHeadline(shown, NO_FILTER, LOCATIONS)).toEqual({ bottles: "10 Flaschen", wines: "3 Weine" });
  });

  it("zeigt mit Ort-Filter die Zahl an diesem Ort", () => {
    const filter = { ...NO_FILTER, locationId: UETIKON.id };
    expect(cellarHeadline(filterCellar(CELLAR, filter, 2026), filter, LOCATIONS)).toEqual({
      bottles: "5 Flaschen in Uetikon",
      wines: "2 Weine",
    });
  });

  it("zählt nur, was gerade angezeigt wird", () => {
    const filter = { ...NO_FILTER, search: "arvine" };
    expect(cellarHeadline(filterCellar(CELLAR, filter, 2026), filter, LOCATIONS)).toEqual({
      bottles: "3 Flaschen",
      wines: "1 Wein",
    });
    expect(cellarHeadline([], NO_FILTER, LOCATIONS)).toEqual({ bottles: "0 Flaschen", wines: "0 Weine" });
  });
});

describe("Trinkreife im Keller (SPEC §8)", () => {
  const young = wine({ id: "jung", name: "Jung", info_drink_from: 2029, info_drink_until: 2040, stock: [{ locationId: UETIKON.id, count: 1 }] });
  const ready = wine({ id: "reif", name: "Reif", info_drink_from: 2022, info_drink_until: 2030, stock: [{ locationId: UETIKON.id, count: 1 }] });
  const late = wine({ id: "spät", name: "Spät", info_drink_from: 2015, info_drink_until: 2026, stock: [{ locationId: UETIKON.id, count: 1 }] });
  const unknown = wine({ id: "ohne", name: "Ohne", stock: [{ locationId: UETIKON.id, count: 1 }] });
  const all = [young, ready, late, unknown];

  it("ergibt sich aus dem Trinkfenster und dem laufenden Jahr", () => {
    expect(all.map((item) => wineDrinkStatus(item, 2026))).toEqual(["lagern", "reif", "bald", null]);
    expect(wineDrinkStatus(young, 2029)).toBe("reif");
  });

  it("filtert nach Trinkreife – Weine ohne Trinkfenster passen zu keiner", () => {
    const by = (drink: "lagern" | "reif" | "bald") => ids(filterCellar(all, { ...NO_FILTER, drink }, 2026));
    expect(by("lagern")).toEqual(["jung"]);
    expect(by("reif")).toEqual(["reif"]);
    expect(by("bald")).toEqual(["spät"]);
    expect(ids(filterCellar(all, NO_FILTER, 2026))).toEqual(["jung", "reif", "spät", "ohne"]);
  });

  it("zählt als eingestellter Filter und steht auf dem Knopf", () => {
    expect(isNarrowed({ ...NO_FILTER, drink: "reif" })).toBe(true);
    expect(filterSummary({ ...NO_FILTER, drink: "bald" }, LOCATIONS)).toEqual(["Bald trinken"]);
  });
});

describe("Filter mit einem Tipp", () => {
  const red = wine({ id: "a", name: "A", info_drink_from: 2020, info_drink_until: 2040, stock: [{ locationId: UETIKON.id, count: 1 }] });
  const white = wine({ id: "b", name: "B", color: "weiss", stock: [{ locationId: BERN.id, count: 2 }] });
  const emptyRose = wine({ id: "c", name: "C", color: "rose", stock: [{ locationId: BERN.id, count: 0 }] });
  const labels = (wines: CellarWine[], filter = NO_FILTER) => quickFilters(wines, filter, LOCATIONS, 2026).map((item) => item.label);

  it("zeigt nur, wovon Flaschen da sind", () => {
    expect(labels([red, white, emptyRose])).toEqual(["Rot", "Weiss", "Uetikon", "Bern", "Trinkreif"]);
  });

  it("lässt weg, was die Liste nicht teilt", () => {
    expect(labels([red])).toEqual(["Uetikon"]);
    expect(labels([])).toEqual([]);
  });

  it("ein Tipp setzt, der nächste löst, ein anderer aus derselben Gruppe ersetzt", () => {
    const find = (filter: typeof NO_FILTER, label: string) =>
      quickFilters([red, white], filter, LOCATIONS, 2026).find((item) => item.label === label);
    const withRed = { ...NO_FILTER, ...find(NO_FILTER, "Rot")?.change };
    expect(withRed.category).toBe("rot");
    expect(find(withRed, "Rot")).toMatchObject({ active: true, change: { category: "" } });
    expect({ ...withRed, ...find(withRed, "Weiss")?.change }.category).toBe("weiss");
  });

  it("ein gesetzter Filter bleibt sichtbar, auch wenn nichts mehr dazu passt", () => {
    expect(labels([red], { ...NO_FILTER, category: "rose" })).toContain("Rosé");
  });
});

describe("Kategorie Champagner", () => {
  it("findet Schaumwein jeder Farbe und trennt ihn vom Stillwein", () => {
    const still = CELLAR.find((item) => item.id === "arvine")!;
    const brut = { ...still, id: "brut", sparkling: true };
    expect(ids(filterCellar([still, brut], { ...NO_FILTER, category: "schaum" }, 2026))).toEqual(["brut"]);
    expect(ids(filterCellar([still, brut], { ...NO_FILTER, category: "weiss" }, 2026))).toEqual(["arvine"]);
  });
});

describe("Kacheln und «Jetzt trinkreif»", () => {
  const at = (count: number) => [{ locationId: UETIKON.id, count }];
  const red = wine({ id: "r", name: "Rot", stock: at(1) });
  const white = wine({ id: "w", name: "Weiss", color: "weiss", stock: at(2) });
  const empty = wine({ id: "e", name: "Leer", color: "rose", stock: at(0) });

  it("zählt Weine je Art, unabhängig von der gewählten Art", () => {
    const counts = { rot: 1, weiss: 1, rose: 0, schaum: 0 };
    expect(categoryCounts([red, white, empty], NO_FILTER, 2026)).toEqual(counts);
    expect(categoryCounts([red, white, empty], { ...NO_FILTER, category: "rot" }, 2026)).toEqual(counts);
    expect(categoryCounts([red, white], { ...NO_FILTER, search: "weiss" }, 2026)).toMatchObject({ rot: 0, weiss: 1 });
  });

  it("zeigt höchstens drei, «Bald trinken» zuerst, nie Ausgetrunkene", () => {
    const ripe = (id: string) => wine({ id, name: id, info_drink_from: 2020, info_drink_until: 2035, stock: at(1) });
    const soon = wine({ id: "bald", name: "bald", info_drink_from: 2015, info_drink_until: 2026, stock: at(1) });
    const gone = { ...soon, id: "weg", stock: at(0) };
    const later = wine({ id: "lagern", name: "lagern", info_drink_from: 2030, info_drink_until: 2040, stock: at(1) });
    expect(ids(readyNow([ripe("a"), gone, later, red, ripe("b"), soon, ripe("c")], 2026))).toEqual(["bald", "a", "b"]);
  });
});
