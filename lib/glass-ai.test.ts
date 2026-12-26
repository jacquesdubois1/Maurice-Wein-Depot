import { describe, expect, it } from "vitest";
import {
  aiRule,
  aiRuleTarget,
  glassFieldsFromAnswer,
  glassFieldsFromEntry,
  readGlassAnswer,
  readLabelWine,
  readWebGlass,
  sameGlassInput,
  savedAiGlass,
} from "@/lib/glass-ai";
import { describeGlassSource, findRule, glassChoices, recommendGlass, type WineForGlass } from "@/lib/glasses";

const cornalin: WineForGlass = {
  name: "Cornalin",
  appellation: "Valais",
  region: "Wallis",
  country: "Schweiz",
  grapes: ["Cornalin"],
  color: "rot",
};

describe("Antwort der KI zum Glas", () => {
  it("nimmt eines der sechs Gläser mit Eintrag und Begründung", () => {
    expect(
      readGlassAnswer({ glass: "syrah_shiraz", matched_entry: "Syrah Alte Welt", reason: "  Würzig und\nkräftig wie ein Syrah. " }),
    ).toEqual({ glass: "syrah_shiraz", matchedEntry: "Syrah Alte Welt", reason: "Würzig und kräftig wie ein Syrah." });
  });

  it("gilt nicht, wenn das Glas keines der sechs ist", () => {
    for (const raw of [null, "syrah_shiraz", {}, { glass: "Syrah" }, { glass: "syrah" }, { glass: 3 }, { glass: null }]) {
      expect(readGlassAnswer(raw)).toBeNull();
    }
  });

  it("zeigt den Eintrag im Wortlaut der Liste", () => {
    expect(readGlassAnswer({ glass: "cabernet_merlot", matched_entry: "cabernet  sauvignon" })?.matchedEntry).toBe(
      "Cabernet Sauvignon",
    );
  });

  it("nimmt das Glas, das Riedel für den Eintrag nennt, auch wenn die KI ein anderes angibt", () => {
    expect(readGlassAnswer({ glass: "cabernet_merlot", matched_entry: "Sangiovese", reason: "Passt." })).toMatchObject({
      glass: "syrah_shiraz",
      matchedEntry: "Sangiovese",
    });
  });

  it("merkt eine Antwort ohne Eintrag der Liste nicht für andere Weine", () => {
    expect(aiRule(cornalin, { glass: "syrah_shiraz", matchedEntry: null, reason: "Passt." })).toBeNull();
  });

  it("lässt einen Eintrag weg, den es auf Riedels Liste nicht gibt", () => {
    expect(readGlassAnswer({ glass: "syrah_shiraz", matched_entry: "Cornalin du Valais", reason: "Passt." })).toEqual({
      glass: "syrah_shiraz",
      matchedEntry: null,
      reason: "Passt.",
    });
    expect(readGlassAnswer({ glass: "syrah_shiraz", matched_entry: 4, reason: "" })).toEqual({
      glass: "syrah_shiraz",
      matchedEntry: null,
      reason: null,
    });
  });

  it("nimmt für Champagner kein Rotweinglas an", () => {
    const choices = glassChoices({ color: "weiss", sparkling: true });
    for (const matched of ["Rosé Champagne", "Champagne", "Blanc de Noirs", "Pinot Noir"]) {
      expect(readGlassAnswer({ glass: "pinot_noir", matched_entry: matched, reason: "Passt." }, choices)).toBeNull();
      expect(readGlassAnswer({ glass: "riesling", matched_entry: matched, reason: "" }, choices)).toMatchObject({ glass: "riesling", matchedEntry: null });
    }
    expect(readGlassAnswer({ glass: "riesling", matched_entry: "Riesling", reason: "" }, choices)).toMatchObject({ glass: "riesling", matchedEntry: "Riesling" });
  });

  it("merkt sich zu Schaumwein nichts: Es kommt auf das Haus an", () => {
    const answer = { glass: "riesling", matchedEntry: "Riesling", reason: null } as const;
    expect(aiRule({ grapes: ["Chardonnay"], color: "weiss", sparkling: true }, answer)).toBeNull();
    expect(aiRule({ grapes: ["Heida"], color: "weiss" }, answer)).not.toBeNull();
  });

  it("kürzt eine ausufernde Begründung", () => {
    expect(readGlassAnswer({ glass: "riesling", reason: "x".repeat(900) })?.reason).toHaveLength(300);
  });

  it("ergibt die vier Spalten des Weins", () => {
    const answer = readGlassAnswer({ glass: "syrah_shiraz", matched_entry: "Syrah Alte Welt", reason: "Würzig." });
    expect(answer && glassFieldsFromAnswer(answer)).toEqual({
      glass: "syrah_shiraz",
      glass_source: "ki",
      glass_match: "Syrah Alte Welt",
      glass_reason: "Würzig.",
    });
  });
});

