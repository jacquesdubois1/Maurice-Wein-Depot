import { describe, expect, it } from "vitest";

import { categoryOf, groupByCategory } from "./category";

const wine = (color: "rot" | "weiss" | "rose" | null, sparkling = false, appellation: string | null = null) => ({
  color,
  sparkling,
  appellation,
});

describe("Kategorien", () => {
  it("ordnet Stillwein nach der Farbe", () => {
    expect(categoryOf(wine("rot"))).toBe("rot");
    expect(categoryOf(wine("weiss"))).toBe("weiss");
    expect(categoryOf(wine("rose"))).toBe("rose");
    expect(categoryOf(wine(null))).toBeNull();
  });

  it("stellt jeden Schaumwein zum Champagner, auch rosé und ohne Farbe", () => {
    expect(categoryOf(wine("rose", true))).toBe("schaum");
    expect(categoryOf(wine(null, true))).toBe("schaum");
    expect(categoryOf(wine("weiss", false, "Champagne"))).toBe("schaum");
  });

  it("teilt eine Liste auf, ohne leere Gruppen, Unbekanntes am Schluss", () => {
    const groups = groupByCategory([wine(null), wine("weiss", true), wine("rot"), wine("rot")]);
    expect(groups.map((group) => [group.title, group.wines.length])).toEqual([
      ["Rotwein", 2],
      ["Champagner & Schaumwein", 1],
      ["Farbe unbekannt", 1],
    ]);
  });
});
