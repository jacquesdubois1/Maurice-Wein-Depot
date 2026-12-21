import { describe, expect, it } from "vitest";

import { recommendGlass, type GlassRule, type WineForGlass } from "./glasses";
import {
  describeRuleScope,
  glassChanges,
  isManualChoice,
  recommendWithKnown,
  resolveGlass,
  ruleTarget,
  withRule,
  type GlassFields,
} from "./wine-glass";

const BAROLO: WineForGlass = {
  name: "Bricco delle Viole",
  appellation: "Barolo",
  region: "Piemont",
  country: "Italien",
  grapes: ["Nebbiolo"],
  color: "rot",
};

const PAUILLAC: WineForGlass = {
  name: "Château Lynch-Bages",
  appellation: "Pauillac",
  region: "Bordeaux",
  country: "Frankreich",
  grapes: ["Cabernet Sauvignon", "Merlot"],
  color: "rot",
};

/** Steht nirgends auf Riedels Liste. */
const HUMAGNE: WineForGlass = {
  name: "Humagne Rouge",
  region: "Wallis",
  country: "Schweiz",
  grapes: ["Humagne Rouge"],
  color: "rot",
};

function rule(overrides: Partial<GlassRule> = {}): GlassRule {
  return {
    key_type: "grape",
    key: "nebbiolo",
    label: "Nebbiolo",
    color: "rot",
    sparkling: false,
    sweet: false,
    glass: "syrah_shiraz",
    source: "manuell",
    matched_entry: null,
    reason: null,
    ...overrides,
  };
}

describe("Wofür eine Wahl gemerkt wird", () => {
  it("nimmt bei einer einzigen Rebsorte die Rebsorte (SPEC: «Hauptrebsorte bzw. Appellation»)", () => {
    expect(ruleTarget(BAROLO)).toEqual({ key_type: "grape", key: "nebbiolo", label: "Nebbiolo" });
  });

  it("nimmt bei einem Verschnitt die Appellation", () => {
    expect(ruleTarget(PAUILLAC)).toEqual({ key_type: "appellation", key: "pauillac", label: "Pauillac" });
  });

  it("nimmt bei einem Verschnitt ohne Appellation die Hauptsorte", () => {
    expect(ruleTarget({ ...PAUILLAC, appellation: " " })).toEqual({
      key_type: "grape",
      key: "cabernet sauvignon",
      label: "Cabernet Sauvignon",
    });
  });

  it("nimmt ohne Rebsorten die Appellation und sonst die Region", () => {
    expect(ruleTarget({ ...BAROLO, grapes: [] })?.key_type).toBe("appellation");
    expect(ruleTarget({ color: "weiss", region: "Côtes de  Gascogne", grapes: null })).toEqual({
      key_type: "region",
      key: "cotes de gascogne",
      label: "Côtes de Gascogne",
    });
  });

  it("hat ohne Rebsorte, Appellation und Region nichts zu merken", () => {
    expect(ruleTarget({ name: "Hauswein", color: "rot" })).toBeNull();
    expect(ruleTarget({ name: "Hauswein", color: "rot", grapes: [" "], appellation: "-" })).toBeNull();
  });

  it("ändert die Regel, die für den Wein schon gilt", () => {
    const existing = rule({ key_type: "appellation", key: "barolo", label: "Barolo" });
    expect(ruleTarget(BAROLO, [existing])).toEqual({ key_type: "appellation", key: "barolo", label: "Barolo" });
    // Eine Regel für eine andere Farbe gilt nicht für diesen Wein.
    expect(ruleTarget(BAROLO, [{ ...existing, color: "weiss" }])?.key_type).toBe("grape");
  });
});

describe("Für wen eine gemerkte Wahl gilt", () => {
  const target = { key_type: "grape", key: "nebbiolo", label: "Nebbiolo" } as const;

  it("nennt Farbe und Angabe", () => {
    expect(describeRuleScope(target, BAROLO)).toBe("Gilt für jeden Rotwein mit der Hauptsorte Nebbiolo");
    expect(
      describeRuleScope({ key_type: "appellation", key: "sancerre", label: "Sancerre" }, { color: "weiss" }),
    ).toBe("Gilt für jeden Weisswein mit der Appellation Sancerre");
    expect(describeRuleScope({ key_type: "region", key: "provence", label: "Provence" }, { color: "rose" })).toBe(
      "Gilt für jeden Rosé mit der Region Provence",
    );
  });

  it("trennt Schaumwein und Süsswein", () => {
    expect(describeRuleScope(target, { color: "weiss", sparkling: true })).toContain("jeden weissen Schaumwein");
    expect(describeRuleScope(target, { color: "rose", sparkling: true })).toContain("jeden Rosé-Schaumwein");
    expect(describeRuleScope(target, { color: "weiss", sweet: true })).toContain("jeden weissen Süsswein");
    expect(describeRuleScope(target, { color: "rot", sparkling: true, sweet: true })).toContain(
      "jeden süssen roten Schaumwein",
    );
  });
});