describe("Antwort der KI merken", () => {
  it("merkt sie für die Hauptrebsorte", () => {
    expect(aiRuleTarget(cornalin)).toEqual({ key_type: "grape", key: "cornalin", label: "Cornalin" });
    expect(aiRuleTarget({ ...cornalin, grapes: [" ", "Humagne  Rouge", "Cornalin"] })).toEqual({
      key_type: "grape",
      key: "humagne rouge",
      label: "Humagne Rouge",
    });
  });

  it("merkt sie ohne Rebsorten für die Appellation", () => {
    expect(aiRuleTarget({ ...cornalin, grapes: [] })).toEqual({ key_type: "appellation", key: "valais", label: "Valais" });
  });

  it("merkt nichts, wenn nur die Region bekannt ist", () => {
    expect(aiRuleTarget({ region: "Wallis", country: "Schweiz", color: "rot" })).toBeNull();
    expect(aiRule({ region: "Wallis", color: "rot" }, { glass: "syrah_shiraz", matchedEntry: null, reason: null })).toBeNull();
  });

  it("trennt nach Farbe, Schaumwein und Süsswein", () => {
    const answer = { glass: "riesling" as const, matchedEntry: "Riesling", reason: "Frisch." };
    expect(aiRule({ grapes: ["Petite Arvine"], color: "weiss", sweet: true }, answer)).toEqual({
      key_type: "grape",
      key: "petite arvine",
      label: "Petite Arvine",
      color: "weiss",
      sparkling: false,
      sweet: true,
      glass: "riesling",
      source: "ki",
      matched_entry: "Riesling",
      reason: "Frisch.",
    });
  });

  it("gibt demselben Wein danach ohne neue Abfrage dasselbe Glas", () => {
    expect(recommendGlass(cornalin, []).source).toBe("standard");

    const answer = readGlassAnswer({ glass: "syrah_shiraz", matched_entry: "Syrah Alte Welt", reason: "Würzig und kräftig." });
    const rule = answer && aiRule(cornalin, answer);
    expect(rule).not.toBeNull();
    if (!rule) return;

    const other: WineForGlass = { name: "Cornalin Réserve", region: "Wallis", grapes: ["Cornalin"], color: "rot" };
    expect(findRule(other, [rule], "ki")).toBe(rule);
    const again = recommendGlass(other, [rule]);
    expect(again).toMatchObject({ glass: "syrah_shiraz", source: "ki", match: "Syrah Alte Welt", reason: "Würzig und kräftig." });
    expect(describeGlassSource(again.source, again.match)).toBe(
      "Nicht auf Riedels Liste. Am ähnlichsten: Syrah Alte Welt",
    );
    // Ein weisser Wein derselben Sorte bekommt die Antwort nicht.
    expect(recommendGlass({ ...other, color: "weiss" }, [rule]).source).toBe("standard");
  });
});

describe("Hat sich etwas geändert, wovon das Glas abhängt?", () => {
  it("nein, wenn nur die Schreibweise anders ist", () => {
    expect(sameGlassInput(cornalin, { ...cornalin, name: " cornalin ", grapes: ["CORNALIN", ""] })).toBe(true);
    expect(sameGlassInput({ color: "rot" }, { color: "rot", sparkling: false, sweet: false, oaked: null, grapes: [] })).toBe(
      true,
    );
  });

  it("ja bei Name, Herkunft, Rebsorten, Farbe oder Art", () => {
    const changes: Partial<WineForGlass>[] = [
      { name: "Humagne" },
      { appellation: "Fully" },
      { region: "Waadt" },
      { country: "Italien" },
      { grapes: ["Cornalin", "Syrah"] },
      { grapes: [] },
      { color: "rose" },
      { sparkling: true },
      { sweet: true },
      { oaked: true },
    ];
    for (const change of changes) expect(sameGlassInput(cornalin, { ...cornalin, ...change })).toBe(false);
  });
});

describe("Glas aus der Suche im Internet", () => {
  const sources = [
    { url: "https://weingut.ch/gamaret", title: "weingut.ch" },
    { url: "javascript:alert(1)", title: "x" },
  ];
  const data = { glass: "riesling", matched_entry: "syrah alte welt", reason: "Kräftig und würzig." };

  it("nimmt das Glas von Riedels Liste und zeigt nur sichere Quellen", () => {
    expect(readWebGlass({ text: "", sources, suggestions: "<a>x</a>", data })).toEqual({
      glass: "syrah_shiraz",
      matchedEntry: "Syrah Alte Welt",
      reason: "Kräftig und würzig.",
      sources: [sources[0]],
      suggestions: "<a>x</a>",
    });
  });

  it("zählt nicht ohne Eintrag der Liste", () => {
    expect(readWebGlass({ text: "", sources, suggestions: "", data: { ...data, matched_entry: "Gamaret" } })).toBeNull();
    expect(readWebGlass({ text: "", sources, suggestions: "" })).toBeNull();
  });

  it("speichert nur den Eintrag, nicht den Text aus der Suche", () => {
    expect(glassFieldsFromEntry("Syrah Alte Welt")).toEqual({
      glass: "syrah_shiraz",
      glass_source: "ki",
      glass_match: "Syrah Alte Welt",
      glass_reason: null,
    });
    for (const raw of ["Gamaret", "", null, undefined, 3]) expect(glassFieldsFromEntry(raw)).toBeNull();
  });

  it("prüft den Wein, den der Browser schickt", () => {
    const wine = { name: " Gamaret ", grapes: ["Gamaret"], color: "unbekannt", vintage: 2021, info: null };
    const read = readLabelWine({ wine, color: "rot" }, { currentYear: 2026 });
    expect(read).toMatchObject({ name: "Gamaret", grapes: ["Gamaret"], color: "rot", vintage: 2021 });
    expect(readLabelWine({ wine, color: "blau" }, { currentYear: 2026 })).toBeNull();
    expect(readLabelWine({ wine: {}, color: "rot" }, { currentYear: 2026 })).toBeNull();
    expect(readLabelWine(null, { currentYear: 2026 })).toBeNull();
  });

  it("nimmt die gespeicherte Antwort eines Weins mit", () => {
    const fields = glassFieldsFromEntry("Syrah Alte Welt")!;
    expect(savedAiGlass({ ...cornalin, ...fields })).toMatchObject({ fields, input: { grapes: ["Cornalin"], color: "rot" } });
    expect(savedAiGlass({ ...cornalin, ...fields, color: null })).toBeNull();
    expect(savedAiGlass({ ...cornalin, ...fields, glass_source: "manuell" })).toBeNull();
  });
});
