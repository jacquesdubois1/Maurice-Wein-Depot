import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  alignRule,
  entryByName,
  listedInstead,
  GLASS_KEYS,
  GLASS_NAMES,
  GLASS_SHORT_NAMES,
  RIEDEL_LIST,
  describeGlassSource,
  findRule,
  keysOf,
  matchRiedelList,
  normalizeTerm,
  recommendGlass,
  standardGlass,
  type GlassEntry,
  type GlassKey,
  type GlassRule,
  type WineColor,
  type WineForGlass,
} from "./glasses";
import { Constants, type Database } from "./supabase/database.types";

/** Glas laut Riedels Liste. `null` heisst: Der Wein steht nicht auf der Liste. */
function glassOf(wine: WineForGlass): GlassKey | null {
  return matchRiedelList(wine)?.entry.glass ?? null;
}

/** Eintrag der Liste, über den der Wein sein Glas bekommt. */
function entryOf(wine: WineForGlass): string | null {
  return matchRiedelList(wine)?.entry.label ?? null;
}

function entry(label: string): GlassEntry {
  const found = RIEDEL_LIST.find((candidate) => candidate.label === label);
  if (!found) throw new Error(`Kein Eintrag «${label}» in der Liste`);
  return found;
}

/** Eine Regel, wie sie in `glass_rules` steht. Ohne weitere Angaben: eigene Regel, rot. */
function rule(
  fields: Pick<GlassRule, "key_type" | "key" | "glass"> & Partial<GlassRule>,
): GlassRule {
  return {
    label: fields.key,
    color: "rot",
    sparkling: false,
    sweet: false,
    source: "manuell",
    matched_entry: null,
    reason: null,
    ...fields,
  };
}

// --- Pflicht-Tests -----------------------------------------------------------
// Jeder Fall aus SPEC §7 «Pflicht-Tests», in der Reihenfolge und mit dem Wortlaut von dort.
// Die Weine sind so erfasst, wie sie im Keller stehen: mit allen Angaben, nicht nur mit
// der einen, auf die es ankommt.

describe("Pflicht-Tests (SPEC §7)", () => {
  it("Pauillac → Cabernet/Merlot", () => {
    const wine: WineForGlass = {
      name: "Château Lynch-Bages",
      appellation: "Pauillac",
      region: "Bordeaux",
      grapes: ["Cabernet Sauvignon", "Merlot"],
      color: "rot",
      country: "Frankreich",
    };
    expect(recommendGlass(wine)).toEqual({
      glass: "cabernet_merlot",
      source: "riedel_liste",
      match: "Pauillac",
      reason: null,
    });
  });

  it("Barolo → Pinot Noir", () => {
    const wine: WineForGlass = {
      name: "Barolo Bussia",
      appellation: "Barolo",
      region: "Piemont",
      grapes: ["Nebbiolo"],
      color: "rot",
      country: "Italien",
    };
    expect(recommendGlass(wine)).toMatchObject({
      glass: "pinot_noir",
      source: "riedel_liste",
      match: "Barolo",
    });
  });

  it("Vino Nobile di Montepulciano → Syrah", () => {
    const wine: WineForGlass = {
      name: "Vino Nobile di Montepulciano Riserva",
      appellation: "Vino Nobile di Montepulciano",
      region: "Toskana",
      grapes: ["Sangiovese"],
      color: "rot",
      country: "Italien",
    };
    expect(recommendGlass(wine)).toMatchObject({
      glass: "syrah_shiraz",
      source: "riedel_liste",
      match: "Vino Nobile di Montepulciano",
    });
  });

  it("Montepulciano d'Abruzzo → Cabernet/Merlot", () => {
    const wine: WineForGlass = {
      name: "Montepulciano d'Abruzzo Riserva",
      appellation: "Montepulciano d'Abruzzo",
      region: "Abruzzen",
      grapes: ["Montepulciano"],
      color: "rot",
      country: "Italien",
    };
    expect(recommendGlass(wine)).toMatchObject({
      glass: "cabernet_merlot",
      source: "riedel_liste",
      match: "Montepulciano",
    });
  });

  it("Brunello → Cabernet/Merlot, Chianti (Sangiovese) → Syrah", () => {
    // Beide sind aus Sangiovese. Beim Brunello entscheidet die Appellation, beim Chianti
    // steht nur die Rebsorte auf der Liste.
    const brunello: WineForGlass = {
      name: "Brunello di Montalcino",
      appellation: "Brunello di Montalcino",
      region: "Toskana",
      grapes: ["Sangiovese"],
      color: "rot",
    };
    expect(recommendGlass(brunello)).toMatchObject({
      glass: "cabernet_merlot",
      source: "riedel_liste",
      match: "Brunello di Montalcino",
    });
    // Nur «Brunello» auf dem Etikett, sonst nichts erfasst
    expect(entryOf({ name: "Brunello 2016", color: "rot" })).toBe("Brunello di Montalcino");

    const chianti: WineForGlass = {
      name: "Chianti Classico Riserva",
      appellation: "Chianti Classico",
      region: "Toskana",
      grapes: ["Sangiovese", "Canaiolo"],
      color: "rot",
    };
    expect(recommendGlass(chianti)).toMatchObject({
      glass: "syrah_shiraz",
      source: "riedel_liste",
      match: "Sangiovese",
    });
  });

  it("Chablis → Chardonnay", () => {
    const wine: WineForGlass = {
      name: "Chablis Premier Cru Montmains",
      appellation: "Chablis",
      region: "Burgund",
      grapes: ["Chardonnay"],
      color: "weiss",
      // Chablis steht selbst auf der Liste; Holz spielt dafür keine Rolle.
      oaked: false,
    };
    expect(recommendGlass(wine)).toMatchObject({
      glass: "chardonnay",
      source: "riedel_liste",
      match: "Chablis",
    });
  });

  it("Chardonnay mit Holz → Chardonnay, ohne Holz → kein Listen-Treffer", () => {
    const wine: WineForGlass = {
      name: "Chardonnay",
      region: "Graubünden",
      grapes: ["Chardonnay"],
      color: "weiss",
      country: "Schweiz",
    };
    expect(recommendGlass({ ...wine, oaked: true })).toMatchObject({
      glass: "chardonnay",
      source: "riedel_liste",
      match: "Chardonnay (im Eichenfass gelagert)",
    });

    expect(matchRiedelList({ ...wine, oaked: false })).toBeNull();
    expect(recommendGlass({ ...wine, oaked: false })).toMatchObject({
      glass: "sauvignon_blanc",
      source: "standard",
    });
    // Holz unbekannt: Riedel nennt den Chardonnay nur bei einem Glas, also gilt dieses.
    expect(recommendGlass(wine)).toMatchObject({ glass: "chardonnay", source: "riedel_liste" });
  });

  it("Bordeaux weiss → Riesling", () => {
    const wine: WineForGlass = {
      name: "Château Reynon Blanc",
      appellation: "Bordeaux",
      region: "Bordeaux",
      grapes: ["Sauvignon Blanc", "Sémillon"],
      color: "weiss",
    };
    expect(recommendGlass(wine)).toMatchObject({
      glass: "riesling",
      source: "riedel_liste",
      match: "Bordeaux (weiss)",
    });
  });

  it("Fendant → Sauvignon Blanc", () => {
    const wine: WineForGlass = {
      name: "Fendant Les Murettes",
      appellation: "Valais",
      region: "Wallis",
      grapes: ["Fendant"],
      color: "weiss",
      country: "Schweiz",
    };
    expect(recommendGlass(wine)).toMatchObject({
      glass: "sauvignon_blanc",
      source: "riedel_liste",
      match: "Chasselas",
    });
    // Nur der Name ist erfasst
    expect(entryOf({ name: "Fendant du Valais", color: "weiss" })).toBe("Chasselas");
  });

  it("Rioja rot → Syrah, Rioja weiss → kein Listen-Treffer", () => {
    const red: WineForGlass = {
      name: "Viña Ardanza",
      appellation: "Rioja",
      region: "Rioja",
      grapes: ["Tempranillo", "Garnacha"],
      color: "rot",
    };
    expect(recommendGlass(red)).toMatchObject({
      glass: "syrah_shiraz",
      source: "riedel_liste",
      match: "Rioja",
    });

    const white: WineForGlass = {
      name: "Rioja Blanco",
      appellation: "Rioja",
      region: "Rioja",
      grapes: ["Viura"],
      color: "weiss",
    };
    expect(matchRiedelList(white)).toBeNull();
    expect(recommendGlass(white)).toMatchObject({ glass: "sauvignon_blanc", source: "standard" });
  });

  it("Hermitage weiss → Syrah", () => {
    const wine: WineForGlass = {
      name: "Chante-Alouette",
      appellation: "Hermitage",
      region: "Rhône",
      grapes: ["Marsanne", "Roussanne"],
      color: "weiss",
    };
    expect(recommendGlass(wine)).toMatchObject({
      glass: "syrah_shiraz",
      source: "riedel_liste",
      match: "Hermitage (weiss)",
    });
  });

  it("Shiraz aus Australien → Syrah", () => {
    const wine: WineForGlass = {
      name: "Bin 28 Kalimna",
      region: "Barossa Valley",
      grapes: ["Shiraz"],
      color: "rot",
      country: "Australien",
    };
    expect(recommendGlass(wine)).toMatchObject({
      glass: "syrah_shiraz",
      source: "riedel_liste",
      match: "Syrah Alte Welt",
    });
  });

  it("Spätburgunder → Pinot Noir", () => {
    const wine: WineForGlass = {
      name: "Spätburgunder Alte Reben",
      region: "Baden",
      grapes: ["Spätburgunder"],
      color: "rot",
      country: "Deutschland",
    };
    expect(recommendGlass(wine)).toMatchObject({
      glass: "pinot_noir",
      source: "riedel_liste",
      match: "Pinot Noir Alte Welt",
    });
  });

  it("Rivaner → Riesling, Müller-Thurgau → Sauvignon Blanc", () => {
    // Dieselbe Rebsorte, bei Riedel zwei Gläser. Das bleibt so.
    const rivaner: WineForGlass = {
      name: "Rivaner trocken",
      region: "Rheinhessen",
      grapes: ["Rivaner"],
      color: "weiss",
    };
    expect(recommendGlass(rivaner)).toMatchObject({
      glass: "riesling",
      source: "riedel_liste",
      match: "Rivaner",
    });

    const mueller: WineForGlass = {
      name: "Müller-Thurgau",
      region: "Thurgau",
      grapes: ["Müller-Thurgau"],
      color: "weiss",
    };
    expect(recommendGlass(mueller)).toMatchObject({
      glass: "sauvignon_blanc",
      source: "riedel_liste",
      match: "Müller-Thurgau",
    });
  });

  it("Côtes du Rhône Rosé → Riesling, beliebiger Rosé → Riesling", () => {
    const rhone: WineForGlass = {
      name: "Belleruche Rosé",
      appellation: "Côtes du Rhône",
      region: "Rhône",
      grapes: ["Grenache", "Cinsault"],
      color: "rose",
    };
    expect(recommendGlass(rhone)).toMatchObject({
      glass: "riesling",
      source: "riedel_liste",
      match: "Côtes du Rhône Rosé",
    });

    // Steht mit nichts auf der Liste – ausser damit, dass er ein Rosé ist.
    const any: WineForGlass = {
      name: "Œil-de-Perdrix",
      appellation: "Neuchâtel",
      region: "Drei-Seen-Land",
      grapes: ["Pinot Noir"],
      color: "rose",
      country: "Schweiz",
    };
    expect(matchRiedelList(any)).toMatchObject({ entry: { label: "Rosé" }, via: "fallback" });
    expect(recommendGlass(any)).toMatchObject({
      glass: "riesling",
      source: "riedel_liste",
      match: "Rosé",
    });
  });

  it("Sauternes-artig: Barsac → Sauvignon Blanc", () => {
    const wine: WineForGlass = {
      name: "Château Climens",
      appellation: "Barsac",
      region: "Bordeaux",
      grapes: ["Sémillon"],
      color: "weiss",
      sweet: true,
    };
    expect(recommendGlass(wine)).toMatchObject({
      glass: "sauvignon_blanc",
      source: "riedel_liste",
      match: "Barsac",
    });
  });

  it("Champagner weiss → kein Listen-Treffer", () => {
    const wine: WineForGlass = {
      name: "Bollinger Special Cuvée",
      appellation: "Champagne",
      region: "Champagne",
      grapes: ["Pinot Noir", "Chardonnay", "Pinot Meunier"],
      color: "weiss",
      sparkling: true,
    };
    expect(matchRiedelList(wine)).toBeNull();
    // Auch nicht über das Holz, in dem manche Häuser ausbauen
    expect(matchRiedelList({ ...wine, oaked: true })).toBeNull();
    expect(recommendGlass(wine)).toMatchObject({ glass: "chardonnay", source: "standard" });
  });

  // In der ersten Fassung der SPEC umgekehrt; geändert auf Wunsch vom 25.12.2026.
  it("Riedel-Liste schlägt manuelle Regel", () => {
    const wine: WineForGlass = {
      name: "Château Lynch-Bages",
      appellation: "Pauillac",
      region: "Bordeaux",
      grapes: ["Cabernet Sauvignon", "Merlot"],
      color: "rot",
    };
    const own = rule({
      key_type: "appellation",
      key: "pauillac",
      label: "Pauillac",
      glass: "syrah_shiraz",
    });

    expect(recommendGlass(wine)).toMatchObject({ glass: "cabernet_merlot" });
    expect(recommendGlass(wine, [own])).toEqual({
      glass: "cabernet_merlot",
      source: "riedel_liste",
      match: "Pauillac",
      reason: null,
    });
  });
});

