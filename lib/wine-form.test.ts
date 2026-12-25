import { describe, expect, it } from "vitest";

import {
  FORM_MESSAGES,
  MAX_GRAPES,
  coerceStockBaseline,
  coerceWineFormValues,
  emptyWineForm,
  formatDraftTime,
  glassInputFromForm,
  parseCount,
  parseDraft,
  parseFood,
  parseGrapes,
  parsePrice,
  parseWineForm,
  parseWishForm,
  sameFormValues,
  sameInfo,
  serializeDraft,
  stockChanges,
  wineToFormValues,
  wishToCellarValues,
  wishToFormValues,
  type WishForForm,
  type WineFormValues,
} from "./wine-form";

const UETIKON = "11111111-1111-4111-8111-111111111111";
const BERN = "22222222-2222-4222-8222-222222222222";
const LOCATIONS = [UETIKON, BERN];
const OPTIONS = { mode: "create", locationIds: LOCATIONS, currentYear: 2026 } as const;

/** Ein gültig ausgefülltes Formular; einzelne Felder lassen sich überschreiben. */
function form(overrides: Partial<WineFormValues> = {}): WineFormValues {
  return {
    ...emptyWineForm(LOCATIONS),
    name: "Pauillac",
    color: "rot",
    ...overrides,
  };
}

function errorsOf(values: WineFormValues, options: Parameters<typeof parseWineForm>[1] = OPTIONS) {
  const result = parseWineForm(values, options);
  return result.ok ? {} : result.errors;
}

describe("Leeres Formular", () => {
  it("beginnt mit einer Flasche am ersten Lagerort, gekauft, ohne Farbe", () => {
    const values = emptyWineForm(LOCATIONS);
    expect(values.stock).toEqual([{ locationId: UETIKON, count: "1", detail: "" }]);
    expect(values.sourceType).toBe("gekauft");
    expect(values.color).toBe("");
    expect(values.glass).toBe("");
  });

  it("verlangt nur den Namen und die Farbe", () => {
    expect(errorsOf(emptyWineForm(LOCATIONS))).toEqual({
      name: FORM_MESSAGES.name,
      color: FORM_MESSAGES.color,
    });
    expect(parseWineForm(form(), OPTIONS).ok).toBe(true);
  });
});

describe("Rebsorten lesen", () => {
  it("trennt bei Komma, Strichpunkt, Schrägstrich, «+», «&», «und» und Zeilenumbruch", () => {
    expect(parseGrapes("Cabernet Sauvignon, Merlot; Petit Verdot")).toEqual([
      "Cabernet Sauvignon",
      "Merlot",
      "Petit Verdot",
    ]);
    expect(parseGrapes("Grenache / Syrah + Mourvèdre & Cinsault")).toEqual([
      "Grenache",
      "Syrah",
      "Mourvèdre",
      "Cinsault",
    ]);
    expect(parseGrapes("Merlot und Cabernet Franc\nMalbec")).toEqual([
      "Merlot",
      "Cabernet Franc",
      "Malbec",
    ]);
  });

  it("behält die Reihenfolge: die erste Sorte ist die Hauptsorte", () => {
    expect(parseGrapes("Sangiovese, Canaiolo")[0]).toBe("Sangiovese");
  });

  it("lässt Prozentangaben vom Etikett weg", () => {
    expect(parseGrapes("Merlot 60 %, Cabernet Franc 40%")).toEqual(["Merlot", "Cabernet Franc"]);
    expect(parseGrapes("70% Grenache, 30 % Syrah")).toEqual(["Grenache", "Syrah"]);
    expect(parseGrapes("Chasselas (100 %)")).toEqual(["Chasselas"]);
    expect(parseGrapes("Merlot 62,5 %")).toEqual(["Merlot"]);
    expect(parseGrapes("60 % Merlot 40 % Cabernet Franc")).toEqual(["Merlot", "Cabernet Franc"]);
  });

  it("nennt jede Sorte nur einmal, egal wie sie geschrieben ist", () => {
    expect(parseGrapes("Syrah, syrah, SYRAH")).toEqual(["Syrah"]);
    expect(parseGrapes("Mourvèdre, Mourvedre")).toEqual(["Mourvèdre"]);
  });

  it("trennt Namen mit Bindestrich und «und» im Wort nicht", () => {
    expect(parseGrapes("Riesling-Silvaner")).toEqual(["Riesling-Silvaner"]);
    expect(parseGrapes("Gutedel, Burgunder")).toEqual(["Gutedel", "Burgunder"]);
  });

  it("macht aus leerem oder nur getrenntem Text keine Sorte", () => {
    expect(parseGrapes("")).toEqual([]);
    expect(parseGrapes(" , ; / ")).toEqual([]);
    expect(parseGrapes("100 %")).toEqual([]);
  });
});