describe("Glas beim Speichern", () => {
  it("übernimmt ohne Wahl die Empfehlung", () => {
    expect(resolveGlass(BAROLO, { glass: "", remember: false }, [])).toEqual({
      fields: { glass: "pinot_noir", glass_source: "riedel_liste", glass_match: "Barolo", glass_reason: null },
      rule: null,
    });
  });

  it("nimmt den Standard, wenn der Wein nirgends steht", () => {
    expect(resolveGlass(HUMAGNE, { glass: "", remember: false }, []).fields).toEqual({
      glass: "cabernet_merlot",
      glass_source: "standard",
      glass_match: null,
      glass_reason: null,
    });
  });

  describe("mit einer gespeicherten Antwort der KI", () => {
    const known: GlassFields = {
      glass: "syrah_shiraz",
      glass_source: "ki",
      glass_match: "Syrah Alte Welt",
      glass_reason: "Würzig und kräftig.",
    };

    it("gilt die Antwort weiter, wenn der Wein nirgends steht", () => {
      expect(resolveGlass(HUMAGNE, { glass: "", remember: false }, [], known)).toEqual({ fields: known, rule: null });
      expect(recommendWithKnown(HUMAGNE, [], known)).toEqual({
        glass: "syrah_shiraz",
        source: "ki",
        match: "Syrah Alte Welt",
        reason: "Würzig und kräftig.",
      });
    });

    it("gehen Riedels Liste und eigene Regeln vor", () => {
      expect(resolveGlass(BAROLO, { glass: "", remember: false }, [], known).fields.glass_source).toBe("riedel_liste");
      const own = rule({ key: "humagne rouge", label: "Humagne Rouge", glass: "pinot_noir" });
      expect(resolveGlass(HUMAGNE, { glass: "", remember: false }, [own], known).fields).toMatchObject({
        glass: "pinot_noir",
        glass_source: "eigene_regel",
      });
    });

    it("ist das Glas der KI die Empfehlung, an der eine Wahl von Hand gemessen wird", () => {
      // Dasselbe Glas wie die KI: nichts von Hand gewählt.
      expect(resolveGlass(HUMAGNE, { glass: "syrah_shiraz", remember: false }, [], known).fields).toEqual(known);
      // Das Glas, das ohne KI der Standard wäre: jetzt eine Wahl von Hand.
      expect(resolveGlass(HUMAGNE, { glass: "cabernet_merlot", remember: false }, [], known).fields).toEqual({
        glass: "cabernet_merlot",
        glass_source: "manuell",
        glass_match: null,
        glass_reason: null,
      });
    });
  });

  it("zählt dieselbe Wahl wie die Empfehlung nicht als Wahl von Hand", () => {
    const result = resolveGlass(BAROLO, { glass: "pinot_noir", remember: true }, []);
    expect(result.fields.glass_source).toBe("riedel_liste");
    expect(result.rule).toBeNull();
    expect(isManualChoice({ glass: "pinot_noir", remember: false }, "pinot_noir")).toBe(false);
    expect(isManualChoice({ glass: "", remember: false }, "pinot_noir")).toBe(false);
    expect(isManualChoice({ glass: "syrah_shiraz", remember: false }, "pinot_noir")).toBe(true);
  });

  it("speichert eine Wahl von Hand ohne Merken nur bei diesem Wein", () => {
    expect(resolveGlass(BAROLO, { glass: "syrah_shiraz", remember: false }, [])).toEqual({
      fields: { glass: "syrah_shiraz", glass_source: "manuell", glass_match: null, glass_reason: null },
      rule: null,
    });
  });

  it("legt mit Merken eine eigene Regel an, über die der Wein sein Glas bekommt", () => {
    const result = resolveGlass(BAROLO, { glass: "syrah_shiraz", remember: true }, []);
    expect(result.rule).toEqual(rule());
    expect(result.fields).toEqual({
      glass: "syrah_shiraz",
      glass_source: "eigene_regel",
      glass_match: "Nebbiolo",
      glass_reason: null,
    });
  });

  it("merkt die Regel getrennt nach Farbe, Schaumwein und Süsswein", () => {
    const sekt: WineForGlass = { name: "Brut", grapes: ["Riesling"], color: "weiss", sparkling: true };
    expect(resolveGlass(sekt, { glass: "riesling", remember: true }, []).rule).toMatchObject({
      key_type: "grape",
      key: "riesling",
      color: "weiss",
      sparkling: true,
      sweet: false,
      glass: "riesling",
      source: "manuell",
    });
  });

  it("ändert eine bestehende Regel statt eine zweite daneben zu stellen", () => {
    const existing = rule({ key_type: "appellation", key: "barolo", label: "Barolo", glass: "cabernet_merlot" });
    const result = resolveGlass(BAROLO, { glass: "syrah_shiraz", remember: true }, [existing]);
    expect(result.rule).toMatchObject({ key_type: "appellation", key: "barolo", glass: "syrah_shiraz" });
    expect(result.fields).toMatchObject({ glass: "syrah_shiraz", glass_source: "eigene_regel", glass_match: "Barolo" });
  });

  it("bleibt bei der Wahl von Hand, wenn es nichts zu merken gibt", () => {
    const result = resolveGlass({ name: "Hauswein", color: "rot" }, { glass: "pinot_noir", remember: true }, []);
    expect(result).toEqual({
      fields: { glass: "pinot_noir", glass_source: "manuell", glass_match: null, glass_reason: null },
      rule: null,
    });
  });

  it("folgt einer bestehenden eigenen Regel, solange nichts anderes gewählt ist", () => {
    expect(resolveGlass(BAROLO, { glass: "", remember: false }, [rule()]).fields).toMatchObject({
      glass: "syrah_shiraz",
      glass_source: "eigene_regel",
      glass_match: "Nebbiolo",
    });
  });
});

