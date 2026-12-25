import { describe, expect, it } from "vitest";

import { filterWishes, formatDate, seenLine, sortWishes, storedWishes, wineToWish, wishHeadline, wishKind, type WishCard } from "./wish";

const wish = (input: Partial<WishCard> & Pick<WishCard, "id" | "name">): WishCard => ({
  producer: null,
  vintage: null,
  country: null,
  region: null,
  appellation: null,
  grapes: [],
  color: null,
  bought_at: null,
  sparkling: false,
  sweet: false,
  glass: null,
  seen_at: null,
  seen_on: "2026-12-21",
  price_seen: null,
  label_photo_path: null,
  created_at: "2026-12-21T12:00:00+00:00",
  ...input,
});

describe("Merkliste: Reihenfolge und Suche (SPEC §8)", () => {
  const list = [
    wish({ id: "a", name: "Tignanello", producer: "Antinori", created_at: "2026-12-01T10:00:00+00:00", seen_at: "Kronenhalle" }),
    wish({ id: "b", name: "Petite Arvine", region: "Wallis", grapes: ["Petite Arvine"], created_at: "2026-12-20T10:00:00+00:00" }),
    wish({ id: "c", name: "Château Musar", vintage: 2017, country: "Libanon", created_at: "2026-12-10T10:00:00+00:00" }),
  ];

  it("zeigt die neuesten zuerst", () => {
    expect(sortWishes(list).map((item) => item.id)).toEqual(["b", "c", "a"]);
  });

  it("sucht in Produzent, Name, Jahrgang, Herkunft, Rebsorten und «wo entdeckt»", () => {
    expect(filterWishes(list, "antinori").map((item) => item.id)).toEqual(["a"]);
    expect(filterWishes(list, "wallis").map((item) => item.id)).toEqual(["b"]);
    expect(filterWishes(list, "2017").map((item) => item.id)).toEqual(["c"]);
    expect(filterWishes(list, "kronenh").map((item) => item.id)).toEqual(["a"]);
    expect(filterWishes(list, "chateau musar").map((item) => item.id)).toEqual(["c"]);
  });

  it("zeigt ohne Suchwort alles und mit unbekanntem Wort nichts", () => {
    expect(filterWishes(list, "  ")).toHaveLength(3);
    expect(filterWishes(list, "bordeaux")).toEqual([]);
  });

  it("zählt in Worten", () => {
    expect(wishHeadline(3, 3, false)).toBe("3 Weine noch kaufen");
    expect(wishHeadline(1, 1, true)).toBe("1 Wein gekauft");
    expect(wishHeadline(2, 5, false)).toBe("2 von 5 Weinen");
    expect(wishHeadline(0, 1, true)).toBe("0 von 1 Wein");
  });
});

describe("Merkliste: Anzeige", () => {
  it("schreibt das Datum wie in der Schweiz", () => {
    expect(formatDate("2026-12-21")).toBe("21.12.2026");
    expect(formatDate("2026-03-05")).toBe("5.3.2026");
  });

  it("fasst zusammen, wo, wann und zu welchem Preis", () => {
    expect(seenLine({ seen_at: "Kronenhalle", seen_on: "2026-12-21", price_seen: 48 })).toBe(
      "Kronenhalle · 21.12.2026 · CHF 48.00",
    );
    expect(seenLine({ seen_at: null, seen_on: "2026-12-21", price_seen: null })).toBe("21.12.2026");
  });

  it("nennt die Art des Weins, soweit bekannt", () => {
    expect(wishKind({ color: "rot", sparkling: false, sweet: false })).toBe("Rotwein");
    expect(wishKind({ color: null, sparkling: false, sweet: false })).toBe("");
    expect(wishKind({ color: null, sparkling: true, sweet: false })).toBe("Schaumwein");
    expect(wishKind({ color: null, sparkling: false, sweet: true })).toBe("Süsswein");
    expect(wishKind({ color: null, sparkling: true, sweet: true })).toBe("Schaumwein, süss");
  });
});

