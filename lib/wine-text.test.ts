import { describe, expect, it } from "vitest";

import {
  formatAmount,
  formatBottles,
  formatPrice,
  formatWines,
  originLine,
  ratingText,
  wineFullName,
  wineKind,
  wineTitle,
} from "./wine-text";

describe("Art des Weins", () => {
  it("nennt stille, trockene Weine beim Namen", () => {
    expect(wineKind({ color: "rot" })).toBe("Rotwein");
    expect(wineKind({ color: "weiss", sparkling: false, sweet: false })).toBe("Weisswein");
    expect(wineKind({ color: "rose", sparkling: null, sweet: null })).toBe("Rosé");
  });

  it("nennt Schaumwein und Süsswein mit der Farbe", () => {
    expect(wineKind({ color: "weiss", sparkling: true })).toBe("Schaumwein, weiss");
    expect(wineKind({ color: "rose", sparkling: true })).toBe("Schaumwein, rosé");
    expect(wineKind({ color: "weiss", sweet: true })).toBe("Süsswein, weiss");
    expect(wineKind({ color: "rot", sweet: true })).toBe("Süsswein, rot");
    expect(wineKind({ color: "rose", sparkling: true, sweet: true })).toBe("Schaumwein, rosé, süss");
  });
});

describe("Zahlen", () => {
  it("zählt Flaschen und Weine in Einzahl und Mehrzahl", () => {
    expect(formatBottles(0)).toBe("0 Flaschen");
    expect(formatBottles(1)).toBe("1 Flasche");
    expect(formatBottles(24)).toBe("24 Flaschen");
    expect(formatWines(1)).toBe("1 Wein");
    expect(formatWines(14)).toBe("14 Weine");
  });

  it("schreibt Beträge mit zwei Stellen und Apostroph als Tausenderzeichen", () => {
    expect(formatAmount(24.5)).toBe("24.50");
    expect(formatAmount(89)).toBe("89.00");
    expect(formatAmount(0)).toBe("0.00");
    expect(formatAmount(0.05)).toBe("0.05");
    expect(formatAmount(1250)).toBe("1’250.00");
    expect(formatAmount(1234567.8)).toBe("1’234’567.80");
  });

  it("rundet auf Rappen, ohne an der Fliesskomma-Darstellung zu scheitern", () => {
    expect(formatAmount(19.99)).toBe("19.99");
    expect(formatAmount(0.1 + 0.2)).toBe("0.30");
    expect(formatAmount(-0.001)).toBe("0.00");
  });

  it("schreibt Preise in Franken", () => {
    expect(formatPrice(24.5)).toBe("CHF 24.50");
  });

  it("nennt die Bewertung in Worten", () => {
    expect(ratingText(1)).toBe("1 von 5 Sternen");
    expect(ratingText(4)).toBe("4 von 5 Sternen");
  });
});

describe("Name und Herkunft", () => {
  it("setzt den Jahrgang hinter den Namen", () => {
    expect(wineTitle({ name: "Pauillac", vintage: 2015 })).toBe("Pauillac 2015");
    expect(wineTitle({ name: "Brut Réserve", vintage: null })).toBe("Brut Réserve");
  });

  it("stellt den Produzenten voran, wenn es einen gibt", () => {
    expect(wineFullName({ producer: "Château Lynch-Bages", name: "Pauillac", vintage: 2015 })).toBe(
      "Château Lynch-Bages Pauillac 2015",
    );
    expect(wineFullName({ producer: null, name: "Dôle", vintage: 2022 })).toBe("Dôle 2022");
  });

  it("nennt die Herkunft von der genauesten zur weitesten Angabe", () => {
    expect(originLine({ appellation: "Pauillac", region: "Bordeaux", country: "Frankreich" })).toBe(
      "Pauillac, Bordeaux, Frankreich",
    );
    expect(originLine({ appellation: null, region: "Wallis", country: "Schweiz" })).toBe(
      "Wallis, Schweiz",
    );
    expect(originLine({ appellation: null, region: null, country: null })).toBe("");
  });

  it("nennt dieselbe Angabe nur einmal", () => {
    expect(originLine({ appellation: "Rioja", region: "rioja", country: "Spanien" })).toBe(
      "Rioja, Spanien",
    );
    expect(originLine({ appellation: " ", region: " Toskana ", country: "Italien" })).toBe(
      "Toskana, Italien",
    );
  });
});