describe("Preis lesen", () => {
  it("versteht Punkt und Komma", () => {
    expect(parsePrice("24.50")).toBe(24.5);
    expect(parsePrice("24,50")).toBe(24.5);
    expect(parsePrice("24")).toBe(24);
    expect(parsePrice("24.5")).toBe(24.5);
    expect(parsePrice("0.95")).toBe(0.95);
    expect(parsePrice(".95")).toBe(0.95);
  });

  it("versteht Schweizer Schreibweisen", () => {
    expect(parsePrice("24.-")).toBe(24);
    expect(parsePrice("24.–")).toBe(24);
    expect(parsePrice("CHF 24.50")).toBe(24.5);
    expect(parsePrice("Fr. 24.50")).toBe(24.5);
    expect(parsePrice("24.50 CHF")).toBe(24.5);
    expect(parsePrice("1'250.00")).toBe(1250);
    expect(parsePrice("1’250.50")).toBe(1250.5);
    expect(parsePrice("1 250,50")).toBe(1250.5);
    expect(parsePrice("1.250,50")).toBe(1250.5);
  });

  it("gibt für ein leeres Feld keinen Preis", () => {
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("   ")).toBeNull();
    expect(parsePrice("CHF")).toBeNull();
  });

  it("weist Unlesbares zurück statt zu raten", () => {
    for (const input of ["abc", "24.505", "1.250", "-5", "12 Franken 50", ".", "1e3", "24.5.5x"]) {
      expect(parsePrice(input), input).toBe("ungültig");
    }
  });

  it("weist Beträge zurück, die nicht in die Datenbank passen", () => {
    expect(parsePrice("999999.99")).toBe(999999.99);
    expect(parsePrice("1000000")).toBe("ungültig");
  });
});

describe("Anzahl lesen", () => {
  it("nimmt ganze Zahlen von 0 bis 9999", () => {
    expect(parseCount("0")).toBe(0);
    expect(parseCount(" 6 ")).toBe(6);
    expect(parseCount("012")).toBe(12);
    expect(parseCount("9999")).toBe(9999);
  });

  it("weist alles andere zurück", () => {
    for (const input of ["", "-1", "1.5", "1,5", "10000", "sechs", "6 Flaschen"]) {
      expect(parseCount(input), input).toBeNull();
    }
  });
});

