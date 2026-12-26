// Glas suchen, ohne die Farbe des Weins zu kennen: für den Glas-Finder (freier Text,
// SPEC §8) und für Weine auf der Merkliste, bei denen die Farbe fehlt. Die Logik ist
// dieselbe wie beim Erfassen (lib/glasses.ts) – sie wird nur für jede Art Wein einmal
// gefragt, und es zählt, was dabei herauskommt. Der generische Eintrag «Rosé» zählt
// nicht: Er passt auf jeden Rosé und sagt über das Gesuchte nichts.

import {
  GLASS_KEYS,
  RIEDEL_LIST,
  findRule,
  matchRiedelList,
  namesRose,
  namesSparkling,
  normalizeTerm,
  recommendGlass,
  ruleCounts,
  type GlassKey,
  type GlassRecommendation,
  type GlassRule,
  type ListMatch,
  type WineColor,
  type WineForGlass,
} from "@/lib/glasses";

const COLORS: readonly WineColor[] = ["rot", "weiss", "rose"];

/** Jede Art Wein, nach der Riedels Liste unterscheidet. */
const STYLES: readonly Pick<WineForGlass, "sparkling" | "sweet" | "oaked">[] = [
  { sparkling: false, sweet: false, oaked: false },
  { sparkling: false, sweet: false, oaked: true },
  { sparkling: true, sweet: false, oaked: false },
  { sparkling: false, sweet: true, oaked: false },
];

/**
 * Bei Champagner nennt Riedel nur den Rosé. Ist die Farbe nicht bekannt, zählt dieser Eintrag
 * nur, wenn «Rosé» auch dasteht: Sonst bekäme jeder weisse Champagner das Pinot-Noir-Glas.
 */
const guessedRose = (match: ListMatch, text: string) => match.entry.label === "Rosé Champagne" && !namesRose(text);

/** Ein Treffer im Glas-Finder. */
export type FinderHit = {
  glass: GlassKey;
  source: "eigene_regel" | "riedel_liste" | "ki";
  /** Eintrag der Liste, Bezeichnung der eigenen Regel oder der ähnlichste Eintrag laut KI */
  match: string | null;
  /** Bei einer Regel: für welche Farbe sie gilt */
  color: WineColor | null;
  reason: string | null;
};

/** Kürzer als das ist kein Suchwort (ein einzelner Buchstabe trifft nichts Sinnvolles). */
export const MIN_QUERY = 2;

/** Länger wird kein Suchtext an die KI geschickt. */
export const MAX_QUERY = 80;

/** Der Suchtext, aufgeräumt: Leerzeichen am Rand weg, mehrere zu einem, nicht zu lang. */
export function cleanQuery(input: unknown): string {
  if (typeof input !== "string") return "";
  return [...input.replace(/\s+/g, " ").trim()].slice(0, MAX_QUERY).join("");
}

const COLOR_KINDS: Record<WineColor, string> = { rot: "Rotwein", weiss: "Weisswein", rose: "Roséwein" };

/** Ehrliche Anzeige (SPEC §7): woher ein Treffer kommt, in einem Satz. */
export function hitLine(hit: FinderHit): string {
  const kind = hit.color ? COLOR_KINDS[hit.color] : null;
  switch (hit.source) {
    case "riedel_liste":
      return hit.match ? `Laut Riedel: passt zu ${hit.match}` : "Laut Riedel";
    case "eigene_regel":
      return kind ? `Deine Wahl für ${kind}` : "Deine Wahl";
    case "ki": {
      const similar = hit.match ? `Nicht auf Riedels Liste. Am ähnlichsten: ${hit.match}` : "Nicht auf Riedels Liste";
      return kind ? `${kind}: ${similar.charAt(0).toLowerCase()}${similar.slice(1)}` : similar;
    }
  }
}

/**
 * Die gemerkte Antwort der KI für genau diesen Suchtext und diese Farbe – oder `null`.
 * Der Glas-Finder fragt nur nach trockenen Weinen; Schaumwein erkennt er am Namen.
 */
export function rememberedAnswer(query: string, color: WineColor, rules: readonly GlassRule[]): FinderHit | null {
  const key = normalizeTerm(query);
  const rule = rules.find(
    (candidate) => normalizeTerm(candidate.key) === key && candidate.color === color &&
      candidate.sparkling === namesSparkling(query) && !candidate.sweet && ruleCounts(candidate),
  );
  if (!rule) return null;
  return {
    glass: rule.glass,
    source: rule.source === "manuell" ? "eigene_regel" : "ki",
    match: rule.source === "manuell" ? rule.label : rule.matched_entry,
    color,
    reason: rule.reason,
  };
}

