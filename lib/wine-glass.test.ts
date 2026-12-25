import { describe, expect, it } from "vitest";

import { recommendGlass, type GlassRule, type WineForGlass } from "./glasses";
import {
  describeRuleScope,
  glassChanges,
  isManualChoice,
  keptGlass,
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

/** Verschnitt mit Appellation, dessen Hauptsorte nicht auf der Liste steht. */
const LUGANA: WineForGlass = {
  name: "Borghetta",
  appellation: "Lugana",
  region: "Lombardei",
  country: "Italien",
  grapes: ["Turbiana", "Garganega"],
  color: "weiss",
};

function rule(overrides: Partial<GlassRule> = {}): GlassRule {
  return {
    key_type: "grape",
    key: "humagne rouge",
    label: "Humagne Rouge",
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
    expect(ruleTarget(HUMAGNE)).toEqual({ key_type: "grape", key: "humagne rouge", label: "Humagne Rouge" });
  });

  it("merkt nichts, wenn der Wein auf Riedels Liste steht: Dort gilt die Liste", () => {
    expect(ruleTarget(BAROLO)).toBeNull();
    expect(ruleTarget(PAUILLAC)).toBeNull();
    expect(ruleTarget(BAROLO, [rule({ key_type: "appellation", key: "barolo", label: "Barolo" })])).toBeNull();
  });

  it("nimmt bei einem Verschnitt die Appellation", () => {
    expect(ruleTarget(LUGANA)).toEqual({ key_type: "appellation", key: "lugana", label: "Lugana" });
  });

  it("nimmt bei einem Verschnitt ohne Appellation die Hauptsorte", () => {
    expect(ruleTarget({ ...LUGANA, appellation: " " })).toEqual({ key_type: "grape", key: "turbiana", label: "Turbiana" });
  });

  it("nimmt ohne Rebsorten die Appellation und sonst die Region", () => {
    expect(ruleTarget({ ...LUGANA, grapes: [] })?.key_type).toBe("appellation");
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
    const wine = { ...HUMAGNE, appellation: "Valais" };
    const existing = rule({ key_type: "appellation", key: "valais", label: "Valais" });
    expect(ruleTarget(wine, [existing])).toEqual({ key_type: "appellation", key: "valais", label: "Valais" });
    // Eine Regel für eine andere Farbe gilt nicht für diesen Wein.
    expect(ruleTarget(wine, [{ ...existing, color: "weiss" }])?.key_type).toBe("grape");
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
      "Gilt für jeden Rosé mit der Region Provence, bei dem keine Rebsorte steht",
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

    it("geht sie dem vor, was die KI zu einem anderen Wein der Sorte gesagt hat", () => {
      const other = rule({ key: "humagne rouge", label: "Humagne Rouge", glass: "pinot_noir", source: "ki", matched_entry: "Gamay", reason: "Leicht." });
      expect(recommendWithKnown(HUMAGNE, [other], known)).toMatchObject({ glass: "syrah_shiraz", match: "Syrah Alte Welt" });
      expect(keptGlass({ ...HUMAGNE, ...known }, [other])).toBe("");
      // Derselbe Eintrag: die gemerkte Antwort samt Begründung.
      const same = { ...other, glass: "syrah_shiraz", matched_entry: "Syrah Alte Welt" } as const;
      expect(recommendWithKnown(HUMAGNE, [same], { ...known, glass_reason: null }).reason).toBe("Leicht.");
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
    const result = resolveGlass(HUMAGNE, { glass: "syrah_shiraz", remember: true }, []);
    expect(result.rule).toEqual(rule());
    expect(result.fields).toEqual({
      glass: "syrah_shiraz",
      glass_source: "eigene_regel",
      glass_match: "Humagne Rouge",
      glass_reason: null,
    });
  });

  it("lässt eine Wahl von Hand bei einem Wein auf Riedels Liste nur für diesen Wein gelten", () => {
    expect(resolveGlass(BAROLO, { glass: "syrah_shiraz", remember: true }, [])).toEqual({
      fields: { glass: "syrah_shiraz", glass_source: "manuell", glass_match: null, glass_reason: null },
      rule: null,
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
    const existing = rule({ key_type: "appellation", key: "lugana", label: "Lugana", color: "weiss", glass: "chardonnay" });
    const result = resolveGlass(LUGANA, { glass: "riesling", remember: true }, [existing]);
    expect(result.rule).toMatchObject({ key_type: "appellation", key: "lugana", glass: "riesling" });
    expect(result.fields).toMatchObject({ glass: "riesling", glass_source: "eigene_regel", glass_match: "Lugana" });
  });

  it("bleibt bei der Wahl von Hand, wenn es nichts zu merken gibt", () => {
    const result = resolveGlass({ name: "Hauswein", color: "rot" }, { glass: "pinot_noir", remember: true }, []);
    expect(result).toEqual({
      fields: { glass: "pinot_noir", glass_source: "manuell", glass_match: null, glass_reason: null },
      rule: null,
    });
  });

  it("folgt einer bestehenden eigenen Regel, solange nichts anderes gewählt ist", () => {
    expect(resolveGlass(HUMAGNE, { glass: "", remember: false }, [rule()]).fields).toMatchObject({
      glass: "syrah_shiraz",
      glass_source: "eigene_regel",
      glass_match: "Humagne Rouge",
    });
  });
});

describe("Gespeichertes Glas beim Öffnen", () => {
  const nebbiolo = rule({ key: "nebbiolo", label: "Nebbiolo" });

  it("bleibt, wenn es von einer eigenen Regel stammt, der Riedels Liste jetzt vorgeht", () => {
    const wine = { ...BAROLO, glass: "syrah_shiraz", glass_source: "eigene_regel" } as const;
    expect(keptGlass(wine, [nebbiolo])).toBe("syrah_shiraz");
    // Ohne Änderung gespeichert, wird daraus eine Wahl von Hand für diesen Wein.
    expect(resolveGlass(BAROLO, { glass: keptGlass(wine, [nebbiolo]), remember: false }, [nebbiolo]).fields).toMatchObject({
      glass: "syrah_shiraz",
      glass_source: "manuell",
    });
  });

  it("bleibt, wenn die KI es gewählt hat und der Wein heute auf der Liste steht", () => {
    const wine = { grapes: ["Chardonnay"], color: "weiss", glass: "riesling", glass_source: "ki" } as const;
    expect(keptGlass(wine, [])).toBe("riesling");
  });

  it("folgt der Empfehlung, wenn sie dasselbe Glas nennt oder nichts Eigenes gespeichert ist", () => {
    expect(keptGlass({ ...BAROLO, glass: "pinot_noir", glass_source: "riedel_liste" }, [nebbiolo])).toBe("");
    expect(keptGlass({ ...HUMAGNE, glass: "syrah_shiraz", glass_source: "eigene_regel" }, [rule()])).toBe("");
    expect(keptGlass({ ...HUMAGNE, glass: "syrah_shiraz", glass_source: "ki" }, [])).toBe("");
    expect(keptGlass({ ...HUMAGNE, glass: "cabernet_merlot", glass_source: "standard" }, [rule()])).toBe("");
    expect(keptGlass({ ...HUMAGNE, glass: null, glass_source: null }, [])).toBe("");
  });

  it("hält eine Wahl von Hand immer", () => {
    expect(keptGlass({ ...BAROLO, glass: "pinot_noir", glass_source: "manuell" }, [])).toBe("pinot_noir");
    expect(keptGlass({ ...BAROLO, color: null, glass: "riesling", glass_source: "manuell" }, [])).toBe("riesling");
  });
});

describe("Regeln zusammenführen", () => {
  it("ersetzt die Regel mit demselben Schlüssel und lässt die anderen stehen", () => {
    const white = rule({ color: "weiss", glass: "riesling" });
    const merged = withRule([rule(), white], rule({ glass: "pinot_noir", key: "Humagne  Rouge" }));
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
    stored("humagne", HUMAGNE),
    stored("zweiter", { name: "Humagne Réserve du Valais", grapes: ["Humagne Rouge"], color: "rot" }),
    stored("barolo", BAROLO),
    stored("pauillac", PAUILLAC),
    stored("von-hand", { ...HUMAGNE, name: "Vieilles Vignes" }, { glass: "pinot_noir", glass_source: "manuell" }),
    stored("weiss", { name: "Humagne Blanche", grapes: ["Humagne Blanche"], color: "weiss" }),
  ];
  const fromAi = stored("ki", HUMAGNE, {
    glass: "syrah_shiraz",
    glass_source: "ki",
    glass_match: "Syrah Alte Welt",
    glass_reason: "Würzig und kräftig.",
  });

  it("ändert nichts, solange sich keine Regel ändert", () => {
    expect(glassChanges(cellar, [], [])).toEqual([]);
    expect(glassChanges(cellar, [rule()], [rule()])).toEqual([]);
  });

  it("führt alle Weine nach, für die die neue Regel gilt", () => {
    const changes = glassChanges(cellar, [], [rule()]);
    expect(changes.map((change) => change.id)).toEqual(["humagne", "zweiter"]);
    expect(changes[0].fields).toEqual({
      glass: "syrah_shiraz",
      glass_source: "eigene_regel",
      glass_match: "Humagne Rouge",
      glass_reason: null,
    });
  });

  it("lässt Weine mit einer Wahl von Hand in Ruhe (SPEC §7)", () => {
    expect(glassChanges(cellar, [], [rule()]).some((change) => change.id === "von-hand")).toBe(false);
  });

  it("lässt Weine auf Riedels Liste in Ruhe", () => {
    const nebbiolo = rule({ key: "nebbiolo", label: "Nebbiolo" });
    expect(glassChanges(cellar, [], [nebbiolo])).toEqual([]);
  });

  it("lässt ein früher korrigiertes Glas stehen, wenn seine alte Regel oder eine andere wegfällt", () => {
    const nebbiolo = rule({ key: "nebbiolo", label: "Nebbiolo" });
    const corrected = stored("alt", BAROLO, { glass: "syrah_shiraz", glass_source: "eigene_regel", glass_match: "Nebbiolo" });
    expect(glassChanges([corrected], [nebbiolo], [])).toEqual([]);
    expect(glassChanges([corrected], [nebbiolo], [nebbiolo, rule()])).toEqual([]);
  });

  it("gibt nach dem Löschen einer Regel wieder die Empfehlung ohne sie", () => {
    const wine = stored("humagne", HUMAGNE, { glass: "syrah_shiraz", glass_source: "eigene_regel", glass_match: "Humagne Rouge" });
    expect(glassChanges([wine], [rule()], [])).toEqual([
      { id: "humagne", fields: { glass: "cabernet_merlot", glass_source: "standard", glass_match: null, glass_reason: null } },
    ]);
  });

  it("ersetzt eine gespeicherte Antwort der KI weder durch den Standard noch durch eine neue Antwort", () => {
    const learned = rule({ source: "ki", glass: "pinot_noir", matched_entry: "Mencia" });
    expect(glassChanges([fromAi], [learned], [])).toEqual([]);
    expect(glassChanges([fromAi], [], [learned])).toEqual([]);
    // Eine eigene Regel geht aber vor.
    expect(glassChanges([fromAi], [], [rule({ glass: "pinot_noir" })])).toHaveLength(1);
  });
});