describe("Formular prüfen", () => {
  it("räumt Texte auf und macht leere Felder zu «keine Angabe»", () => {
    const result = parseWineForm(
      form({
        producer: "  Château   Lynch-Bages ",
        name: " Pauillac ",
        vintage: " 2015 ",
        country: "",
        region: "   ",
        appellation: "Pauillac",
        grapes: "Cabernet Sauvignon, Merlot",
        notes: "  Geschenk zum 60.\r\nNoch liegen lassen.  ",
      }),
      OPTIONS,
    );
    expect(result).toMatchObject({
      ok: true,
      wine: {
        producer: "Château Lynch-Bages",
        name: "Pauillac",
        vintage: 2015,
        country: null,
        region: null,
        appellation: "Pauillac",
        grapes: ["Cabernet Sauvignon", "Merlot"],
        notes: "Geschenk zum 60.\nNoch liegen lassen.",
      },
    });
  });

  it("verlangt einen Jahrgang mit vier Ziffern in einem möglichen Bereich", () => {
    expect(errorsOf(form({ vintage: "15" })).vintage).toBe(FORM_MESSAGES.vintageFormat);
    expect(errorsOf(form({ vintage: "zwanzig" })).vintage).toBe(FORM_MESSAGES.vintageFormat);
    expect(errorsOf(form({ vintage: "1799" })).vintage).toBe(FORM_MESSAGES.vintageRange);
    expect(errorsOf(form({ vintage: "2028" })).vintage).toBe(FORM_MESSAGES.vintageRange);
    // Das kommende Jahr ist erlaubt: Auf der Südhalbkugel wird früh gelesen und abgefüllt.
    expect(errorsOf(form({ vintage: "2027" })).vintage).toBeUndefined();
    expect(errorsOf(form({ vintage: "" })).vintage).toBeUndefined();
  });

  it("übersetzt die Schalter zur Art des Weins", () => {
    const result = parseWineForm(form({ color: "weiss", sparkling: true, sweet: true, oaked: "nein" }), OPTIONS);
    expect(result).toMatchObject({
      ok: true,
      wine: { color: "weiss", sparkling: true, sweet: true, oaked: false },
    });
    expect(parseWineForm(form({ oaked: "ja" }), OPTIONS)).toMatchObject({ wine: { oaked: true } });
    expect(parseWineForm(form({ oaked: "" }), OPTIONS)).toMatchObject({ wine: { oaked: null } });
  });

  it("speichert bei «gekauft» nur Händler und Preis", () => {
    const result = parseWineForm(
      form({ sourceType: "gekauft", purchasedAt: "Mövenpick", purchasePrice: "89.-", giftFrom: "Onkel Paul" }),
      OPTIONS,
    );
    expect(result).toMatchObject({
      ok: true,
      wine: { source_type: "gekauft", purchased_at: "Mövenpick", purchase_price: 89, gift_from: null },
    });
  });

  it("speichert bei «geschenkt» nur, von wem", () => {
    const result = parseWineForm(
      form({ sourceType: "geschenkt", purchasedAt: "Mövenpick", purchasePrice: "kein Preis", giftFrom: "Onkel Paul" }),
      OPTIONS,
    );
    // Der unlesbare Preis stört nicht: Das Feld ist bei «geschenkt» ausgeblendet.
    expect(result).toMatchObject({
      ok: true,
      wine: { source_type: "geschenkt", purchased_at: null, purchase_price: null, gift_from: "Onkel Paul" },
    });
  });

  it("meldet einen unlesbaren Preis", () => {
    expect(errorsOf(form({ purchasePrice: "teuer" })).purchasePrice).toBe(FORM_MESSAGES.price);
  });

  it("nimmt eine Bewertung von 1 bis 5 Sternen, sonst keine", () => {
    expect(parseWineForm(form({ rating: 4 }), OPTIONS)).toMatchObject({ wine: { rating: 4 } });
    expect(parseWineForm(form({ rating: 0 }), OPTIONS)).toMatchObject({ wine: { rating: null } });
    expect(parseWineForm(form({ rating: 9 }), OPTIONS)).toMatchObject({ wine: { rating: null } });
  });

  it("meldet zu lange Texte und zu viele Rebsorten", () => {
    expect(errorsOf(form({ name: "x".repeat(201) })).name).toContain("höchstens 200 Zeichen");
    expect(errorsOf(form({ notes: "x".repeat(4001) })).notes).toContain("höchstens 4000 Zeichen");
    const many = Array.from({ length: MAX_GRAPES + 1 }, (_, index) => `Sorte ${index}`).join(", ");
    expect(errorsOf(form({ grapes: many })).grapes).toBe(FORM_MESSAGES.grapes);
    expect(errorsOf(form({ grapes: "x".repeat(61) })).grapes).toContain("höchstens 60 Zeichen");
  });

  it("reicht die Wahl des Glases durch und merkt nur eine Wahl von Hand", () => {
    expect(parseWineForm(form({ glass: "", rememberGlass: true }), OPTIONS)).toMatchObject({
      glass: "",
      rememberGlass: false,
    });
    expect(parseWineForm(form({ glass: "pinot_noir", rememberGlass: true }), OPTIONS)).toMatchObject({
      glass: "pinot_noir",
      rememberGlass: true,
    });
  });
});

describe("Bestand prüfen", () => {
  it("liest Lagerort, Anzahl und die genaue Stelle", () => {
    const result = parseWineForm(
      form({
        stock: [
          { locationId: UETIKON, count: "4", detail: " Keller,  Regal 2 " },
          { locationId: BERN, count: "2", detail: "" },
        ],
      }),
      OPTIONS,
    );
    expect(result).toMatchObject({
      ok: true,
      stock: [
        { location_id: UETIKON, bottle_count: 4, location_detail: "Keller, Regal 2" },
        { location_id: BERN, bottle_count: 2, location_detail: null },
      ],
    });
  });

  it("verlangt beim Erfassen mindestens eine Flasche", () => {
    expect(errorsOf(form({ stock: [{ locationId: UETIKON, count: "0", detail: "" }] })).stock).toBe(
      FORM_MESSAGES.stockNone,
    );
    expect(errorsOf(form({ stock: [] })).stock).toBe(FORM_MESSAGES.stockMissing);
  });

  it("erlaubt beim Bearbeiten auch null Flaschen: Der Wein ist dann ausgetrunken", () => {
    const edit = { ...OPTIONS, mode: "edit" } as const;
    expect(parseWineForm(form({ stock: [{ locationId: UETIKON, count: "0", detail: "" }] }), edit).ok).toBe(true);
    expect(parseWineForm(form({ stock: [] }), edit)).toMatchObject({ ok: true, stock: [] });
  });

  it("meldet bei der betroffenen Zeile, was nicht stimmt", () => {
    const errors = errorsOf(
      form({
        stock: [
          { locationId: UETIKON, count: "4", detail: "" },
          { locationId: UETIKON, count: "2", detail: "" },
          { locationId: BERN, count: "viele", detail: "" },
          { locationId: "33333333-3333-4333-8333-333333333333", count: "1", detail: "" },
          { locationId: "", count: "1", detail: "" },
        ],
      }),
    );
    expect(errors).toEqual({
      "stock.1": FORM_MESSAGES.rowTwice,
      "stock.2": FORM_MESSAGES.rowCount,
      "stock.3": FORM_MESSAGES.rowLocation,
      "stock.4": FORM_MESSAGES.rowLocation,
    });
  });

  it("meldet eine leere Anzahl bei der Zeile und nicht zusätzlich beim ganzen Bestand", () => {
    expect(errorsOf(form({ stock: [{ locationId: UETIKON, count: "", detail: "" }] }))).toEqual({
      "stock.0": FORM_MESSAGES.rowCount,
    });
  });
});