/**
 * Sucht zu einem frei getippten Text (Rebsorte, Region, Appellation oder Name eines
 * Weins) die passenden Gläser. Mehrere Treffer gibt es, wenn die Antwort von der Art des
 * Weins abhängt: «Bordeaux» ist rot ein anderes Glas als weiss. Wie beim Erfassen gilt
 * Riedels Liste zuerst; eigene Regeln und gemerkte Antworten der KI zählen nur, wo sie schweigt.
 */
export function findGlasses(query: string, rules: readonly GlassRule[] = []): FinderHit[] {
  const key = normalizeTerm(query);
  if (key.length < MIN_QUERY) return [];

  const hits: FinderHit[] = [];
  const add = (hit: FinderHit) => {
    const known = hits.some(
      (other) => other.glass === hit.glass && other.source === hit.source && other.match === hit.match && other.color === hit.color,
    );
    if (!known) hits.push(hit);
  };

  const ruleHits = (source: GlassRule["source"]) => {
    for (const rule of rules) {
      if (rule.source !== source || normalizeTerm(rule.key) !== key || !ruleCounts(rule)) continue;
      add({
        glass: rule.glass,
        source: source === "manuell" ? "eigene_regel" : "ki",
        match: source === "manuell" ? rule.label : rule.matched_entry,
        color: rule.color,
        reason: rule.reason,
      });
    }
  };

  // Alte und Neue Welt unterscheidet Riedel nur beim Pinot Noir; ohne Land gilt die Alte.
  for (const country of [null, "USA"]) {
    for (const color of COLORS) {
      for (const style of STYLES) {
        const match = matchRiedelList({ name: query, color, country, ...style });
        if (!match || match.via === "fallback" || guessedRose(match, query)) continue;
        add({ glass: match.entry.glass, source: "riedel_liste", match: match.entry.label, color: null, reason: null });
      }
    }
  }

  if (hits.length === 0) {
    ruleHits("manuell");
    ruleHits("ki");
  }

  return hits;
}

/**
 * Das Glas für einen Wein, dessen Farbe nicht bekannt ist (Merkliste): Gefragt wird für
 * jede Farbe. Eine Antwort gibt es nur, wenn alle Farben, die überhaupt etwas finden,
 * dasselbe Glas nennen – «Barolo» ist eindeutig, «Rioja» ohne Farbe nicht.
 */
export function glassWithoutColor(
  wine: Omit<WineForGlass, "color">,
  rules: readonly GlassRule[] = [],
): GlassRecommendation | null {
  const found: GlassRecommendation[] = [];
  for (const color of COLORS) {
    const candidate = { ...wine, color };
    const listed = matchRiedelList(candidate);
    if (listed) {
      if (listed.via !== "fallback" && !guessedRose(listed, wine.name ?? "")) {
        found.push({ glass: listed.entry.glass, source: "riedel_liste", match: listed.entry.label, reason: null });
      }
      continue;
    }
    const own = findRule(candidate, rules, "manuell");
    if (own) {
      found.push({ glass: own.glass, source: "eigene_regel", match: own.label, reason: null });
      continue;
    }
    const learned = findRule(candidate, rules, "ki");
    if (learned) {
      found.push({ glass: learned.glass, source: "ki", match: learned.matched_entry, reason: learned.reason });
    }
  }
  if (found.length === 0 || found.some((item) => item.glass !== found[0].glass)) return null;
  return found[0];
}

/** Was vom Etikett für die Wahl des Glases zählt. */
export type LabelWine = Omit<WineForGlass, "color"> & { color: WineColor | null };

/**
 * Das Glas zu einem fotografierten Wein, ohne die KI nochmals zu fragen. `color`: Ohne die
 * Farbe lässt es sich nicht entscheiden. `ask`: Der Wein steht nirgends, die KI soll das
 * ähnlichste Glas nennen.
 */
export function glassForLabel(
  wine: LabelWine,
  rules: readonly GlassRule[],
): { next: "color" } | { next: "ask"; color: WineColor } | { next: "done"; glass: GlassRecommendation } {
  if (!wine.color) {
    const glass = glassWithoutColor(wine, rules);
    return glass ? { next: "done", glass } : { next: "color" };
  }
  const glass = recommendGlass({ ...wine, color: wine.color }, rules);
  return glass.source === "standard" ? { next: "ask", color: wine.color } : { next: "done", glass };
}

/** Riedels Liste zum Nachschlagen (SPEC §8): die Einträge jedes Glases nach dem Alphabet. */
export function entriesByGlass(): { glass: GlassKey; entries: string[] }[] {
  const compare = new Intl.Collator("de").compare;
  return GLASS_KEYS.map((glass) => ({
    glass,
    entries: RIEDEL_LIST.filter((entry) => entry.glass === glass)
      .map((entry) => entry.label)
      .sort(compare),
  }));
}