describe("Regeln zusammenführen", () => {
  it("ersetzt die Regel mit demselben Schlüssel und lässt die anderen stehen", () => {
    const white = rule({ color: "weiss", glass: "riesling" });
    const merged = withRule([rule(), white], rule({ glass: "pinot_noir", key: "Nebbiolo" }));
    expect(merged).toHaveLength(2);
    expect(merged).toContainEqual(white);
    expect(merged.find((item) => item.color === "rot")?.glass).toBe("pinot_noir");
  });
});

describe("Übrige Weine nach einer neuen Regel", () => {
  type Stored = WineForGlass & GlassFields & { id: string };

  function stored(id: string, wine: WineForGlass, fields?: Partial<GlassFields>): Stored {
    const recommended = recommendGlass(wine);
    return {
      ...wine,
      id,
      glass: recommended.glass,
      glass_source: recommended.source,
      glass_match: recommended.match,
      glass_reason: recommended.reason,
      ...fields,
    };
  }

  const cellar = [
    stored("barolo", BAROLO),
    stored("langhe", { name: "Langhe Nebbiolo", grapes: ["Nebbiolo"], color: "rot" }),
    stored("pauillac", PAUILLAC),
    stored("von-hand", { ...BAROLO, name: "Monfortino" }, { glass: "cabernet_merlot", glass_source: "manuell", glass_match: null }),
    stored("weiss", { name: "Nebbiolo vinificato in bianco", grapes: ["Nebbiolo"], color: "weiss" }),
  ];

  it("ändert nichts, solange keine Regel dazukommt", () => {
    expect(glassChanges(cellar, [])).toEqual([]);
  });

  it("führt alle Weine nach, für die die Regel gilt", () => {
    const changes = glassChanges(cellar, [rule()]);
    expect(changes.map((change) => change.id)).toEqual(["barolo", "langhe"]);
    expect(changes[0].fields).toEqual({
      glass: "syrah_shiraz",
      glass_source: "eigene_regel",
      glass_match: "Nebbiolo",
      glass_reason: null,
    });
  });

  it("lässt Weine mit einer Wahl von Hand in Ruhe (SPEC §7)", () => {
    expect(glassChanges(cellar, [rule()]).some((change) => change.id === "von-hand")).toBe(false);
  });

  it("meldet auch, wenn sich nur die Herkunft der Empfehlung ändert", () => {
    // Die Regel nennt dasselbe Glas wie Riedel: Aus «Laut Riedel» wird «Deine Wahl».
    const changes = glassChanges([stored("barolo", BAROLO)], [rule({ glass: "pinot_noir" })]);
    expect(changes).toEqual([
      {
        id: "barolo",
        fields: { glass: "pinot_noir", glass_source: "eigene_regel", glass_match: "Nebbiolo", glass_reason: null },
      },
    ]);
  });

  it("ersetzt eine gespeicherte Antwort der KI nicht durch den blossen Standard", () => {
    const fromAi = stored("humagne", HUMAGNE, {
      glass: "syrah_shiraz",
      glass_source: "ki",
      glass_match: "Syrah",
      glass_reason: "Würzig und kräftig.",
    });
    expect(glassChanges([fromAi], [])).toEqual([]);
    // Eine eigene Regel geht aber vor.
    const own = rule({ key: "humagne rouge", label: "Humagne Rouge", glass: "pinot_noir" });
    expect(glassChanges([fromAi], [own])).toHaveLength(1);
  });
});