describe("Fremde Daten", () => {
  it("macht aus Unsinn ein leeres, gültig geformtes Formular", () => {
    for (const raw of [null, undefined, 42, "text", [], { stock: "nein", rating: "5", color: "blau" }]) {
      const values = coerceWineFormValues(raw);
      expect(values.name).toBe("");
      expect(values.color).toBe("");
      expect(values.stock).toEqual([]);
      expect(values.rating).toBe(0);
      expect(values.sourceType).toBe("gekauft");
    }
  });

  it("übernimmt nur bekannte Felder mit dem richtigen Typ", () => {
    const values = coerceWineFormValues({
      name: "Dôle",
      color: "rot",
      sparkling: "ja",
      sweet: true,
      oaked: "vielleicht",
      rating: 3.6,
      glass: "sektglas",
      rememberGlass: 1,
      user_id: "fremd",
      stock: [{ locationId: UETIKON, count: 6, detail: null }, "kaputt"],
    });
    expect(values).toMatchObject({
      name: "Dôle",
      color: "rot",
      sparkling: false,
      sweet: true,
      oaked: "",
      rating: 4,
      glass: "",
      rememberGlass: false,
      stock: [
        { locationId: UETIKON, count: "", detail: "" },
        { locationId: "", count: "", detail: "" },
      ],
    });
    expect(values).not.toHaveProperty("user_id");
  });

  it("liest den Bestand vom Öffnen des Formulars nur, wenn er vollständig ist", () => {
    expect(
      coerceStockBaseline([
        { locationId: UETIKON, count: 4, detail: "Regal 2" },
        { locationId: BERN, count: -1, detail: "" },
        { locationId: BERN, count: "2" },
        { count: 2 },
        null,
      ]),
    ).toEqual([{ locationId: UETIKON, count: 4, detail: "Regal 2" }]);
    expect(coerceStockBaseline("nichts")).toEqual([]);
  });
});

describe("Glas-Empfehlung live", () => {
  it("gibt es erst, wenn die Farbe gewählt ist", () => {
    expect(glassInputFromForm(emptyWineForm(LOCATIONS))).toBeNull();
  });

  it("reicht alles weiter, was die Zuordnung braucht", () => {
    expect(
      glassInputFromForm(
        form({
          name: "Reserve",
          appellation: "Barolo",
          region: "Piemont",
          country: "Italien",
          grapes: "Nebbiolo 100 %",
          color: "rot",
          oaked: "ja",
        }),
      ),
    ).toEqual({
      name: "Reserve",
      appellation: "Barolo",
      region: "Piemont",
      country: "Italien",
      grapes: ["Nebbiolo"],
      color: "rot",
      sparkling: false,
      sweet: false,
      oaked: true,
    });
  });
});

describe("Bearbeiten", () => {
  const wine = {
    producer: "Domaine de la Côte",
    name: "Petite Arvine",
    vintage: 2022,
    country: "Schweiz",
    region: "Wallis",
    appellation: null,
    grapes: ["Petite Arvine"],
    color: "weiss",
    sparkling: false,
    sweet: false,
    oaked: null,
    source_type: "gekauft",
    purchased_at: "Weingut",
    purchase_price: 1250,
    gift_from: null,
    rating: 4,
    notes: null,
    glass: "riesling",
    glass_source: "riedel_liste",
    label_photo_path: null,
    info_description: null,
    info_serving_temp: null,
    info_decant: null,
    info_food: [] as string[],
    info_taste: null,
    info_drink_from: null,
    info_drink_until: null,
    info_source: null,
  } as const;

  it("füllt das Formular mit dem gespeicherten Wein", () => {
    const values = wineToFormValues({ ...wine, grapes: [...wine.grapes] }, [
      { locationId: UETIKON, count: 4, detail: "Regal 2" },
      { locationId: BERN, count: 0, detail: "" },
    ]);
    expect(values).toMatchObject({
      producer: "Domaine de la Côte",
      vintage: "2022",
      appellation: "",
      grapes: "Petite Arvine",
      oaked: "",
      purchasePrice: "1’250.00",
      rating: 4,
      glass: "",
      stock: [{ locationId: UETIKON, count: "4", detail: "Regal 2" }],
    });
  });

  it("gibt beim Speichern wieder, was geladen wurde", () => {
    const values = wineToFormValues({ ...wine, grapes: [...wine.grapes] }, [
      { locationId: UETIKON, count: 4, detail: "Regal 2" },
    ]);
    const result = parseWineForm(values, { ...OPTIONS, mode: "edit" });
    expect(result).toMatchObject({
      ok: true,
      wine: { purchase_price: 1250, vintage: 2022, grapes: ["Petite Arvine"], oaked: null },
    });
  });

  it("behält nur ein von Hand gewähltes Glas als Wahl", () => {
    const manual = wineToFormValues({ ...wine, grapes: [...wine.grapes], glass_source: "manuell" }, []);
    expect(manual.glass).toBe("riesling");
    const rule = wineToFormValues({ ...wine, grapes: [...wine.grapes], glass_source: "eigene_regel" }, []);
    expect(rule.glass).toBe("");
  });

  it("zeigt einen Ort ohne Flaschen nur, wenn dazu etwas notiert ist", () => {
    const values = wineToFormValues({ ...wine, grapes: [...wine.grapes] }, [
      { locationId: UETIKON, count: 0, detail: "Regal 2" },
      { locationId: BERN, count: 0, detail: " " },
    ]);
    expect(values.stock).toEqual([{ locationId: UETIKON, count: "0", detail: "Regal 2" }]);
  });
});

