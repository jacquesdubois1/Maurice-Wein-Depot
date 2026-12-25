import { describe, expect, it } from "vitest";

import { filterWishes, formatDate, seenLine, sortWishes, storedWishes, wishHeadline, wishKind, type WishCard } from "./wish";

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
