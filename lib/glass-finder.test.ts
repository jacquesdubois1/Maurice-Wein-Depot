import { describe, expect, it } from "vitest";

import { MAX_QUERY, cleanQuery, entriesByGlass, findGlasses, glassForLabel, glassWithoutColor, hitLine, rememberedAnswer } from "./glass-finder";
import { RIEDEL_LIST, recommendGlass, type GlassRule } from "./glasses";

const rule = (input: Partial<GlassRule> & Pick<GlassRule, "key" | "glass">): GlassRule => ({
  key_type: "grape",
  label: input.key,
  color: "rot",
  sparkling: false,
  sweet: false,
  source: "manuell",
  matched_entry: null,
  reason: null,
  ...input,
});

describe("Glas-Finder: freier Text (SPEC §8)", () => {
  it("findet eine Rebsorte", () => {
    expect(findGlasses("Nebbiolo")).toEqual([
      { glass: "pinot_noir", source: "riedel_liste", match: "Nebbiolo", color: null, reason: null },
    ]);
  });

  it("findet eine Appellation mitten in einem Namen", () => {
    const hits = findGlasses("Château Lynch-Bages Pauillac 2015");
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ glass: "cabernet_merlot", source: "riedel_liste" });
  });

  it("kommt zum selben Glas wie das Erfassen", () => {
    for (const [text, color] of [
      ["Barolo", "rot"],
      ["Chablis", "weiss"],
      ["Sauvignon Blanc", "weiss"],
      ["Syrah", "rot"],
    ] as const) {
      const hits = findGlasses(text);
      const cellar = recommendGlass({ name: text, color });
      expect(hits.map((hit) => hit.glass), text).toContain(cellar.glass);
      expect(hits.find((hit) => hit.glass === cellar.glass)?.match, text).toBe(cellar.match);
    }
  });

  it("nennt beide Gläser, wenn die Farbe entscheidet", () => {
    const hits = findGlasses("Bordeaux");
    expect(hits.map((hit) => hit.match)).toEqual(["Bordeaux (rot)", "Bordeaux (weiss)"]);
    expect(new Set(hits.map((hit) => hit.glass)).size).toBe(2);
  });

  it("nennt beim Pinot Noir die Alte und die Neue Welt", () => {
    const matches = findGlasses("Pinot Noir").map((hit) => hit.match);
    expect(matches.some((match) => match?.includes("Neue Welt"))).toBe(true);
    expect(matches.length).toBeGreaterThanOrEqual(2);
  });

  it("findet Süsswein und Schaumwein, die Riedel eigens nennt", () => {
    expect(findGlasses("Auslese").length).toBeGreaterThan(0);
    expect(findGlasses("Sauternes")).toEqual([]);
    expect(findGlasses("Rosé Champagne").length).toBeGreaterThan(0);
  });

  it("lässt den generischen Eintrag «Rosé» weg", () => {
    expect(findGlasses("Irgendein unbekannter Wein")).toEqual([]);
    expect(findGlasses("Humagne Rouge")).toEqual([]);
  });

  it("braucht mindestens zwei Zeichen", () => {
    expect(findGlasses("")).toEqual([]);
    expect(findGlasses(" s ")).toEqual([]);
  });

  it("nennt bei einem Wein auf Riedels Liste nur, was Riedel sagt", () => {
    const own = rule({ key: "nebbiolo", label: "Nebbiolo", glass: "syrah_shiraz" });
    expect(findGlasses("Nebbiolo", [own]).every((hit) => hit.source === "riedel_liste")).toBe(true);
    expect(glassWithoutColor({ name: "Langhe", grapes: ["Nebbiolo"] }, [own])?.glass).toBe("pinot_noir");
  });

  it("zeigt eine eigene Regel, wo die Liste schweigt, und nennt ihre Farbe", () => {
    const hits = findGlasses("Humagne Rouge", [rule({ key: "humagne rouge", label: "Humagne Rouge", glass: "syrah_shiraz" })]);
    expect(hits).toEqual([
      { glass: "syrah_shiraz", source: "eigene_regel", match: "Humagne Rouge", color: "rot", reason: null },
    ]);
  });

  it("zeigt eine gemerkte Antwort der KI nur, wo Riedels Liste schweigt", () => {
    const learned = rule({
      key: "cornalin",
      label: "Cornalin",
      glass: "syrah_shiraz",
      source: "ki",
      matched_entry: "Syrah",
      reason: "Kräftig und würzig.",
    });
    expect(findGlasses("Cornalin", [learned])).toEqual([
      { glass: "syrah_shiraz", source: "ki", match: "Syrah", color: "rot", reason: "Kräftig und würzig." },
    ]);
    const shadowed = rule({ key: "nebbiolo", glass: "syrah_shiraz", source: "ki", matched_entry: "Syrah" });
    expect(findGlasses("Nebbiolo", [shadowed]).every((hit) => hit.source === "riedel_liste")).toBe(true);
  });
});