// --- Die Liste ---------------------------------------------------------------

/** Riedels Liste, wie sie in der SPEC steht: pro Glas die Zeile «**Name:** a, b, c». */
function listInSpec(): Record<GlassKey, string[]> {
  const spec = readFileSync(new URL("../docs/SPEC.md", import.meta.url), "utf8");
  const lines = spec.split("\n");
  return Object.fromEntries(
    GLASS_KEYS.map((key) => {
      const start = `**${GLASS_SHORT_NAMES[key]}:** `;
      const line = lines.find((candidate) => candidate.startsWith(start));
      if (!line) throw new Error(`Die SPEC hat keine Zeile für ${GLASS_SHORT_NAMES[key]}`);
      return [key, line.slice(start.length).trim().split(", ")];
    }),
  ) as Record<GlassKey, string[]>;
}

function labelsOf(glass: GlassKey): string[] {
  return RIEDEL_LIST.filter((candidate) => candidate.glass === glass).map(
    (candidate) => candidate.label,
  );
}

const RED_GLASSES: readonly GlassKey[] = ["cabernet_merlot", "pinot_noir", "syrah_shiraz"];

/** Farben, die von der Regel «Rotwein-Glas = rot, Weisswein-Glas = weiss» abweichen (SPEC §7). */
const COLOR_EXCEPTIONS: Record<string, WineColor[]> = {
  // Rotwein-Gläser
  Montagny: ["weiss"],
  "Blanc de Noirs": ["weiss"],
  "Rosé Champagne": ["rose"],
  // Weisswein-Gläser
  Corvina: ["rot"],
  "Blauer Portugieser": ["rot"],
  Dolcetto: ["rot"],
  Dornfelder: ["rot"],
  Primitivo: ["rot"],
  Bardolino: ["rot", "rose"],
  Zinfandel: ["rot", "rose"],
  Lambrusco: ["rot"],
  "Côtes du Rhône Rosé": ["rose"],
  "Marsannay rosé": ["rose"],
  Rosé: ["rose"],
  Schilcher: ["rose"],
  "Côtes de Provence": ["rose", "weiss"],
  Muscadine: ["rot", "weiss", "rose"],
};

/** Einträge mit dieser Bedingung, als «Eintrag: Wert». */
function entriesWith<K extends keyof GlassEntry>(field: K): Record<string, GlassEntry[K]> {
  return Object.fromEntries(
    RIEDEL_LIST.filter((candidate) => candidate[field] !== undefined).map((candidate) => [
      candidate.label,
      candidate[field],
    ]),
  );
}

describe("Die sechs Gläser", () => {
  it("sind dieselben wie in der Datenbank, in derselben Reihenfolge", () => {
    expect(GLASS_KEYS).toEqual(Constants.public.Enums.glass_key);
  });

  it("heissen so wie in der SPEC", () => {
    expect(GLASS_NAMES).toEqual({
      cabernet_merlot: "RIEDEL Performance Cabernet / Merlot",
      pinot_noir: "RIEDEL Performance Pinot Noir",
      syrah_shiraz: "RIEDEL Performance Syrah / Shiraz",
      sauvignon_blanc: "RIEDEL Performance Sauvignon Blanc",
      riesling: "RIEDEL Performance Riesling",
      chardonnay: "RIEDEL Performance Chardonnay",
    });
  });
});

