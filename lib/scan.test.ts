import { describe, expect, it } from "vitest";
import {
  AI_FAILURES,
  INFO_MESSAGES,
  MAX_FOUND_WINES,
  MAX_SCANNED_WINES,
  FINDER_SCAN_MESSAGES,
  SCAN_MESSAGES,
  SEARCH_MESSAGES,
  applyScan,
  readInfo,
  readScan,
  readScanResponse,
  readSearch,
  scannedTitle,
  typedWine,
  type ScannedWine,
} from "@/lib/scan";
import { emptyWineForm, parseWineForm } from "@/lib/wine-form";

const NOW = { currentYear: 2026 };

/** So antwortet die KI auf das Foto einer Flasche Barolo. */
const BAROLO = {
  producer: "Giacomo Conterno",
  name: "Barolo Cascina Francia",
  vintage: 2016,
  country: "Italien",
  region: "Piemont",
  appellation: "Barolo",
  grapes: ["Nebbiolo"],
  color: "rot",
  sparkling: false,
  sweet: false,
  oaked: true,
  info: {
    description: "Kräftiger Barolo aus Serralunga.\nViel Tannin, lange haltbar.",
    serving_temp: "16–18 °C",
    decant: "2 Stunden dekantieren",
    food: ["Brasato", "Trüffel-Risotto", "Hartkäse"],
    taste: [4, 1, 5, 5],
    drink_from: 2026,
    drink_until: 2046,
  },
};

function scanned(fields: Partial<ScannedWine> = {}): ScannedWine {
  return {
    producer: null,
    name: "Fendant",
    vintage: null,
    country: null,
    region: null,
    appellation: null,
    grapes: [],
    color: null,
    sparkling: null,
    sweet: null,
    oaked: null,
    info: null,
    ...fields,
  };
}