describe("Glas ohne bekannte Farbe (Merkliste)", () => {
  it("ist eindeutig, wenn nur eine Farbe etwas findet", () => {
    expect(glassWithoutColor({ name: "Bricco delle Viole", appellation: "Barolo" })).toMatchObject({
      glass: "pinot_noir",
      source: "riedel_liste",
      match: "Barolo",
    });
  });

  it("gibt nichts zurück, wenn die Farbe entscheidet", () => {
    expect(glassWithoutColor({ name: "Château Irgendwo", region: "Bordeaux" })).toBeNull();
  });

  it("gibt nichts zurück, wenn der Wein nirgends steht", () => {
    expect(glassWithoutColor({ name: "Hauswein" })).toBeNull();
  });

  it("achtet auf Schaumwein und Süsswein", () => {
    expect(glassWithoutColor({ name: "Château Climens", appellation: "Barsac", sweet: true })).not.toBeNull();
    expect(glassWithoutColor({ name: "Château d’Yquem", appellation: "Sauternes", sweet: true })).toBeNull();
  });

  it("nimmt eine eigene Regel, wenn sie die einzige Antwort ist", () => {
    const own = rule({ key: "humagne rouge", label: "Humagne Rouge", glass: "syrah_shiraz" });
    expect(glassWithoutColor({ name: "Humagne", grapes: ["Humagne Rouge"] }, [own])).toMatchObject({
      glass: "syrah_shiraz",
      source: "eigene_regel",
    });
  });
});

describe("Liste zum Nachschlagen", () => {
  it("enthält jeden Eintrag von Riedel genau einmal, je Glas nach dem Alphabet", () => {
    const groups = entriesByGlass();
    expect(groups).toHaveLength(6);
    expect(groups.reduce((sum, group) => sum + group.entries.length, 0)).toBe(RIEDEL_LIST.length);
    for (const group of groups) {
      expect(group.entries).toEqual([...group.entries].sort(new Intl.Collator("de").compare));
    }
  });
});