describe("Riedels Liste", () => {
  it.each(GLASS_KEYS)("%s: steht 1:1 so da wie in der SPEC", (glass) => {
    expect(labelsOf(glass)).toEqual(listInSpec()[glass]);
  });

  it("hat 181 Einträge: 23, 31, 53, 31, 34 und 9", () => {
    expect(GLASS_KEYS.map((glass) => labelsOf(glass).length)).toEqual([23, 31, 53, 31, 34, 9]);
    expect(RIEDEL_LIST).toHaveLength(181);
  });

  it("nennt keinen Eintrag zweimal", () => {
    const labels = RIEDEL_LIST.map((candidate) => candidate.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("legt jeden Eintrag so ab wie das Beispiel in der SPEC", () => {
    // toStrictEqual: Es gibt auch keine Felder mit dem Wert undefined.
    expect(entry("Hermitage (weiss)")).toStrictEqual({
      label: "Hermitage (weiss)",
      glass: "syrah_shiraz",
      type: "appellation",
      colors: ["weiss"],
      aliases: [],
    });
    for (const candidate of RIEDEL_LIST) {
      expect(Object.values(candidate), candidate.label).not.toContain(undefined);
    }
  });

  it("führt Crianza, Gran Reserva, Rosé und Smaragd als Stil", () => {
    for (const label of ["Crianza", "Gran Reserva", "Rosé", "Smaragd"]) {
      expect(entry(label).type, label).toBe("style");
    }
  });

  it("sperrt nach Farbe: Rotwein-Gläser rot, Weisswein-Gläser weiss, Zusätze und Ausnahmen laut SPEC", () => {
    for (const candidate of RIEDEL_LIST) {
      const qualifier = /\((rot|weiss)\)$/.exec(candidate.label)?.[1] as WineColor | undefined;
      const usual: WineColor = RED_GLASSES.includes(candidate.glass) ? "rot" : "weiss";
      const expected = COLOR_EXCEPTIONS[candidate.label] ?? [qualifier ?? usual];
      expect([...candidate.colors].sort(), candidate.label).toEqual([...expected].sort());
    }
    // Jede Ausnahme gehört zu einem Eintrag, den es gibt.
    for (const label of Object.keys(COLOR_EXCEPTIONS)) entry(label);
  });

  it("kennt Schaumwein nur dort, wo die SPEC ihn nennt", () => {
    expect(entriesWith("sparkling")).toEqual({
      // nur als Schaumwein; still gekelterten Blanc de Noirs gibt es auch
      "Blanc de Noirs": "only",
      // Champagner gibt es nur als Schaumwein – passt mit und ohne Schalter.
      "Rosé Champagne": "also",
      // SPEC: «rot, auch Schaumwein»
      Lambrusco: "also",
    });
  });

  it("kennt Süsswein nur bei den Einträgen, die Riedel dafür nennt", () => {
    expect(entriesWith("sweet")).toEqual({
      // Zusatz (süss): nur süss, denn es gibt beides auch trocken
      "Auslese (süss)": "only",
      "Tokaji (süss)": "only",
      // Diese Appellationen gibt es nur süss – sie passen mit und ohne Schalter.
      Barsac: "also",
      Loupiac: "also",
      "Quarts de Chaume": "also",
      // trocken oder süss
      "Riesling (Spätlese)": "also",
      Rosé: "also",
    });
  });

  it("verlangt Holz nur bei den beiden Einträgen mit dem Zusatz", () => {
    expect(entriesWith("oaked")).toEqual({
      "Chardonnay (im Eichenfass gelagert)": true,
      "Morillon (im Eichenfass gelagert)": true,
    });
  });

  it("unterscheidet Alte und Neue Welt nur beim Pinot Noir", () => {
    expect(entriesWith("world")).toEqual({
      "Pinot Noir Alte Welt": "old",
      "Pinot Noir Neue Welt": "new",
    });
  });

  it("hat genau einen Eintrag ohne Suchwort: den generischen Rosé", () => {
    expect(entriesWith("fallback")).toEqual({ Rosé: true });
    expect(keysOf(entry("Rosé"))).toEqual([]);
  });

  it("findet jeden Eintrag über jedes seiner Suchwörter, in jeder Angabe des Weins", () => {
    const problems: string[] = [];
    for (const candidate of RIEDEL_LIST) {
      // Ein Wein, der alle Bedingungen des Eintrags erfüllt
      const wine: WineForGlass = {
        color: candidate.colors[0],
        sparkling: candidate.sparkling === "only",
        sweet: candidate.sweet === "only",
        oaked: candidate.oaked ?? false,
        country: candidate.world === "new" ? "USA" : "Frankreich",
      };
      for (const key of keysOf(candidate)) {
        const asWritten: WineForGlass[] = [
          { ...wine, appellation: key },
          { ...wine, region: key },
          { ...wine, grapes: [key] },
          { ...wine, grapes: ["Unbekannte Sorte", key] },
          { ...wine, name: `Domaine Beispiel ${key} 2019` },
        ];
        for (const written of asWritten) {
          const found = entryOf(written);
          if (found !== candidate.label) {
            problems.push(`«${key}» sollte zu ${candidate.label} führen, führt zu ${found}`);
          }
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("hat kein doppeldeutiges Suchwort", () => {
    // Zwei Einträge dürfen dasselbe Suchwort haben, wenn kein Wein zu beiden passt
    // (andere Farbe, trocken und süss) oder wenn das Land entscheidet.
    const exclusive = (a: "only" | "also" | undefined, b: "only" | "also" | undefined) =>
      (a === "only" && b === undefined) || (a === undefined && b === "only");
    const byKey = new Map<string, GlassEntry[]>();
    for (const candidate of RIEDEL_LIST) {
      for (const key of keysOf(candidate)) {
        byKey.set(key, [...(byKey.get(key) ?? []), candidate]);
      }
    }

    const clashes: string[] = [];
    const shared: string[] = [];
    for (const [key, entries] of byKey) {
      if (entries.length > 1) shared.push(key);
      for (const a of entries) {
        for (const b of entries.slice(entries.indexOf(a) + 1)) {
          const sameWine =
            a.colors.some((color) => b.colors.includes(color)) &&
            !exclusive(a.sparkling, b.sparkling) &&
            !exclusive(a.sweet, b.sweet);
          const byCountry = a.world !== undefined && b.world !== undefined && a.world !== b.world;
          if (sameWine && !byCountry) clashes.push(`«${key}»: ${a.label} und ${b.label}`);
        }
      }
    }
    expect(clashes).toEqual([]);
    // Die geteilten Suchwörter sind genau die, die so gewollt sind.
    expect(shared.sort()).toEqual([
      "bordeaux",
      "borgogna",
      "bourgogne",
      "burgund",
      "burgundy",
      "chateauneuf du pape",
      "cotes du rhone",
      "hermitage",
      "pinot noir",
      "tokaj",
      "tokajer",
      "tokaji",
    ]);
  });
});

// --- Schreibweisen -----------------------------------------------------------

describe("normalizeTerm", () => {
  it.each([
    // SPEC: é→e, ğ→g, ı→i, ß→ss
    ["Médoc", "medoc"],
    ["Boğazkere", "bogazkere"],
    ["Kalecik Karası", "kalecik karasi"],
    ["Weißburgunder", "weissburgunder"],
    // Kleinschreibung, auch beim türkischen İ und beim I ohne Punkt
    ["KALECİK KARASI", "kalecik karasi"],
    ["PAUILLAC", "pauillac"],
    // weitere Akzente und Sonderzeichen aus der Liste
    ["Öküzgözü", "okuzgozu"],
    ["Çal Karası", "cal karasi"],
    ["Kratošija", "kratosija"],
    ["Albariño", "albarino"],
    ["Œil-de-Perdrix", "oeil de perdrix"],
    // Bindestriche und Satzzeichen als Leerzeichen
    ["Châteauneuf-du-Pape", "chateauneuf du pape"],
    ["Nero d'Avola", "nero d avola"],
    ["Nero d’Avola", "nero d avola"],
    ["Grenache/Garnacha", "grenache garnacha"],
    ["  Pouilly-Fuissé,  1er Cru ", "pouilly fuisse 1er cru"],
    // «St.» = «Saint»
    ["St. Emilion", "saint emilion"],
    ["St-Émilion", "saint emilion"],
    ["Saint-Émilion", "saint emilion"],
    ["Sankt Laurent", "saint laurent"],
    ["Ste-Croix-du-Mont", "sainte croix du mont"],
    ["", ""],
    ["–", ""],
  ])("«%s» → «%s»", (written, expected) => {
    expect(normalizeTerm(written)).toBe(expected);
  });

  it("ändert nichts mehr an einem Suchwort, das schon vergleichbar ist", () => {
    for (const candidate of RIEDEL_LIST) {
      for (const key of keysOf(candidate)) {
        expect(normalizeTerm(key), candidate.label).toBe(key);
      }
    }
  });

  it("lässt den Stamm «st» in anderen Wörtern in Ruhe", () => {
    expect(normalizeTerm("Steiermark")).toBe("steiermark");
    expect(normalizeTerm("Estate")).toBe("estate");
  });
});

// --- Suchen in der Liste -----------------------------------------------------

describe("matchRiedelList – Reihenfolge der Angaben", () => {
  it("nimmt die Appellation vor der Region", () => {
    // Absichtlich widersprüchlich erfasst: Die Region allein wäre «Burgunder (rot)».
    const wine: WineForGlass = {
      appellation: "Graves",
      region: "Burgund",
      color: "rot",
    };
    expect(matchRiedelList(wine)).toMatchObject({
      entry: { label: "Graves (rot)" },
      via: "appellation",
    });
  });

  it("nimmt die Region vor den Rebsorten", () => {
    const wine: WineForGlass = {
      appellation: "Entre-Deux-Mers",
      region: "Bordeaux",
      grapes: ["Sauvignon Blanc"],
      color: "weiss",
    };
    expect(matchRiedelList(wine)).toMatchObject({
      entry: { label: "Bordeaux (weiss)", glass: "riesling" },
      via: "region",
    });
  });

  it("nimmt die Hauptsorte vor den übrigen Rebsorten", () => {
    expect(glassOf({ grapes: ["Merlot", "Syrah"], color: "rot" })).toBe("cabernet_merlot");
    expect(glassOf({ grapes: ["Syrah", "Merlot"], color: "rot" })).toBe("syrah_shiraz");
  });

  it("geht zur nächsten Rebsorte, wenn die Hauptsorte nicht auf der Liste steht", () => {
    const wine: WineForGlass = { grapes: ["Gamaret", "Garanoir", "Merlot"], color: "rot" };
    expect(matchRiedelList(wine)).toMatchObject({ entry: { label: "Merlot" }, via: "grapes" });
  });

  it("nimmt den Namen zuletzt", () => {
    const wine: WineForGlass = { name: "Barolo Riserva", grapes: ["Merlot"], color: "rot" };
    expect(matchRiedelList(wine)).toMatchObject({ entry: { label: "Merlot" }, via: "grapes" });
    expect(matchRiedelList({ name: "Barolo Riserva", color: "rot" })).toMatchObject({
      entry: { label: "Barolo" },
      via: "name",
    });
  });

  it("geht zur nächsten Angabe, wenn die Farbe einen Treffer sperrt", () => {
    // Roter Sancerre: Der Eintrag Sancerre gilt für Weisswein.
    const wine: WineForGlass = {
      appellation: "Sancerre",
      region: "Loire",
      grapes: ["Pinot Noir"],
      color: "rot",
    };
    expect(matchRiedelList(wine)).toMatchObject({
      entry: { label: "Pinot Noir Alte Welt" },
      via: "grapes",
    });
  });

  it("überspringt leere Angaben", () => {
    const wine: WineForGlass = {
      name: " ",
      appellation: "",
      region: null,
      grapes: ["", "Malbec"],
      color: "rot",
    };
    expect(entryOf(wine)).toBe("Malbec");
    expect(matchRiedelList({ color: "rot" })).toBeNull();
    expect(matchRiedelList({ color: "weiss", grapes: [] })).toBeNull();
  });
});

describe("matchRiedelList – Schreibweisen", () => {
  it.each<[string, WineForGlass, string]>([
    ["Akzente", { appellation: "Saint-Émilion Grand Cru", color: "rot" }, "St. Emilion"],
    ["St ohne Punkt", { appellation: "St-Estèphe", color: "rot" }, "St. Estèphe"],
    ["Saint ausgeschrieben", { appellation: "Saint-Julien", color: "rot" }, "St. Julien"],
    ["Bindestrich", { appellation: "Pessac-Léognan", color: "rot" }, "Pessac Leognan (rot)"],
    ["Bindestrich", { appellation: "Crozes-Hermitage", color: "rot" }, "Crozes Hermitage"],
    ["Bindestrich", { appellation: "Côte-Rôtie", color: "rot" }, "Côte Rôtie"],
    ["Bindestrich", { appellation: "Moulin-à-Vent", color: "rot" }, "Moulin à vent"],
    ["Bindestrich", { appellation: "Nuits-Saint-Georges", color: "rot" }, "Nuits Saint Georges"],
    ["ohne Bindestrich", { appellation: "Vosne Romanée", color: "rot" }, "Vosne-Romanée"],
    ["Grossbuchstaben", { grapes: ["KALECİK KARASI"], color: "rot" }, "Kalecik Karası"],
    ["ohne Akzent", { grapes: ["Mourvedre"], color: "rot" }, "Mourvèdre"],
    ["mit Akzent", { grapes: ["Mencía"], color: "rot" }, "Mencia"],
    ["Apostroph", { grapes: ["Nero d’Avola"], color: "rot" }, "Nero d'Avola"],
    ["ss statt ß", { grapes: ["Weißer Riesling"], color: "weiss" }, "Riesling"],
  ])("%s: %o → %s", (_what, wine, label) => {
    expect(entryOf(wine)).toBe(label);
  });

  it("findet nur ganze Wörter", () => {
    // «Weissburgunder» ist kein «Burgunder», «Pinotage» kein «Pinot Noir».
    expect(matchRiedelList({ grapes: ["Weissburgunder"], color: "weiss" })).toBeNull();
    expect(matchRiedelList({ name: "Riojano", color: "rot" })).toBeNull();
    expect(entryOf({ grapes: ["Pinotage"], color: "rot" })).toBe("Pinotage");
    expect(entryOf({ grapes: ["Welschriesling"], color: "weiss" })).toBe("Welschriesling");
  });
});

describe("matchRiedelList – längster Treffer", () => {
  it("nimmt «Vino Nobile di Montepulciano» vor «Montepulciano»", () => {
    expect(entryOf({ name: "Vino Nobile di Montepulciano", color: "rot" })).toBe(
      "Vino Nobile di Montepulciano",
    );
    expect(entryOf({ name: "Nobile di Montepulciano Riserva", color: "rot" })).toBe(
      "Vino Nobile di Montepulciano",
    );
  });

  it.each<[WineForGlass, string, GlassKey]>([
    // Riesling-Silvaner ist Müller-Thurgau und kein Riesling.
    [{ grapes: ["Riesling-Silvaner"], color: "weiss" }, "Müller-Thurgau", "sauvignon_blanc"],
    [{ grapes: ["Riesling x Sylvaner"], color: "weiss" }, "Müller-Thurgau", "sauvignon_blanc"],
    [{ grapes: ["Riesling Italico"], color: "weiss" }, "Welschriesling", "riesling"],
    [{ name: "Riesling Smaragd Kellerberg", color: "weiss" }, "Riesling Smaragd", "riesling"],
    [{ name: "Amarone della Valpolicella Classico", color: "rot" }, "Amarone", "syrah_shiraz"],
    [{ name: "Rioja Gran Reserva 904", color: "rot" }, "Gran Reserva", "syrah_shiraz"],
    [{ grapes: ["Garnacha Blanca"], color: "weiss" }, "Garnatxa Blanca", "chardonnay"],
    [{ grapes: ["Muscat Bailey A"], color: "rot" }, "Muscat Bailey A", "pinot_noir"],
    [{ grapes: ["Gelber Muskateller"], color: "weiss" }, "Gelber Muskateller", "sauvignon_blanc"],
    [{ grapes: ["Petite Syrah"], color: "rot" }, "Petite Sirah", "syrah_shiraz"],
    [{ appellation: "Chambolle-Musigny", color: "rot" }, "Chambolle Musigny", "pinot_noir"],
    [{ grapes: ["Blauer Burgunder"], color: "rot" }, "Blauburgunder", "pinot_noir"],
  ])("%o → %s", (wine, label, glass) => {
    expect(matchRiedelList(wine)?.entry).toMatchObject({ label, glass });
  });

  it("nimmt bei gleicher Länge, was weiter vorn steht", () => {
    expect(entryOf({ name: "Merlot Malbec Reserve", color: "rot" })).toBe("Merlot");
    expect(entryOf({ name: "Malbec Merlot Reserve", color: "rot" })).toBe("Malbec");
  });

  it("zählt ein Wort zum längsten Begriff der Liste, in dem es steht", () => {
    // Weisser Crozes-Hermitage ist kein «Hermitage (weiss)», auch wenn «Crozes Hermitage»
    // selbst nur für Rotwein gilt.
    const crozes: WineForGlass = {
      appellation: "Crozes-Hermitage",
      region: "Rhône",
      grapes: ["Marsanne"],
      color: "weiss",
    };
    expect(matchRiedelList(crozes)).toBeNull();

    // Weiss gekelterter Cabernet Sauvignon ist kein Sauvignon Blanc.
    expect(matchRiedelList({ grapes: ["Cabernet Sauvignon"], color: "weiss" })).toBeNull();

    // Steht das kurze Wort noch einmal für sich da, zählt es.
    expect(entryOf({ name: "Hermitage und Crozes-Hermitage", color: "weiss" })).toBe(
      "Hermitage (weiss)",
    );
  });
});

describe("matchRiedelList – Farb-Sperre", () => {
  it.each<[string, WineForGlass, string | null]>([
    ["weisser Merlot aus dem Tessin", { grapes: ["Merlot"], color: "weiss" }, null],
    ["weisser Châteauneuf-du-Pape", { appellation: "Châteauneuf-du-Pape", color: "weiss" }, "Châteauneuf-du-Pape (weiss)"],
    ["roter Châteauneuf-du-Pape", { appellation: "Châteauneuf-du-Pape", color: "rot" }, "Châteauneuf-du-Pape (rot)"],
    ["roter Côtes du Rhône", { appellation: "Côtes du Rhône", color: "rot" }, "Côtes du Rhône Rouge"],
    ["weisser Côtes du Rhône", { appellation: "Côtes du Rhône", color: "weiss" }, null],
    ["roter Burgunder", { region: "Burgund", color: "rot" }, "Burgunder (rot)"],
    ["weisser Burgunder", { region: "Bourgogne", color: "weiss" }, "Burgundy (weiss)"],
    ["Montagny ist weiss", { appellation: "Montagny 1er Cru", color: "weiss" }, "Montagny"],
    ["Primitivo ist rot", { appellation: "Primitivo di Manduria", color: "rot" }, "Primitivo"],
    ["Bardolino rot", { appellation: "Bardolino", color: "rot" }, "Bardolino"],
    ["Bardolino Chiaretto", { appellation: "Bardolino Chiaretto", color: "rose" }, "Bardolino"],
    ["Bardolino gibt es nicht weiss", { appellation: "Bardolino", color: "weiss" }, null],
    ["Côtes de Provence rosé", { appellation: "Côtes de Provence", color: "rose" }, "Côtes de Provence"],
    ["Côtes de Provence weiss", { appellation: "Côtes de Provence", color: "weiss" }, "Côtes de Provence"],
    ["Côtes de Provence rot", { appellation: "Côtes de Provence", color: "rot" }, null],
    ["roter Marsannay", { appellation: "Marsannay", color: "rot" }, null],
    ["Marsannay rosé", { appellation: "Marsannay", color: "rose" }, "Marsannay rosé"],
    ["Schilcher", { name: "Schilcher Klassik", grapes: ["Blauer Wildbacher"], color: "rose" }, "Schilcher"],
    ["Zinfandel rosé", { grapes: ["Zinfandel"], color: "rose" }, "Zinfandel"],
    ["Rosé aus Grenache", { grapes: ["Grenache"], color: "rose" }, "Rosé"],
  ])("%s", (_what, wine, label) => {
    expect(entryOf(wine)).toBe(label);
  });

  it("gibt dem Primitivo das Riesling-Glas, wie Riedel es will", () => {
    expect(glassOf({ grapes: ["Primitivo"], color: "rot" })).toBe("riesling");
  });
});

describe("matchRiedelList – Schaumwein", () => {
  const champagne: WineForGlass = {
    appellation: "Champagne",
    region: "Champagne",
    grapes: ["Pinot Noir", "Chardonnay"],
    color: "rose",
    sparkling: true,
  };

  it("kennt den Rosé Champagne", () => {
    expect(matchRiedelList(champagne)?.entry).toMatchObject({
      label: "Rosé Champagne",
      glass: "pinot_noir",
    });
    expect(entryOf({ name: "Champagner Rosé Brut", color: "rose", sparkling: true })).toBe(
      "Rosé Champagne",
    );
  });

  it("kennt den Blanc de Noirs, aber nur als Schaumwein", () => {
    const wine: WineForGlass = {
      name: "Blanc de Noirs Brut",
      appellation: "Champagne",
      color: "weiss",
      sparkling: true,
    };
    expect(matchRiedelList(wine)?.entry).toMatchObject({
      label: "Blanc de Noirs",
      glass: "pinot_noir",
    });
    expect(matchRiedelList({ name: "Blanc de Noirs", color: "weiss" })).toBeNull();
  });

  it("nimmt den Lambrusco mit und ohne Perlen", () => {
    const wine: WineForGlass = { name: "Lambrusco di Sorbara", color: "rot" };
    expect(glassOf(wine)).toBe("sauvignon_blanc");
    expect(glassOf({ ...wine, sparkling: true })).toBe("sauvignon_blanc");
  });

  it("findet andere Schaumweine nicht über Einträge für Stillwein", () => {
    const sparkling: WineForGlass[] = [
      { name: "Prosecco Superiore", appellation: "Prosecco", grapes: ["Glera"], color: "weiss" },
      { name: "Riesling Sekt Brut", grapes: ["Riesling"], color: "weiss" },
      { name: "Crémant de Bourgogne", region: "Burgund", grapes: ["Chardonnay"], color: "weiss", oaked: true },
      { name: "Crémant d'Alsace Rosé", grapes: ["Pinot Noir"], color: "rose" },
      { name: "Sparkling Shiraz", grapes: ["Shiraz"], color: "rot", country: "Australien" },
    ];
    for (const wine of sparkling) {
      expect(matchRiedelList({ ...wine, sparkling: true }), wine.name ?? "").toBeNull();
      expect(recommendGlass({ ...wine, sparkling: true })).toMatchObject({
        glass: "chardonnay",
        source: "standard",
      });
    }
  });

  it("erkennt den Rosé Champagne auch, wenn der Schalter «Schaumwein» fehlt", () => {
    // Champagner gibt es nur als Schaumwein. Ohne diese Nachsicht bekäme er das Glas
    // für gewöhnlichen Rosé.
    expect(entryOf({ ...champagne, sparkling: false })).toBe("Rosé Champagne");
    // Für weissen und roten Wein gilt der Eintrag nie.
    expect(matchRiedelList({ appellation: "Champagne", color: "weiss" })).toBeNull();
    expect(matchRiedelList({ appellation: "Coteaux Champenois", region: "Champagne", color: "rot" })).toBeNull();
  });

  it("übergeht gemerkte Antworten der KI zu Schaumwein, eigene Regeln nicht", () => {
    const wine: WineForGlass = { appellation: "Champagne", grapes: ["Pinot Noir"], color: "weiss", sparkling: true };
    const learned: GlassRule = {
      key_type: "grape", key: "pinot noir", label: "Pinot Noir", color: "weiss", sparkling: true, sweet: false,
      glass: "pinot_noir", source: "ki", matched_entry: "Rosé Champagne", reason: null,
    };
    expect(recommendGlass(wine, [learned])).toMatchObject({ glass: "chardonnay", source: "standard" });
    expect(recommendGlass(wine, [{ ...learned, glass: "riesling", source: "manuell" }])).toMatchObject({ glass: "riesling", source: "eigene_regel" });
    // Weisser Stillwein: Ein gemerktes Rotweinglas zählt auch nicht.
    const heida = { ...learned, key: "heida", label: "Heida", sparkling: false };
    expect(recommendGlass({ grapes: ["Heida"], color: "weiss" }, [heida]).source).toBe("standard");
    expect(recommendGlass({ grapes: ["Heida"], color: "weiss" }, [{ ...heida, glass: "riesling" }]).source).toBe("ki");
  });

  it("nimmt den generischen Rosé nicht für Schaumwein", () => {
    const wine: WineForGlass = { name: "Rosé Brut", color: "rose" };
    expect(matchRiedelList(wine)).toMatchObject({ entry: { label: "Rosé" }, via: "fallback" });
    expect(matchRiedelList({ ...wine, sparkling: true })).toBeNull();
  });
});

describe("matchRiedelList – Süsswein", () => {
  it.each(["Barsac", "Loupiac", "Quarts de Chaume"])(
    "%s passt mit und ohne Schalter «Süsswein»",
    (appellation) => {
      const wine: WineForGlass = { appellation, color: "weiss" };
      expect(matchRiedelList({ ...wine, sweet: true })?.entry).toMatchObject({
        label: appellation,
        glass: "sauvignon_blanc",
      });
      expect(entryOf(wine)).toBe(appellation);
    },
  );

  it("findet einen Sauternes nicht über «Bordeaux (weiss)»", () => {
    const wine: WineForGlass = {
      name: "Château Rieussec",
      appellation: "Sauternes",
      region: "Bordeaux",
      grapes: ["Sémillon", "Sauvignon Blanc"],
      color: "weiss",
      sweet: true,
    };
    expect(matchRiedelList(wine)).toBeNull();
    expect(recommendGlass(wine)).toMatchObject({ glass: "sauvignon_blanc", source: "standard" });
  });

  it("unterscheidet Tokaji süss und trocken", () => {
    const aszu: WineForGlass = {
      name: "Tokaji Aszú 5 Puttonyos",
      region: "Tokaj",
      grapes: ["Furmint"],
      color: "weiss",
      sweet: true,
    };
    expect(entryOf(aszu)).toBe("Tokaji (süss)");
    expect(entryOf({ ...aszu, name: "Furmint", sweet: false })).toBe("Tokaji (trocken)");
  });

  it("gibt der süssen Auslese ihr Glas und der trockenen das der Rebsorte", () => {
    const auslese: WineForGlass = {
      name: "Wehlener Sonnenuhr Riesling Auslese",
      color: "weiss",
    };
    expect(matchRiedelList({ ...auslese, sweet: true })?.entry).toMatchObject({
      label: "Auslese (süss)",
      glass: "sauvignon_blanc",
    });
    expect(matchRiedelList(auslese)?.entry).toMatchObject({ label: "Riesling", glass: "riesling" });
  });

  it("nimmt die Riesling Spätlese trocken wie süss", () => {
    const wine: WineForGlass = { name: "Riesling Spätlese", color: "weiss" };
    expect(entryOf(wine)).toBe("Riesling (Spätlese)");
    expect(entryOf({ ...wine, sweet: true })).toBe("Riesling (Spätlese)");
  });

  it("findet Portwein nicht über seine Rebsorten", () => {
    const port: WineForGlass = {
      name: "Late Bottled Vintage Port",
      appellation: "Porto",
      region: "Douro",
      grapes: ["Touriga Nacional", "Tinta Roriz"],
      color: "rot",
      sweet: true,
    };
    expect(matchRiedelList(port)).toBeNull();
    // Ein trockener Rotwein aus denselben Trauben steht auf der Liste.
    expect(entryOf({ ...port, name: "Douro Tinto", appellation: "Douro", sweet: false })).toBe(
      "Touriga Nacional",
    );
  });

  it("nimmt auch einen süssen Rosé als Rosé", () => {
    expect(matchRiedelList({ name: "Rosé", color: "rose", sweet: true })).toMatchObject({
      entry: { label: "Rosé" },
      via: "fallback",
    });
  });
});

describe("matchRiedelList – Holz", () => {
  it("schliesst Chardonnay und Morillon nur aus, wenn klar kein Eichenfass im Spiel war", () => {
    for (const grape of ["Chardonnay", "Morillon"]) {
      const wine: WineForGlass = { grapes: [grape], color: "weiss" };
      expect(glassOf({ ...wine, oaked: true }), grape).toBe("chardonnay");
      expect(matchRiedelList({ ...wine, oaked: false }), grape).toBeNull();
      expect(glassOf({ ...wine, oaked: null }), grape).toBe("chardonnay");
    }
  });

  it("fragt bei allen anderen Einträgen nicht nach Holz", () => {
    expect(glassOf({ appellation: "Meursault", color: "weiss" })).toBe("chardonnay");
    expect(glassOf({ appellation: "Pouilly-Fuissé", color: "weiss", oaked: false })).toBe(
      "chardonnay",
    );
    expect(glassOf({ grapes: ["Sauvignon Blanc"], color: "weiss", oaked: true })).toBe(
      "sauvignon_blanc",
    );
  });
});

describe("matchRiedelList – Alte und Neue Welt", () => {
  it.each<[string | null, string]>([
    ["USA", "Pinot Noir Neue Welt"],
    ["U.S.A.", "Pinot Noir Neue Welt"],
    ["Vereinigte Staaten von Amerika", "Pinot Noir Neue Welt"],
    ["Neuseeland", "Pinot Noir Neue Welt"],
    ["New Zealand", "Pinot Noir Neue Welt"],
    ["Südafrika", "Pinot Noir Neue Welt"],
    ["Chile", "Pinot Noir Neue Welt"],
    ["Frankreich", "Pinot Noir Alte Welt"],
    ["Schweiz", "Pinot Noir Alte Welt"],
    ["Deutschland", "Pinot Noir Alte Welt"],
    // Land unbekannt: Alte Welt
    [null, "Pinot Noir Alte Welt"],
  ])("Pinot Noir aus %s → %s", (country, label) => {
    expect(entryOf({ grapes: ["Pinot Noir"], color: "rot", country })).toBe(label);
  });

  it("führt Syrah und Shiraz von überall zum selben Eintrag", () => {
    for (const country of ["Frankreich", "Australien", "USA", "Schweiz"]) {
      for (const grape of ["Syrah", "Shiraz"]) {
        expect(matchRiedelList({ grapes: [grape], color: "rot", country })?.entry).toMatchObject({
          label: "Syrah Alte Welt",
          glass: "syrah_shiraz",
        });
      }
    }
  });
});

describe("matchRiedelList – Synonyme", () => {
  // SPEC §7: «Mindestens» diese.
  it.each<[string, WineColor, string]>([
    ["Syrah", "rot", "Syrah Alte Welt"],
    ["Shiraz", "rot", "Syrah Alte Welt"],
    ["Pinot Noir", "rot", "Pinot Noir Alte Welt"],
    ["Spätburgunder", "rot", "Pinot Noir Alte Welt"],
    ["Pinot Nero", "rot", "Pinot Noir Alte Welt"],
    ["Garnacha", "rot", "Grenache/Garnacha"],
    ["Grenache", "rot", "Grenache/Garnacha"],
    ["Tinto Fino", "rot", "Tempranillo"],
    ["Tinta del País", "rot", "Tempranillo"],
    ["Fendant", "weiss", "Chasselas"],
    ["Gutedel", "weiss", "Chasselas"],
  ])("%s (%s) → %s", (grape, color, label) => {
    expect(entryOf({ grapes: [grape], color })).toBe(label);
  });

  it("stellt Chardonnay mit Holz dem Morillon gleich", () => {
    const chardonnay = matchRiedelList({ grapes: ["Chardonnay"], color: "weiss", oaked: true });
    const morillon = matchRiedelList({ grapes: ["Morillon"], color: "weiss", oaked: true });
    expect(chardonnay?.entry.glass).toBe("chardonnay");
    expect(morillon?.entry.glass).toBe("chardonnay");
  });

  it("legt Rivaner und Müller-Thurgau nicht zusammen", () => {
    expect(keysOf(entry("Müller-Thurgau"))).not.toContain("rivaner");
    expect(keysOf(entry("Rivaner"))).toEqual(["rivaner"]);
    expect(entry("Rivaner").glass).not.toBe(entry("Müller-Thurgau").glass);
  });

  // Namen, unter denen die Weine in der Schweiz und nebenan im Regal stehen
  it.each<[string, WineForGlass, string]>([
    ["Clevner vom Zürichsee", { name: "Uetiker Clevner", color: "rot" }, "Blauburgunder"],
    ["Blauburgunder", { grapes: ["Blauburgunder"], region: "Schaffhausen", color: "rot" }, "Blauburgunder"],
    ["Dôle", { appellation: "Dôle", region: "Wallis", grapes: ["Pinot Noir", "Gamay"], color: "rot" }, "Pinot Noir Alte Welt"],
    ["Morgon", { appellation: "Morgon", region: "Beaujolais", grapes: ["Gamay"], color: "rot" }, "Beaujolais Cru"],
    ["Fleurie", { appellation: "Fleurie", color: "rot" }, "Beaujolais Cru"],
    ["Moulin-à-Vent", { appellation: "Moulin-à-Vent", color: "rot" }, "Moulin à vent"],
    ["Lemberger", { grapes: ["Lemberger"], color: "rot" }, "Blaufränkisch"],
    ["Monastrell", { grapes: ["Monastrell"], color: "rot" }, "Mourvèdre"],
    ["Tinta Roriz", { grapes: ["Tinta Roriz"], color: "rot" }, "Tempranillo"],
    ["Morellino di Scansano", { appellation: "Morellino di Scansano", color: "rot" }, "Sangiovese"],
    ["Ventoux", { appellation: "Ventoux", color: "rot" }, "Côtes du Ventoux"],
    ["Mosel", { region: "Mosel", grapes: ["Elbling"], color: "weiss" }, "Mosel-Saar-Ruwer"],
    ["Silvaner", { grapes: ["Silvaner"], color: "weiss" }, "Sylvaner"],
    ["Moscato", { name: "Moscato Giallo", color: "weiss" }, "Muskateller"],
    ["Fumé Blanc", { name: "Fumé Blanc", color: "weiss", country: "USA" }, "Sauvignon Blanc"],
    ["Grenache Blanc", { grapes: ["Grenache Blanc"], color: "weiss" }, "Garnatxa Blanca"],
    ["Puligny-Montrachet", { appellation: "Puligny-Montrachet", color: "weiss" }, "Montrachet"],
    ["Clos de Vougeot", { appellation: "Clos de Vougeot", color: "rot" }, "Vougeot"],
  ])("%s", (_what, wine, label) => {
    expect(entryOf(wine)).toBe(label);
  });

  it("verwechselt Mont-sur-Rolle nicht mit der Rebsorte Rolle (Vermentino)", () => {
    const wine: WineForGlass = {
      name: "Mont-sur-Rolle Grand Cru",
      appellation: "Mont-sur-Rolle",
      region: "La Côte",
      color: "weiss",
    };
    expect(matchRiedelList(wine)).toBeNull();
    expect(entryOf({ ...wine, grapes: ["Chasselas"] })).toBe("Chasselas");
  });

  it("hält die Stadt Montepulciano und die Rebsorte auseinander", () => {
    // Rosso und Vin Santo di Montepulciano sind aus der Toskana und stehen nicht auf der Liste.
    const rosso: WineForGlass = {
      name: "Rosso di Montepulciano",
      appellation: "Rosso di Montepulciano",
      color: "rot",
    };
    expect(matchRiedelList(rosso)).toBeNull();
    expect(entryOf({ ...rosso, grapes: ["Sangiovese"] })).toBe("Sangiovese");
    expect(
      matchRiedelList({ appellation: "Vin Santo di Montepulciano", color: "weiss", sweet: true }),
    ).toBeNull();
  });
});

describe("matchRiedelList – Lücken der Liste (SPEC §7)", () => {
  // «Riedels Liste hat Lücken»: Diese Weine dürfen keinen Treffer haben, sonst steht
  // «Laut Riedel» bei einer Empfehlung, die Riedel nie gegeben hat.
  it.each<[string, WineForGlass, GlassKey]>([
    ["weisser Champagner", { appellation: "Champagne", grapes: ["Chardonnay"], color: "weiss", sparkling: true }, "chardonnay"],
    ["Prosecco", { appellation: "Prosecco", grapes: ["Glera"], color: "weiss", sparkling: true }, "chardonnay"],
    ["Portwein", { name: "Tawny Port", appellation: "Porto", color: "rot", sweet: true }, "cabernet_merlot"],
    ["Pinot Gris", { grapes: ["Pinot Gris"], region: "Elsass", color: "weiss" }, "sauvignon_blanc"],
    ["Grauburgunder", { grapes: ["Grauer Burgunder"], region: "Baden", color: "weiss" }, "sauvignon_blanc"],
    ["Viognier", { appellation: "Condrieu", grapes: ["Viognier"], color: "weiss" }, "sauvignon_blanc"],
    ["Chardonnay ohne Holz", { grapes: ["Chardonnay"], color: "weiss", oaked: false }, "sauvignon_blanc"],
    ["Petite Arvine", { grapes: ["Petite Arvine"], region: "Wallis", color: "weiss" }, "sauvignon_blanc"],
    ["Heida", { grapes: ["Heida"], appellation: "Visperterminen", color: "weiss" }, "sauvignon_blanc"],
    ["Cornalin", { grapes: ["Cornalin"], region: "Wallis", color: "rot" }, "cabernet_merlot"],
    ["Humagne Rouge", { grapes: ["Humagne Rouge"], region: "Wallis", color: "rot" }, "cabernet_merlot"],
  ])("%s steht nicht auf der Liste", (_what, wine, standard) => {
    expect(matchRiedelList(wine)).toBeNull();
    expect(recommendGlass(wine)).toEqual({
      glass: standard,
      source: "standard",
      match: null,
      reason: null,
    });
  });
});

// --- Regeln ------------------------------------------------------------------

describe("findRule", () => {
  const arvine: WineForGlass = {
    name: "Petite Arvine de Fully",
    appellation: "Valais",
    region: "Wallis",
    grapes: ["Petite Arvine", "Heida"],
    color: "weiss",
  };

  it("findet eine Regel für die Appellation, die Region oder die Hauptrebsorte", () => {
    for (const [key_type, key] of [
      ["appellation", "valais"],
      ["grape", "petite arvine"],
    ] as const) {
      const own = rule({ key_type, key, color: "weiss", glass: "riesling" });
      expect(findRule(arvine, [own], "manuell"), key_type).toBe(own);
    }
    const byRegion = rule({ key_type: "region", key: "wallis", color: "weiss", glass: "riesling" });
    expect(findRule({ region: "Wallis", color: "weiss" }, [byRegion], "manuell")).toBe(byRegion);
  });

  it("nimmt die Region nur, wenn Rebsorte und Appellation fehlen", () => {
    const byRegion = rule({ key_type: "region", key: "wallis", color: "weiss", glass: "riesling" });
    expect(findRule(arvine, [byRegion], "manuell")).toBeNull();
    expect(findRule({ ...arvine, appellation: null }, [byRegion], "manuell")).toBeNull();
    expect(findRule({ ...arvine, grapes: [] }, [byRegion], "manuell")).toBeNull();
    expect(findRule({ ...arvine, appellation: " ", grapes: [" "] }, [byRegion], "manuell")).toBe(byRegion);
  });

  it("nimmt die Hauptrebsorte vor der Appellation", () => {
    const byGrape = rule({ key_type: "grape", key: "petite arvine", color: "weiss", glass: "riesling" });
    const byAppellation = rule({ key_type: "appellation", key: "valais", color: "weiss", glass: "sauvignon_blanc" });
    expect(findRule(arvine, [byAppellation, byGrape], "manuell")).toBe(byGrape);
    expect(findRule(arvine, [byAppellation], "manuell")).toBe(byAppellation);
  });

  it("gilt nur für die Hauptrebsorte", () => {
    const heida = rule({ key_type: "grape", key: "heida", color: "weiss", glass: "riesling" });
    expect(findRule(arvine, [heida], "manuell")).toBeNull();
    expect(findRule({ ...arvine, grapes: ["Heida", "Petite Arvine"] }, [heida], "manuell")).toBe(heida);
  });

  it("verlangt die genaue Angabe, nicht nur ein Wort daraus", () => {
    const chianti = rule({ key_type: "appellation", key: "chianti", glass: "pinot_noir" });
    expect(findRule({ appellation: "Chianti", color: "rot" }, [chianti], "manuell")).toBe(chianti);
    expect(findRule({ appellation: "Chianti Classico", color: "rot" }, [chianti], "manuell")).toBeNull();
  });

  it("vergleicht Schreibweisen wie bei Riedels Liste", () => {
    const emilion = rule({ key_type: "appellation", key: "saint emilion", glass: "pinot_noir" });
    for (const appellation of ["St-Émilion", "Saint-Emilion", "ST. EMILION"]) {
      expect(findRule({ appellation, color: "rot" }, [emilion], "manuell"), appellation).toBe(emilion);
    }
    // Auch wenn der Schlüssel so gespeichert ist, wie er auf dem Etikett steht
    const written = rule({ key_type: "appellation", key: "Saint-Émilion", glass: "pinot_noir" });
    expect(findRule({ appellation: "St. Emilion", color: "rot" }, [written], "manuell")).toBe(written);
  });

  it("gilt nur für ihre Farbe", () => {
    const whiteRioja = rule({ key_type: "appellation", key: "rioja", color: "weiss", glass: "chardonnay" });
    expect(findRule({ appellation: "Rioja", color: "weiss" }, [whiteRioja], "manuell")).toBe(whiteRioja);
    expect(findRule({ appellation: "Rioja", color: "rot" }, [whiteRioja], "manuell")).toBeNull();
    expect(findRule({ appellation: "Rioja", color: "rose" }, [whiteRioja], "manuell")).toBeNull();
  });

  it("trennt Stillwein und Schaumwein", () => {
    const sekt = rule({ key_type: "grape", key: "riesling", color: "weiss", sparkling: true, glass: "chardonnay" });
    expect(findRule({ grapes: ["Riesling"], color: "weiss", sparkling: true }, [sekt], "manuell")).toBe(sekt);
    expect(findRule({ grapes: ["Riesling"], color: "weiss" }, [sekt], "manuell")).toBeNull();
  });

  it("trennt trocken und süss", () => {
    const sweet = rule({ key_type: "grape", key: "semillon", color: "weiss", sweet: true, glass: "riesling" });
    expect(findRule({ grapes: ["Sémillon"], color: "weiss", sweet: true }, [sweet], "manuell")).toBe(sweet);
    expect(findRule({ grapes: ["Sémillon"], color: "weiss", sweet: false }, [sweet], "manuell")).toBeNull();
  });

  it("hält eigene Regeln und KI-Regeln auseinander", () => {
    const own = rule({ key_type: "grape", key: "petite arvine", color: "weiss", glass: "riesling" });
    const learned = rule({ key_type: "grape", key: "petite arvine", color: "weiss", glass: "chardonnay", source: "ki" });
    expect(findRule(arvine, [learned, own], "manuell")).toBe(own);
    expect(findRule(arvine, [learned, own], "ki")).toBe(learned);
    expect(findRule(arvine, [learned], "manuell")).toBeNull();
  });

  it("gemerkte KI-Antworten: die Hauptrebsorte geht der Appellation vor", () => {
    const wine: WineForGlass = { appellation: "Valais", grapes: ["Cornalin"], color: "rot" };
    const byPlace = rule({ key_type: "appellation", key: "valais", glass: "pinot_noir", source: "ki" });
    const byGrape = rule({ key_type: "grape", key: "cornalin", glass: "syrah_shiraz", source: "ki" });
    expect(findRule(wine, [byPlace, byGrape], "ki")).toBe(byGrape);
    // Ohne Regel für die Rebsorte gilt die für die Appellation weiter.
    expect(findRule(wine, [byPlace], "ki")).toBe(byPlace);
    expect(findRule({ ...wine, grapes: ["Humagne Rouge"] }, [byPlace, byGrape], "ki")).toBe(byPlace);
  });
});

// --- Die Empfehlung ----------------------------------------------------------

describe("recommendGlass – Reihenfolge", () => {
  const pauillac: WineForGlass = {
    appellation: "Pauillac",
    region: "Bordeaux",
    grapes: ["Cabernet Sauvignon"],
    color: "rot",
  };
  const arvine: WineForGlass = {
    name: "Petite Arvine",
    region: "Wallis",
    grapes: ["Petite Arvine"],
    color: "weiss",
  };
  const learned = rule({
    key_type: "grape",
    key: "petite arvine",
    label: "Petite Arvine",
    color: "weiss",
    glass: "riesling",
    source: "ki",
    matched_entry: "Albariño",
    reason: "Frische, aromatische Weissweine wie Albariño kommen im Riesling-Glas gut zur Geltung.",
  });

  it("1. Riedels Liste vor einer eigenen Regel", () => {
    const own = rule({ key_type: "grape", key: "cabernet sauvignon", label: "Cabernet Sauvignon", glass: "pinot_noir" });
    expect(recommendGlass(pauillac, [own])).toMatchObject({ glass: "cabernet_merlot", source: "riedel_liste" });
  });

  it("lässt sich von einer weiten Regel nicht aus der Liste drängen", () => {
    // Eine einzige Korrektur für «Toskana» stellte früher jeden roten Toskaner um.
    const wide = rule({ key_type: "region", key: "toskana", label: "Toskana", glass: "chardonnay" });
    const tuscan = { region: "Toskana", color: "rot" } as const;
    expect(recommendGlass({ ...tuscan, grapes: ["Sangiovese"] }, [wide]).glass).toBe("syrah_shiraz");
    expect(recommendGlass({ ...tuscan, grapes: ["Merlot"] }, [wide]).glass).toBe("cabernet_merlot");
    expect(recommendGlass({ ...tuscan, name: "Rosso" }, [wide]).source).toBe("eigene_regel");
  });

  it("Riedels Liste vor einer gemerkten KI-Regel", () => {
    const stale = rule({ key_type: "appellation", key: "pauillac", glass: "syrah_shiraz", source: "ki" });
    expect(recommendGlass(pauillac, [stale])).toEqual({
      glass: "cabernet_merlot",
      source: "riedel_liste",
      match: "Pauillac",
      reason: null,
    });
  });

  it("3. gemerkte KI-Regel, wenn der Wein nicht auf der Liste steht", () => {
    expect(recommendGlass(arvine, [learned])).toEqual({
      glass: "riesling",
      source: "ki",
      match: "Albariño",
      reason: "Frische, aromatische Weissweine wie Albariño kommen im Riesling-Glas gut zur Geltung.",
    });
  });

  it("2. eigene Regel vor der KI-Regel für denselben Wein", () => {
    const own = rule({ key_type: "grape", key: "petite arvine", label: "Petite Arvine", color: "weiss", glass: "chardonnay" });
    expect(recommendGlass(arvine, [learned, own])).toMatchObject({
      glass: "chardonnay",
      source: "eigene_regel",
      match: "Petite Arvine",
    });
  });

  it("5. Standard, wenn nichts passt – dann darf die KI gefragt werden", () => {
    expect(recommendGlass(arvine)).toEqual({
      glass: "sauvignon_blanc",
      source: "standard",
      match: null,
      reason: null,
    });
    // Regeln für andere Weine ändern daran nichts.
    const other = rule({ key_type: "grape", key: "heida", color: "weiss", glass: "riesling" });
    expect(recommendGlass(arvine, [other])).toMatchObject({ source: "standard" });
  });

  it("nimmt eine Zeile aus der Tabelle wines, wie sie ist", () => {
    // Der Typ prüft mit: Heisst eine Spalte in der Datenbank einmal anders, fällt es hier auf.
    type WineRow = Database["public"]["Tables"]["wines"]["Row"];
    const row: Pick<
      WineRow,
      "name" | "appellation" | "region" | "grapes" | "color" | "sparkling" | "sweet" | "oaked" | "country"
    > = {
      name: "Gevrey-Chambertin Vieilles Vignes",
      appellation: "Gevrey-Chambertin",
      region: "Burgund",
      grapes: ["Pinot Noir"],
      color: "rot",
      sparkling: false,
      sweet: false,
      oaked: null,
      country: "Frankreich",
    };
    expect(recommendGlass(row)).toEqual({
      glass: "pinot_noir",
      source: "riedel_liste",
      match: "Burgunder (rot)",
      reason: null,
    });
  });

  it("gibt nie «manuell» zurück – das ist die Wahl von Hand beim einzelnen Wein", () => {
    const own = rule({ key_type: "grape", key: "petite arvine", color: "weiss", glass: "riesling" });
    const sources = [
      recommendGlass(arvine, [own]),
      recommendGlass(pauillac),
      recommendGlass(arvine, [learned]),
      recommendGlass(arvine),
    ].map((recommendation) => recommendation.source);
    expect(sources).toEqual(["eigene_regel", "riedel_liste", "ki", "standard"]);
  });
});

describe("Antworten der KI und Riedels Liste", () => {
  it("findet einen Eintrag im Wortlaut und über ein Suchwort", () => {
    expect(entryByName("chardonnay (im Eichenfass gelagert)")?.glass).toBe("chardonnay");
    expect(entryByName("Pinot Noir")?.label).toBe("Pinot Noir Alte Welt");
    expect(entryByName("Shiraz")?.glass).toBe("syrah_shiraz");
  });

  it("nimmt keinen Eintrag, wenn der Name nicht eindeutig oder unbekannt ist", () => {
    expect(entryByName("Bordeaux")).toBeNull();
    expect(entryByName("Humagne Rouge")).toBeNull();
    expect(entryByName("")).toBeNull();
    expect(entryByName(null)).toBeNull();
  });

  it("stellt eine alte KI-Regel auf das Glas ihres Eintrags um", () => {
    const wrong = rule({ key_type: "grape", key: "cornalin", glass: "riesling", source: "ki", matched_entry: "Syrah Alte Welt" });
    expect(alignRule(wrong).glass).toBe("syrah_shiraz");
    const own = rule({ key_type: "grape", key: "cornalin", glass: "riesling" });
    expect(alignRule(own)).toBe(own);
    const open = { ...wrong, matched_entry: null };
    expect(alignRule(open)).toBe(open);
  });

  it("sagt, ob einer Regel ein Eintrag der Liste vorgeht", () => {
    expect(listedInstead(rule({ key_type: "grape", key: "nebbiolo", label: "Nebbiolo", glass: "syrah_shiraz" }))?.glass).toBe("pinot_noir");
    expect(listedInstead(rule({ key_type: "appellation", key: "pauillac", label: "Pauillac", glass: "riesling" }))?.label).toBe("Pauillac");
    expect(listedInstead(rule({ key_type: "grape", key: "cornalin", label: "Cornalin", glass: "syrah_shiraz" }))).toBeNull();
    expect(listedInstead(rule({ key_type: "region", key: "toskana", label: "Toskana", glass: "syrah_shiraz" }))).toBeNull();
  });
});

describe("standardGlass", () => {
  it.each<[string, WineForGlass, GlassKey]>([
    ["rot", { color: "rot" }, "cabernet_merlot"],
    ["weiss", { color: "weiss" }, "sauvignon_blanc"],
    ["weiss, Holz unbekannt", { color: "weiss", oaked: null }, "sauvignon_blanc"],
    ["weiss mit Holz", { color: "weiss", oaked: true }, "chardonnay"],
    ["rosé", { color: "rose" }, "riesling"],
    ["Schaumwein weiss", { color: "weiss", sparkling: true }, "chardonnay"],
    ["Schaumwein rosé", { color: "rose", sparkling: true }, "chardonnay"],
    ["Schaumwein rot", { color: "rot", sparkling: true }, "chardonnay"],
    // Holz ändert nur beim Weisswein etwas.
    ["rot mit Holz", { color: "rot", oaked: true }, "cabernet_merlot"],
    ["rosé mit Holz", { color: "rose", oaked: true }, "riesling"],
  ])("%s", (_what, wine, glass) => {
    expect(standardGlass(wine)).toBe(glass);
  });
});

describe("describeGlassSource", () => {
  it("sagt ehrlich, woher die Empfehlung kommt (Wortlaut der SPEC)", () => {
    expect(describeGlassSource("riedel_liste", "Pauillac")).toBe("Laut Riedel: passt zu Pauillac");
    expect(describeGlassSource("eigene_regel", "Pauillac")).toBe("Deine Wahl");
    expect(describeGlassSource("manuell")).toBe("Deine Wahl");
    expect(describeGlassSource("ki", "Albariño")).toBe(
      "Nicht auf Riedels Liste. Am ähnlichsten: Albariño",
    );
    expect(describeGlassSource("standard")).toBe("Standard-Empfehlung");
  });

  it("hat für jede Quelle der Datenbank einen Text, auch ohne Eintrag", () => {
    for (const source of Constants.public.Enums.glass_source) {
      expect(describeGlassSource(source), source).not.toBe("");
      expect(describeGlassSource(source, null), source).not.toContain("null");
    }
  });
});