describe("Änderungen am Bestand", () => {
  const baseline = [
    { locationId: UETIKON, count: 4, detail: "Regal 2" },
    { locationId: BERN, count: 2, detail: "" },
  ];

  it("schickt nichts, wenn nichts geändert wurde", () => {
    expect(
      stockChanges(
        [
          { location_id: UETIKON, bottle_count: 4, location_detail: "Regal 2" },
          { location_id: BERN, bottle_count: 2, location_detail: null },
        ],
        baseline,
      ),
    ).toEqual([]);
  });

  it("lässt eine unveränderte Anzahl in Ruhe, auch wenn die Stelle neu ist", () => {
    // Auf dem anderen Gerät kann inzwischen eine Flasche entnommen worden sein.
    expect(
      stockChanges(
        [
          { location_id: UETIKON, bottle_count: 4, location_detail: "Regal 3" },
          { location_id: BERN, bottle_count: 2, location_detail: null },
        ],
        baseline,
      ),
    ).toEqual([{ location_id: UETIKON, bottle_count: null, location_detail: "Regal 3" }]);
  });

  it("schickt eine geänderte Anzahl samt der Stelle", () => {
    expect(
      stockChanges(
        [
          { location_id: UETIKON, bottle_count: 6, location_detail: "Regal 2" },
          { location_id: BERN, bottle_count: 2, location_detail: null },
        ],
        baseline,
      ),
    ).toEqual([{ location_id: UETIKON, bottle_count: 6, location_detail: "Regal 2" }]);
  });

  it("setzt eine entfernte Zeile auf null Flaschen", () => {
    expect(
      stockChanges([{ location_id: UETIKON, bottle_count: 4, location_detail: "Regal 2" }], baseline),
    ).toEqual([{ location_id: BERN, bottle_count: 0, location_detail: null }]);
  });

  it("legt einen neuen Ort an", () => {
    expect(
      stockChanges(
        [{ location_id: BERN, bottle_count: 3, location_detail: "Kühlschrank" }],
        [{ locationId: UETIKON, count: 0, detail: "" }],
      ),
    ).toEqual([{ location_id: BERN, bottle_count: 3, location_detail: "Kühlschrank" }]);
  });
});

describe("Entwurf", () => {
  const saved = new Date(2026, 11, 21, 14, 32);

  it("kommt so zurück, wie er gesichert wurde", () => {
    const values = form({ producer: "Gantenbein", notes: "Zeile 1\nZeile 2", rating: 5 });
    const draft = parseDraft(serializeDraft(values, saved), LOCATIONS);
    expect(draft?.values).toEqual(values);
    expect(draft?.savedAt).toBe(saved.toISOString());
  });

  it("ist bei unlesbarem Inhalt einfach nicht da", () => {
    expect(parseDraft(null, LOCATIONS)).toBeNull();
    expect(parseDraft("", LOCATIONS)).toBeNull();
    expect(parseDraft("{kaputt", LOCATIONS)).toBeNull();
    expect(parseDraft("42", LOCATIONS)).toBeNull();
    expect(parseDraft(JSON.stringify({ version: 99, savedAt: saved.toISOString(), values: form() }), LOCATIONS)).toBeNull();
    expect(parseDraft(JSON.stringify({ version: 1, savedAt: "gestern", values: form() }), LOCATIONS)).toBeNull();
  });

  it("verliert Zeilen mit Lagerorten, die es nicht mehr gibt", () => {
    const values = form({
      stock: [
        { locationId: "33333333-3333-4333-8333-333333333333", count: "6", detail: "" },
        { locationId: BERN, count: "2", detail: "" },
      ],
    });
    expect(parseDraft(serializeDraft(values, saved), LOCATIONS)?.values.stock).toEqual([
      { locationId: BERN, count: "2", detail: "" },
    ]);
    // Bleibt keine Zeile übrig, beginnt der Bestand wie im leeren Formular.
    expect(parseDraft(serializeDraft(values, saved), [UETIKON])?.values.stock).toEqual([
      { locationId: UETIKON, count: "1", detail: "" },
    ]);
  });

  it("erkennt, ob sich gegenüber dem leeren Formular etwas geändert hat", () => {
    expect(sameFormValues(emptyWineForm(LOCATIONS), emptyWineForm(LOCATIONS))).toBe(true);
    expect(sameFormValues(emptyWineForm(LOCATIONS), form())).toBe(false);
    expect(sameFormValues(form({ sweet: true }), form())).toBe(false);
  });

  it("sagt in Worten, von wann er ist", () => {
    const iso = saved.toISOString();
    expect(formatDraftTime(iso, new Date(2026, 11, 21, 14, 40))).toBe("heute um 14:32 Uhr");
    expect(formatDraftTime(iso, new Date(2026, 11, 22, 0, 5))).toBe("gestern um 14:32 Uhr");
    expect(formatDraftTime(iso, new Date(2026, 11, 24, 9, 0))).toBe("am 21.12. um 14:32 Uhr");
    expect(formatDraftTime(new Date(2026, 0, 5, 8, 5).toISOString(), new Date(2026, 0, 5, 9, 0))).toBe(
      "heute um 08:05 Uhr",
    );
  });
});