describe("Glas-Finder: Anzeige und gemerkte Antworten", () => {
  it("räumt den Suchtext auf", () => {
    expect(cleanQuery("  Humagne   Rouge ")).toBe("Humagne Rouge");
    expect(cleanQuery(null)).toBe("");
    expect([...cleanQuery("a".repeat(200))]).toHaveLength(MAX_QUERY);
  });

  it("sagt ehrlich, woher ein Treffer kommt", () => {
    expect(hitLine({ glass: "pinot_noir", source: "riedel_liste", match: "Barolo", color: null, reason: null })).toBe(
      "Laut Riedel: passt zu Barolo",
    );
    expect(hitLine({ glass: "riesling", source: "eigene_regel", match: "Chasselas", color: "weiss", reason: null })).toBe(
      "Deine Wahl für Weisswein",
    );
    expect(hitLine({ glass: "syrah_shiraz", source: "ki", match: "Syrah Alte Welt", color: "rot", reason: null })).toBe(
      "Rotwein: nicht auf Riedels Liste. Am ähnlichsten: Syrah Alte Welt",
    );
    expect(hitLine({ glass: "syrah_shiraz", source: "ki", match: null, color: null, reason: null })).toBe("Nicht auf Riedels Liste");
  });

  it("kennt die gemerkte Antwort für Suchtext und Farbe", () => {
    const rules = [rule({ key: "humagne rouge", glass: "syrah_shiraz", source: "ki", matched_entry: "Syrah Alte Welt", reason: "Würzig" })];
    expect(rememberedAnswer(" Humagne  ROUGE", "rot", rules)).toEqual({
      glass: "syrah_shiraz",
      source: "ki",
      match: "Syrah Alte Welt",
      color: "rot",
      reason: "Würzig",
    });
    expect(rememberedAnswer("Humagne Rouge", "weiss", rules)).toBeNull();
    expect(rememberedAnswer("Humagne", "rot", rules)).toBeNull();
  });

  it("eine gemerkte Antwort für Schaumwein zählt im Glas-Finder nicht", () => {
    const rules = [rule({ key: "humagne rouge", glass: "chardonnay", source: "ki", sparkling: true })];
    expect(rememberedAnswer("Humagne Rouge", "rot", rules)).toBeNull();
  });
});

describe("Glas zu einem fotografierten Etikett", () => {
  it("steht der Wein auf Riedels Liste, ist das Glas sofort da", () => {
    expect(glassForLabel({ name: "Barolo Riserva", appellation: "Barolo", color: "rot" }, [])).toEqual({
      next: "done",
      glass: { glass: "pinot_noir", source: "riedel_liste", match: "Barolo", reason: null },
    });
  });

  it("ohne Farbe entscheidet eine eindeutige Appellation, sonst wird nach der Farbe gefragt", () => {
    expect(glassForLabel({ name: "Barolo", color: null }, [])).toMatchObject({ next: "done", glass: { glass: "pinot_noir" } });
    expect(glassForLabel({ name: "Hauswein", color: null }, [])).toEqual({ next: "color" });
    expect(glassForLabel({ name: "Bordeaux", color: null }, [])).toEqual({ next: "color" });
  });

  it("steht er nirgends, wird die KI gefragt – mit gemerkter Regel nicht mehr", () => {
    const wine = { name: "Cornalin", grapes: ["Cornalin"], color: "rot" as const };
    expect(glassForLabel(wine, [])).toEqual({ next: "ask", color: "rot" });
    expect(glassForLabel(wine, [rule({ key: "cornalin", glass: "syrah_shiraz", source: "ki" })])).toMatchObject({
      next: "done",
      glass: { glass: "syrah_shiraz", source: "ki" },
    });
  });
});

describe("Champagner ohne Farbe", () => {
  const champagne = { name: "Brut Réserve", appellation: "Champagne", region: "Champagne", grapes: ["Chardonnay"], sparkling: true };

  it("bekommt nicht das Glas des Rosé Champagne", () => {
    expect(glassWithoutColor(champagne)).toBeNull();
    expect(glassForLabel({ ...champagne, color: null }, [])).toEqual({ next: "color" });
    expect(glassForLabel({ ...champagne, color: "weiss" }, [])).toEqual({ next: "ask", color: "weiss" });
    expect(findGlasses("Champagner")).toEqual([]);
    expect(findGlasses("Louis Roederer Brut Champagne")).toEqual([]);
  });

  it("ausser Rosé steht dabei", () => {
    expect(glassWithoutColor({ ...champagne, name: "Brut Rosé" })?.match).toBe("Rosé Champagne");
    expect(findGlasses("Champagner Rosé")).toMatchObject([{ glass: "pinot_noir", match: "Rosé Champagne" }]);
    expect(findGlasses("Blanc de Noirs")).toMatchObject([{ glass: "pinot_noir", match: "Blanc de Noirs" }]);
  });
});