describe("Gekauft und schon im Keller", () => {
  const wish = { id: "m", producer: "Château X", name: "Médoc", vintage: 2016, bought_at: "2026-12-25T11:00:00+00:00" };
  const wine = { id: "w", producer: "chateau x", name: "Medoc", vintage: 2016, created_at: "2026-12-25T11:00:00+00:00" };

  it("erkennt den Wein, der beim Abhaken oder danach in den Keller kam", () => {
    expect(storedWishes([wish], [wine])).toEqual({ m: "w" });
  });

  it("lässt beim Nachkaufen den Weg in den Keller offen", () => {
    expect(storedWishes([wish], [{ ...wine, created_at: "2026-12-01T00:00:00+00:00" }])).toEqual({});
  });

  it("betrifft nur Abgehaktes und nur denselben Jahrgang", () => {
    expect(storedWishes([{ ...wish, bought_at: null }], [wine])).toEqual({});
    expect(storedWishes([wish], [{ ...wine, vintage: 2017 }])).toEqual({});
  });
});

describe("Vom Keller zurück auf die Merkliste", () => {
  const wine: Parameters<typeof wineToWish>[0] = {
    id: "w",
    user_id: "u",
    producer: "Château X",
    name: "Médoc",
    vintage: 2016,
    country: "Frankreich",
    region: null,
    appellation: "Médoc",
    grapes: ["Merlot"],
    color: "rot",
    sparkling: false,
    sweet: false,
    oaked: null,
    source_type: "gekauft",
    purchased_at: "Kronenhalle",
    purchase_price: 48,
    gift_from: null,
    rating: 4,
    notes: "Zum Lamm",
    label_photo_path: "u/foto.jpg",
    glass: "cabernet_merlot",
    glass_match: "Bordeaux (rot)",
    glass_reason: null,
    glass_source: "riedel_liste",
    info_description: "Kräftig",
    info_serving_temp: null,
    info_decant: null,
    info_food: ["Lamm"],
    info_taste: null,
    info_drink_from: 2022,
    info_drink_until: 2030,
    info_source: "ki",
    created_at: "2026-12-01T00:00:00+00:00",
    updated_at: "2026-12-01T00:00:00+00:00",
  };

  it("nimmt mit, was die Merkliste kennt, und gilt als noch nicht gekauft", () => {
    expect(wineToWish(wine)).toMatchObject({
      producer: "Château X",
      vintage: 2016,
      bought_at: null,
      seen_at: "Kronenhalle",
      price_seen: 48,
      rating: 4,
      notes: "Zum Lamm",
      label_photo_path: "u/foto.jpg",
      glass: "cabernet_merlot",
      info_food: ["Lamm"],
      info_source: "ki",
    });
  });

  it("übergibt nichts vom Keller, auch nicht Nummer und Datum", () => {
    const wish = wineToWish(wine);
    for (const key of ["id", "user_id", "created_at", "purchased_at", "source_type"]) expect(wish).not.toHaveProperty(key);
  });

  it("lässt weg, was fehlt, damit ein bestehender Eintrag es behält", () => {
    const wish = wineToWish({ ...wine, purchased_at: null, purchase_price: null, notes: null, grapes: [], info_source: null });
    for (const key of ["region", "seen_at", "price_seen", "notes", "buy_url", "grapes", "info_food"]) {
      expect(wish).not.toHaveProperty(key);
    }
  });

  it("holt den Shop-Link aus den Notizen zurück", () => {
    const link = "https://weinhandlung.ch/medoc";
    expect(wineToWish({ ...wine, notes: `Zum Lamm\n\nShop: ${link}` })).toMatchObject({ notes: "Zum Lamm", buy_url: link });
    const only = wineToWish({ ...wine, notes: `Shop: ${link}` });
    expect(only.buy_url).toBe(link);
    expect(only).not.toHaveProperty("notes");
  });

  it("vermerkt, von wem der Wein geschenkt war", () => {
    expect(wineToWish({ ...wine, source_type: "geschenkt", gift_from: "Anna" }).notes).toBe("Zum Lamm\n\nGeschenk von Anna");
  });
});