describe("Wein-Info im Formular", () => {
  const info = {
    infoDescription: "  Kräftiger Rotwein mit reifer Frucht.\r\nLange im Abgang.  ",
    infoServingTemp: " 16–18 °C ",
    infoDecant: "1 Stunde dekantieren",
    infoFood: "Lamm, Rindsbraten; Hartkäse\nlamm",
    infoDrinkFrom: "2026",
    infoDrinkUntil: "2034",
  };

  it("liest die sechs Angaben", () => {
    const result = parseWineForm(form({ ...info, infoAi: true }), OPTIONS);
    expect(result.ok && result.info).toEqual({
      info_description: "Kräftiger Rotwein mit reifer Frucht.\nLange im Abgang.",
      info_serving_temp: "16–18 °C",
      info_decant: "1 Stunde dekantieren",
      info_food: ["Lamm", "Rindsbraten", "Hartkäse"],
      info_taste: null,
      info_drink_from: 2026,
      info_drink_until: 2034,
      info_source: "ki",
    });
  });

  it("ohne Angaben gibt es keine Wein-Info – auch wenn sie als KI-Einschätzung vermerkt war", () => {
    const result = parseWineForm(form({ infoAi: true }), OPTIONS);
    expect(result.ok && result.info).toEqual({
      info_description: null,
      info_serving_temp: null,
      info_decant: null,
      info_food: [],
      info_taste: null,
      info_drink_from: null,
      info_drink_until: null,
      info_source: null,
    });
  });

  it("von Hand geschrieben oder geändert heisst «bearbeitet»", () => {
    const result = parseWineForm(form({ infoServingTemp: "kühl" }), OPTIONS);
    expect(result.ok && result.info.info_source).toBe("bearbeitet");
  });

  it("nimmt ein halbes Trinkfenster an", () => {
    const result = parseWineForm(form({ infoDrinkUntil: "2030" }), OPTIONS);
    expect(result.ok && [result.info.info_drink_from, result.info.info_drink_until]).toEqual([null, 2030]);
  });

  it("prüft die Jahre des Trinkfensters", () => {
    expect(errorsOf(form({ infoDrinkFrom: "26" }))).toEqual({ infoDrinkFrom: FORM_MESSAGES.drinkFormat });
    expect(errorsOf(form({ infoDrinkUntil: "bald" }))).toEqual({ infoDrinkUntil: FORM_MESSAGES.drinkFormat });
    expect(errorsOf(form({ infoDrinkFrom: "1700" }))).toEqual({ infoDrinkFrom: FORM_MESSAGES.drinkRange });
    expect(errorsOf(form({ infoDrinkFrom: "2034", infoDrinkUntil: "2030" }))).toEqual({
      infoDrinkUntil: FORM_MESSAGES.drinkOrder,
    });
    expect(errorsOf(form({ infoDrinkFrom: "2030", infoDrinkUntil: "2030" }))).toEqual({});
  });

  it("begrenzt Länge und Zahl der Angaben", () => {
    expect(errorsOf(form({ infoDescription: "x".repeat(1001) }))).toHaveProperty("infoDescription");
    expect(errorsOf(form({ infoFood: "a,b,c,d,e,f,g,h,i" }))).toEqual({ infoFood: FORM_MESSAGES.food });
    expect(errorsOf(form({ infoFood: "x".repeat(61) }))).toHaveProperty("infoFood");
    expect(errorsOf(form({ infoFood: "a,b,c,d,e,f,g,h" }))).toEqual({});
  });

  it("Gerichte: getrennt mit Komma, Strichpunkt oder Zeilenumbruch, jedes nur einmal", () => {
    expect(parseFood("Lamm,  Wild ;Käse\nLAMM, ")).toEqual(["Lamm", "Wild", "Käse"]);
    expect(parseFood(" , ; ")).toEqual([]);
    // «und» gehört zum Gericht: «Käse und Brot» ist eines
    expect(parseFood("Käse und Brot")).toEqual(["Käse und Brot"]);
  });

  it("merkt, ob die Wein-Info geändert wurde", () => {
    const before = form(info);
    expect(sameInfo(before, { ...before, infoServingTemp: "16–18 °C" })).toBe(true);
    expect(sameInfo(before, { ...before, name: "Anderer Name" })).toBe(true);
    expect(sameInfo(before, { ...before, infoDecant: "" })).toBe(false);
  });

  it("füllt das Formular mit der gespeicherten Wein-Info und dem Foto", () => {
    const values = wineToFormValues(
      {
        producer: null,
        name: "Barolo",
        vintage: 2019,
        country: null,
        region: null,
        appellation: null,
        grapes: [],
        color: "rot",
        sparkling: false,
        sweet: false,
        oaked: null,
        source_type: "gekauft",
        purchased_at: null,
        purchase_price: null,
        gift_from: null,
        rating: null,
        notes: null,
        glass: "pinot_noir",
        glass_source: "riedel_liste",
        label_photo_path: "konto/foto.jpg",
        info_description: "Kräftig.",
        info_serving_temp: "18 °C",
        info_decant: null,
        info_food: ["Trüffel", "Brasato"],
        info_taste: null,
        info_drink_from: 2027,
        info_drink_until: null,
        info_source: "ki",
      },
      [],
    );
    expect(values).toMatchObject({
      photoPath: "konto/foto.jpg",
      infoDescription: "Kräftig.",
      infoServingTemp: "18 °C",
      infoDecant: "",
      infoFood: "Trüffel, Brasato",
      infoDrinkFrom: "2027",
      infoDrinkUntil: "",
      infoAi: true,
      aiFields: [],
    });
  });

  it("fremde Daten: unbekannte Markierungen fallen weg, das Foto bleibt Text", () => {
    const values = coerceWineFormValues({
      photoPath: 42,
      infoAi: "ja",
      aiFields: ["name", "passwort", 7, "infoFood"],
      infoDrinkFrom: 2030,
    });
    expect(values.photoPath).toBe("");
    expect(values.infoAi).toBe(false);
    expect(values.aiFields).toEqual(["name", "infoFood"]);
    expect(values.infoDrinkFrom).toBe("");
  });

  it("ein Entwurf aus der Zeit vor dem Etikett-Scan lässt sich weiter lesen", () => {
    const old = { ...form({ name: "Alt" }) } as Record<string, unknown>;
    for (const key of ["photoPath", "infoDescription", "infoAi", "aiFields"]) delete old[key];
    const json = JSON.stringify({ version: 1, savedAt: "2026-12-01T10:00:00.000Z", values: old });
    const draft = parseDraft(json, LOCATIONS);
    expect(draft?.values.name).toBe("Alt");
    expect(draft?.values.photoPath).toBe("");
    expect(draft?.values.aiFields).toEqual([]);
  });
});

