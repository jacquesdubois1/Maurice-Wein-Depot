import { describe, expect, it } from "vitest";

import { marketQuestion, readMarket, readMarketFacts } from "./market";

const sources = [{ url: "https://weinhandlung.ch/x", title: "weinhandlung.ch" }];

describe("Preis und Bewertung", () => {
  it("liest beide Zeilen, auch mit Sternchen", () => {
    const market = readMarket({ text: "**Preis:** CHF 48.00 (Händler, 2016)\n**Bewertung:** 4.2 von 5 (Vivino)", sources, suggestions: "" });
    expect(market).toMatchObject({ price: "CHF 48.00 (Händler, 2016)", rating: "4.2 von 5 (Vivino)" });
  });

  it("zeigt nur, was gefunden wurde", () => {
    expect(readMarket({ text: "Preis: unbekannt\nBewertung: 4 von 5", sources, suggestions: "" })).toMatchObject({ price: null, rating: "4 von 5" });
    expect(readMarket({ text: "Preis: unbekannt\nBewertung: unbekannt", sources, suggestions: "" })).toBeNull();
  });

  it("zeigt ohne Quelle nichts", () => {
    const text = "Preis: CHF 20\nBewertung: 5 von 5";
    expect(readMarket({ text, sources: [], suggestions: "" })).toBeNull();
    expect(readMarket({ text, sources: [{ url: "javascript:alert(1)", title: "x" }], suggestions: "" })).toBeNull();
  });

  it("prüft die Anfrage", () => {
    expect(readMarketFacts({ name: "  " })).toBeNull();
    expect(readMarketFacts(null)).toBeNull();
    const facts = readMarketFacts({ name: "Barolo", vintage: "2016", producer: 5 })!;
    expect(facts).toEqual({ name: "Barolo", vintage: 2016, producer: null, appellation: null });
    expect(marketQuestion(facts)).toBe("Name: Barolo\nJahrgang: 2016");
  });
});