describe("Antwort der KI lesen", () => {
  it("übernimmt einen einzelnen Wein mit Wein-Info", () => {
    const [wine, ...rest] = readScan({ wines: [BAROLO] }, NOW);
    expect(rest).toEqual([]);
    expect(wine).toEqual({
      producer: "Giacomo Conterno",
      name: "Barolo Cascina Francia",
      vintage: 2016,
      country: "Italien",
      region: "Piemont",
      appellation: "Barolo",
      grapes: ["Nebbiolo"],
      color: "rot",
      sparkling: false,
      sweet: false,
      oaked: true,
      info: {
        description: "Kräftiger Barolo aus Serralunga. Viel Tannin, lange haltbar.",
        servingTemp: "16–18 °C",
        decant: "2 Stunden dekantieren",
        food: ["Brasato", "Trüffel-Risotto", "Hartkäse"],
        taste: [4, 1, 5, 5],
        drinkFrom: 2026,
        drinkUntil: 2046,
      },
    });
  });

  it("gibt bei mehreren Weinen eine Liste ohne Wein-Info zurück", () => {
    const wines = readScan({ wines: [BAROLO, { ...BAROLO, name: "Barolo Monfortino" }] }, NOW);
    expect(wines.map((wine) => wine.name)).toEqual(["Barolo Cascina Francia", "Barolo Monfortino"]);
    expect(wines.every((wine) => wine.info === null)).toBe(true);
  });

  it(`zeigt höchstens ${MAX_SCANNED_WINES} Weine`, () => {
    const many = Array.from({ length: 30 }, (_, index) => ({ name: `Wein ${index + 1}` }));
    expect(readScan({ wines: many }, NOW)).toHaveLength(MAX_SCANNED_WINES);
  });

  it("macht aus Unbrauchbarem eine leere Liste", () => {
    for (const raw of [null, undefined, "Barolo", 7, [], {}, { wines: "Barolo" }, { wines: [null, 3, "x", {}] }]) {
      expect(readScan(raw, NOW)).toEqual([]);
    }
  });

  it("lässt Einträge weg, auf denen kein Wein zu erkennen ist", () => {
    const wines = readScan({ wines: [{ color: "rot", vintage: 2020, country: "Italien" }, { grapes: ["Merlot"] }] }, NOW);
    expect(wines).toHaveLength(1);
    expect(wines[0].grapes).toEqual(["Merlot"]);
  });

  it("macht aus Platzhaltern leere Angaben", () => {
    const [wine] = readScan(
      { wines: [{ name: "Fendant", producer: " null ", region: "unbekannt", appellation: "–", country: "" }] },
      NOW,
    );
    expect(wine).toMatchObject({ producer: null, region: null, appellation: null, country: null });
  });

  it("kürzt zu lange Angaben und räumt Leerzeichen auf", () => {
    const [wine] = readScan({ wines: [{ name: `  Clos   du\nRoi ${"x".repeat(400)}` }] }, NOW);
    expect(wine.name?.startsWith("Clos du Roi x")).toBe(true);
    expect(wine.name).toHaveLength(200);
  });

  it("nimmt nur Jahrgänge, die es geben kann", () => {
    const vintage = (value: unknown) => readScan({ wines: [{ name: "Wein", vintage: value }] }, NOW)[0].vintage;
    expect(vintage(2019)).toBe(2019);
    expect(vintage("2019")).toBe(2019);
    expect(vintage(2027)).toBe(2027);
    expect(vintage(2028)).toBeNull();
    expect(vintage(1700)).toBeNull();
    expect(vintage(2019.5)).toBeNull();
    expect(vintage("NV")).toBeNull();
    expect(vintage(null)).toBeNull();
  });

  it("kennt nur die drei Farben", () => {
    const color = (value: unknown) => readScan({ wines: [{ name: "Wein", color: value }] }, NOW)[0].color;
    expect(color("rot")).toBe("rot");
    expect(color("Weiss")).toBe("weiss");
    expect(color("rosé")).toBe("rose");
    expect(color("unbekannt")).toBeNull();
    expect(color("orange")).toBeNull();
    expect(color(null)).toBeNull();
  });

  it("nimmt Schalter nur als ja oder nein", () => {
    const [wine] = readScan({ wines: [{ name: "Wein", sparkling: "ja", sweet: 1, oaked: true }] }, NOW);
    expect(wine).toMatchObject({ sparkling: null, sweet: null, oaked: true });
  });

  it("nennt jede Rebsorte nur einmal und höchstens zwölf", () => {
    const [wine] = readScan({ wines: [{ name: "Wein", grapes: ["Merlot", "merlot", " ", 4, "Cabernet Franc"] }] }, NOW);
    expect(wine.grapes).toEqual(["Merlot", "Cabernet Franc"]);
    const [blend] = readScan({ wines: [{ name: "Wein", grapes: Array.from({ length: 15 }, (_, i) => `Sorte ${i}`) }] }, NOW);
    expect(blend.grapes).toHaveLength(12);
  });
});

describe("Suche ohne Foto", () => {
  const search = (query: string, ...wines: unknown[]) => readSearch({ wines }, { ...NOW, query });

  it("übernimmt den Jahrgang nur, wenn er eingetippt wurde", () => {
    expect(search("Conterno Barolo 2016", BAROLO)[0]).toMatchObject({ vintage: 2016, info: { drinkUntil: 2046 } });
    expect(search("Conterno Barolo 16", BAROLO)[0].vintage).toBe(2016);
    for (const query of ["Conterno Barolo", "Conterno Barolo 2018", "Barolo 20160"]) {
      expect(search(query, BAROLO)[0]).toMatchObject({ vintage: null, info: { drinkFrom: null, drinkUntil: null } });
    }
  });

  it("behält bei mehreren Treffern die Wein-Info und zeigt höchstens vier", () => {
    const found = search("Barolo", ...Array.from({ length: 6 }, () => BAROLO));
    expect(found).toHaveLength(MAX_FOUND_WINES);
    expect(found.every((wine) => wine.info !== null)).toBe(true);
  });

  it("kommt mit Unsinn zurecht", () => {
    expect(readSearch(null, { ...NOW, query: "x" })).toEqual([]);
    expect(search("x", null, "Wein", {})).toEqual([]);
  });

  it("nimmt Eingetipptes ins leere Formular mit", () => {
    expect(typedWine("  Tignanello   2019 ")).toEqual({ name: "Tignanello", vintage: "2019" });
    expect(typedWine("Tignanello, 2019")).toEqual({ name: "Tignanello", vintage: "2019" });
    expect(typedWine("Bin 389")).toEqual({ name: "Bin 389", vintage: "" });
    expect(typedWine("2019")).toEqual({ name: "2019", vintage: "" });
    expect(typedWine("")).toEqual({ name: "", vintage: "" });
  });

  it("hat zu jedem Grund eine Meldung ohne Foto", () => {
    for (const reason of [...AI_FAILURES, "nothing", "upload"] as const) {
      expect(SEARCH_MESSAGES[reason]).toMatch(/selbst aus/);
      expect(SEARCH_MESSAGES[reason]).not.toMatch(/Foto|ß|!/);
    }
  });
});