describe("Merkliste", () => {
  const YEAR = { currentYear: 2026 };
  const blank = () => emptyWineForm([]);

  const wish: WishForForm = {
    producer: "Tenuta Montebello",
    name: "Barolo Riserva",
    vintage: 2016,
    country: "Italien",
    region: "Piemont",
    appellation: "Barolo",
    grapes: ["Nebbiolo"],
    color: "rot",
    sparkling: false,
    sweet: false,
    oaked: true,
    rating: 4,
    notes: "Zum Rindsfilet",
    seen_at: "Kronenhalle",
    price_seen: 48,
    buy_url: "https://weinhandlung.ch/barolo",
    label_photo_path: "konto/foto.jpg",
    info_description: "Kräftig und würzig",
    info_serving_temp: "16–18 °C",
    info_decant: "1 Stunde",
    info_food: ["Wild", "Trüffel"],
    info_taste: null,
    info_drink_from: 2024,
    info_drink_until: 2040,
    info_source: "ki",
  };

  it("Nur der Name muss sein", () => {
    const result = parseWishForm({ ...blank(), name: " Hauswein " }, YEAR);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.wish).toMatchObject({
      name: "Hauswein",
      producer: null,
      vintage: null,
      color: null,
      seen_at: null,
      price_seen: null,
      buy_url: null,
      grapes: [],
    });
    expect(result.photoPath).toBeNull();
  });

  it("Ohne Namen gibt es eine Meldung, aber keine zur Farbe oder zum Bestand", () => {
    const result = parseWishForm(blank(), YEAR);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors)).toEqual(["name"]);
  });

  it("«Wo entdeckt» und Preis kommen aus den Feldern des Kaufs", () => {
    const result = parseWishForm(
      { ...blank(), name: "Barolo", purchasedAt: " Kronenhalle ", purchasePrice: "48.5", color: "rot" },
      YEAR,
    );
    expect(result.ok && result.wish).toMatchObject({ seen_at: "Kronenhalle", price_seen: 48.5, color: "rot" });
  });

  it("Der Preis zählt auch, wenn im Entwurf «geschenkt» steht", () => {
    const result = parseWishForm(
      { ...blank(), name: "Barolo", sourceType: "geschenkt", purchasedAt: "Kronenhalle", purchasePrice: "48" },
      YEAR,
    );
    expect(result.ok && result.wish).toMatchObject({ seen_at: "Kronenhalle", price_seen: 48 });
  });

  it("Der Shop-Link wird vervollständigt", () => {
    const result = parseWishForm({ ...blank(), name: "Barolo", buyUrl: " weinhandlung.ch/barolo " }, YEAR);
    expect(result.ok && result.wish.buy_url).toBe("https://weinhandlung.ch/barolo");
  });

  it("Ein Shop-Link, der keine Adresse ist, wird gemeldet", () => {
    for (const buyUrl of ["kein link", "javascript:alert(1)", "ftp://weinhandlung.ch"]) {
      const result = parseWishForm({ ...blank(), name: "Barolo", buyUrl }, YEAR);
      expect(result.ok, buyUrl).toBe(false);
      if (!result.ok) expect(result.errors.buyUrl).toBe(FORM_MESSAGES.buyUrl);
    }
  });

  it("Ein falscher Jahrgang wird auch hier gemeldet", () => {
    const result = parseWishForm({ ...blank(), name: "Barolo", vintage: "1700" }, YEAR);
    expect(result.ok).toBe(false);
  });

  it("Das Formular zeigt einen gespeicherten Eintrag vollständig", () => {
    const values = wishToFormValues(wish);
    expect(values).toMatchObject({
      producer: "Tenuta Montebello",
      name: "Barolo Riserva",
      vintage: "2016",
      grapes: "Nebbiolo",
      color: "rot",
      oaked: "ja",
      purchasedAt: "Kronenhalle",
      purchasePrice: "48.00",
      buyUrl: "https://weinhandlung.ch/barolo",
      rating: 4,
      photoPath: "konto/foto.jpg",
      infoFood: "Wild, Trüffel",
      infoDrinkUntil: "2040",
      infoAi: true,
    });
    const again = parseWishForm(values, YEAR);
    expect(again.ok && again.wish).toEqual({
      producer: wish.producer,
      name: wish.name,
      vintage: wish.vintage,
      country: wish.country,
      region: wish.region,
      appellation: wish.appellation,
      grapes: wish.grapes,
      color: wish.color,
      sparkling: wish.sparkling,
      sweet: wish.sweet,
      oaked: wish.oaked,
      rating: wish.rating,
      notes: wish.notes,
      seen_at: wish.seen_at,
      price_seen: wish.price_seen,
      buy_url: wish.buy_url,
    });
  });

  it("Ein Eintrag ohne Farbe bleibt ohne Farbe", () => {
    expect(wishToFormValues({ ...wish, color: null }).color).toBe("");
  });

  it("«In den Keller»: eine Flasche am ersten Ort, Shop-Link in den Notizen", () => {
    const values = wishToCellarValues(wish, LOCATIONS);
    expect(values.stock).toEqual(emptyWineForm(LOCATIONS).stock);
    expect(values.sourceType).toBe("gekauft");
    expect(values.purchasedAt).toBe("Kronenhalle");
    expect(values.purchasePrice).toBe("48.00");
    expect(values.buyUrl).toBe("");
    expect(values.notes).toBe("Zum Rindsfilet\n\nShop: https://weinhandlung.ch/barolo");
    const parsed = parseWineForm(values, OPTIONS);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.wine).toMatchObject({ name: "Barolo Riserva", purchased_at: "Kronenhalle", purchase_price: 48 });
    expect(parsed.photoPath).toBe("konto/foto.jpg");
  });

  it("«In den Keller» ohne Shop-Link und ohne Notiz: Notizen bleiben leer", () => {
    expect(wishToCellarValues({ ...wish, notes: null, buy_url: null }, LOCATIONS).notes).toBe("");
    expect(wishToCellarValues({ ...wish, notes: null }, LOCATIONS).notes).toBe("Shop: https://weinhandlung.ch/barolo");
  });

  it("«In den Keller» ohne Farbe: Das Keller-Formular verlangt sie", () => {
    const parsed = parseWineForm(wishToCellarValues({ ...wish, color: null }, LOCATIONS), OPTIONS);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors.color).toBeDefined();
  });
});