describe("Wein-Info der KI lesen", () => {
  it("gibt ohne Jahrgang kein Trinkfenster zurück", () => {
    const info = readInfo(BAROLO.info, null);
    expect(info).toMatchObject({ drinkFrom: null, drinkUntil: null, servingTemp: "16–18 °C" });
  });

  it("lässt ein Trinkfenster vor dem Jahrgang weg", () => {
    expect(readInfo({ drink_from: 2010, drink_until: 2030 }, 2016)).toEqual({
      description: null,
      servingTemp: null,
      decant: null,
      food: [],
      taste: null,
      drinkFrom: null,
      drinkUntil: 2030,
    });
  });

  it("lässt ein verdrehtes Trinkfenster ganz weg", () => {
    expect(readInfo({ description: "Text.", drink_from: 2030, drink_until: 2025 }, 2016)).toMatchObject({
      drinkFrom: null,
      drinkUntil: null,
    });
  });

  it("nimmt nur ganze Jahre", () => {
    expect(readInfo({ description: "Text.", drink_from: 2026.5, drink_until: "bald" }, 2016)).toMatchObject({
      drinkFrom: null,
      drinkUntil: null,
    });
  });

  it("nennt höchstens fünf Gerichte", () => {
    const info = readInfo({ food: ["a", "b", "c", "d", "e", "f", "g"] }, null);
    expect(info?.food).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("ist leer, wenn die KI nichts weiss", () => {
    expect(readInfo(null, 2016)).toBeNull();
    expect(readInfo({}, 2016)).toBeNull();
    expect(
      readInfo({ description: null, serving_temp: "", decant: null, food: [], drink_from: null, drink_until: null }, 2016),
    ).toBeNull();
  });
});

describe("Auswahl «Welchen Wein meinst du?»", () => {
  it("nennt Name und Jahrgang, darunter Produzent und Herkunft", () => {
    expect(scannedTitle(scanned({ name: "Barolo", vintage: 2016, producer: "Conterno", region: "Piemont" }))).toEqual({
      title: "Barolo 2016",
      detail: "Conterno · Piemont",
    });
  });

  it("weicht ohne Namen auf Appellation, Rebsorte oder Produzent aus", () => {
    expect(scannedTitle(scanned({ name: null, appellation: "Pauillac" })).title).toBe("Pauillac");
    expect(scannedTitle(scanned({ name: null, grapes: ["Chasselas"] })).title).toBe("Chasselas");
    expect(scannedTitle(scanned({ name: null, producer: "Gantenbein", country: "Schweiz" }))).toEqual({
      title: "Gantenbein",
      detail: "Schweiz",
    });
  });
});

describe("Erkannten Wein ins Formular übernehmen", () => {
  const [barolo] = readScan({ wines: [BAROLO] }, NOW);

  it("füllt ein leeres Formular und merkt sich, was von der KI kommt", () => {
    const values = applyScan(emptyWineForm(["ort-1"]), barolo);
    expect(values).toMatchObject({
      producer: "Giacomo Conterno",
      name: "Barolo Cascina Francia",
      vintage: "2016",
      country: "Italien",
      region: "Piemont",
      appellation: "Barolo",
      grapes: "Nebbiolo",
      color: "rot",
      sparkling: false,
      sweet: false,
      oaked: "ja",
      infoServingTemp: "16–18 °C",
      infoFood: "Brasato, Trüffel-Risotto, Hartkäse",
      infoDrinkFrom: "2026",
      infoDrinkUntil: "2046",
      infoAi: true,
    });
    expect(values.aiFields).toEqual([
      "producer",
      "name",
      "vintage",
      "country",
      "region",
      "appellation",
      "grapes",
      "color",
      "oaked",
      "infoDescription",
      "infoServingTemp",
      "infoDecant",
      "infoFood",
      "infoTaste",
      "infoDrinkFrom",
      "infoDrinkUntil",
    ]);
  });

  it("ergibt mit einer Flasche einen Wein, der sich speichern lässt", () => {
    const values = applyScan(emptyWineForm(["ort-1"]), barolo);
    const parsed = parseWineForm(values, { mode: "create", locationIds: ["ort-1"], currentYear: 2026 });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.wine).toMatchObject({ name: "Barolo Cascina Francia", vintage: 2016, oaked: true });
    expect(parsed.info).toMatchObject({ info_source: "ki", info_drink_from: 2026, info_drink_until: 2046 });
  });

  it("überschreibt nichts, was von Hand eingetragen wurde", () => {
    const typed = { ...emptyWineForm(["ort-1"]), name: "Mein Barolo", vintage: "2015", color: "rot" as const };
    const values = applyScan(typed, barolo);
    expect(values.name).toBe("Mein Barolo");
    expect(values.vintage).toBe("2015");
    expect(values.producer).toBe("Giacomo Conterno");
    expect(values.aiFields).not.toContain("name");
    expect(values.aiFields).not.toContain("vintage");
    expect(values.aiFields).not.toContain("color");
  });

  it("ersetzt bei einem zweiten Foto, was vom ersten kam", () => {
    const first = applyScan(emptyWineForm(["ort-1"]), barolo);
    const second = applyScan(first, scanned({ name: "Fendant", color: "weiss", grapes: ["Chasselas"] }));
    expect(second).toMatchObject({ name: "Fendant", color: "weiss", grapes: "Chasselas", producer: "", vintage: "" });
    // Was der zweite Wein nicht nennt, ist wieder leer und nicht mehr markiert.
    expect(second.aiFields).toEqual(["name", "grapes", "color", "infoDescription", "infoServingTemp", "infoDecant", "infoFood", "infoTaste", "infoDrinkFrom", "infoDrinkUntil"]);
  });

  it("lässt eine von Hand geschriebene Wein-Info stehen", () => {
    const typed = { ...emptyWineForm(["ort-1"]), infoDescription: "Vom Winzer persönlich empfohlen." };
    const values = applyScan(typed, barolo);
    expect(values.infoDescription).toBe("Vom Winzer persönlich empfohlen.");
    expect(values.infoServingTemp).toBe("");
    expect(values.infoAi).toBe(false);
    expect(values.aiFields).not.toContain("infoServingTemp");
    expect(values.name).toBe("Barolo Cascina Francia");
  });

  it("kreuzt ohne Angabe der KI nichts an", () => {
    const values = applyScan(emptyWineForm(["ort-1"]), scanned({ sparkling: null, sweet: null, oaked: false }));
    expect(values).toMatchObject({ sparkling: false, sweet: false, oaked: "" });
    expect(values.aiFields).toEqual(["name"]);
    expect(values.infoAi).toBe(false);
  });

  it("lässt Bestand, Preis und Notizen in Ruhe", () => {
    const stock = [{ locationId: "ort-1", count: "3", detail: "Regal 2" }];
    const typed = { ...emptyWineForm(["ort-1"]), purchasePrice: "45", notes: "Geschenk von Paul", stock };
    const values = applyScan(typed, barolo);
    expect(values).toMatchObject({ purchasePrice: "45", notes: "Geschenk von Paul", stock, photoPath: "" });
  });
});

describe("Antwort von /api/scan lesen", () => {
  it("liest die Weine so, wie der Server sie geprüft hat", () => {
    const wines = readScan({ wines: [BAROLO] }, NOW);
    const sent: unknown = JSON.parse(JSON.stringify({ ok: true, wines }));
    expect(readScanResponse(sent, NOW)).toEqual({ ok: true, wines });
  });

  it("gibt den Grund eines Fehlers weiter", () => {
    for (const reason of AI_FAILURES) {
      expect(readScanResponse({ ok: false, reason }, NOW)).toEqual({ ok: false, reason });
    }
  });

  it("macht aus allem anderen einen gewöhnlichen Fehler", () => {
    for (const raw of [null, "<html>", {}, { ok: "ja" }, { ok: false, reason: "geheim" }, { error: "unauthorized" }]) {
      expect(readScanResponse(raw, NOW)).toEqual({ ok: false, reason: "failed" });
    }
  });

  it("glaubt auch dem eigenen Server nichts Unbrauchbares", () => {
    expect(readScanResponse({ ok: true, wines: [{ name: 7 }, { name: "Dôle", vintage: 3000 }] }, NOW)).toEqual({
      ok: true,
      wines: [expect.objectContaining({ name: "Dôle", vintage: null })],
    });
  });
});

describe("Meldungen zum Scan", () => {
  it("gibt es für jeden Fall, ohne Ausrufezeichen und ohne Eszett", () => {
    for (const key of [...AI_FAILURES, "nothing", "upload"] as const) {
      const message = SCAN_MESSAGES[key];
      expect(message.length).toBeGreaterThan(30);
      expect(message).not.toMatch(/[!ß]/);
      // Jede Meldung sagt, wie es weitergeht (SPEC §6: nie blockieren).
      expect(message).toMatch(/von Hand/);
    }
  });
});

describe("Meldungen zum Scan im Glas-Finder", () => {
  it("führen immer zum Eintippen, ohne Ausrufezeichen und ohne Eszett", () => {
    for (const key of [...AI_FAILURES, "nothing", "upload"] as const) {
      expect(FINDER_SCAN_MESSAGES[key]).not.toMatch(/[!ß]/);
      expect(FINDER_SCAN_MESSAGES[key]).toMatch(/tippe/);
    }
  });
});

describe("Meldungen zur Wein-Info", () => {
  it("gibt es für jeden Fall, ohne Ausrufezeichen und ohne Eszett", () => {
    for (const key of [...AI_FAILURES, "nothing"] as const) {
      expect(INFO_MESSAGES[key].length).toBeGreaterThan(30);
      expect(INFO_MESSAGES[key]).not.toMatch(/[!ß]/);
    }
  });
});

describe("Champagner vom Etikett", () => {
  const read = (fields: Record<string, unknown>) => readScan({ wines: [{ name: "Brut Réserve", ...fields }] }, NOW)[0];

  it("ist weiss und Schaumwein, auch wenn die KI die Farbe nicht erkennt oder rot nennt", () => {
    for (const color of ["unbekannt", "rot", "weiss"]) {
      expect(read({ appellation: "Champagne", color, sparkling: null })).toMatchObject({ color: "weiss", sparkling: true });
    }
    expect(read({ region: "Champagne", color: "unbekannt" })).toMatchObject({ color: "weiss", sparkling: true });
  });

  it("ist rosé, wenn es dasteht oder die KI es sagt", () => {
    expect(read({ name: "Brut Rosé", appellation: "Champagne", color: "unbekannt" }).color).toBe("rose");
    expect(read({ appellation: "Champagne", color: "rose" }).color).toBe("rose");
  });

  it("gilt nicht für andere Weine", () => {
    expect(read({ appellation: "Coteaux Champenois", region: "Champagne", color: "rot", sparkling: false })).toMatchObject({ color: "rot", sparkling: false });
    expect(read({ appellation: "Prosecco", color: "unbekannt" }).color).toBeNull();
  });
});
