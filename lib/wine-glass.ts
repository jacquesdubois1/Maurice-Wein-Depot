// Das Glas eines gespeicherten Weins (SPEC §7): Empfehlung übernehmen oder von Hand
// wählen, die Wahl als eigene Regel merken und danach die übrigen Weine nachführen.
// Reine Logik – das Speichern übernimmt die Server Action.

import {
  findRule,
  matchRiedelList,
  normalizeTerm,
  recommendGlass,
  type GlassKey,
  type GlassRecommendation,
  type GlassRule,
  type GlassSource,
  type WineColor,
  type WineForGlass,
} from "@/lib/glasses";

/** Die vier Spalten eines Weins, die sein Glas beschreiben. */
export type GlassFields = {
  glass: GlassKey;
  glass_source: GlassSource;
  glass_match: string | null;
  glass_reason: string | null;
};

/** Wahl im Formular: leer = Empfehlung übernehmen. */
export type GlassChoice = { glass: GlassKey | ""; remember: boolean };

/** Wofür eine Wahl von Hand gemerkt würde. */
export type RuleTarget = Pick<GlassRule, "key_type" | "key" | "label">;

/**
 * Wofür sich eine Wahl von Hand merken lässt («Für alle … merken?»).
 *
 * Steht der Wein auf Riedels Liste: nichts. Die Wahl gilt dann nur für diesen Wein, für
 * die anderen zählt die Liste.
 *
 * Gilt für diesen Wein schon eine eigene Regel, wird genau diese geändert. Sonst:
 * bei einer einzigen Rebsorte die Rebsorte; bei einem Verschnitt die Appellation, weil
 * dort die Hauptsorte wenig über den Wein sagt (Pauillac, Châteauneuf-du-Pape); ohne
 * Appellation die Hauptsorte, ohne Rebsorten die Region. Ohne all das: nichts zu merken.
 */
export function ruleTarget(wine: WineForGlass, rules: readonly GlassRule[] = []): RuleTarget | null {
  if (matchRiedelList(wine)) return null;

  const own = findRule(wine, rules, "manuell");
  if (own) return { key_type: own.key_type, key: own.key, label: own.label };

  const grapes = (wine.grapes ?? []).map((grape) => grape.trim()).filter(Boolean);
  const candidates: [RuleTarget["key_type"], string | null | undefined][] =
    grapes.length === 1
      ? [["grape", grapes[0]], ["appellation", wine.appellation], ["region", wine.region]]
      : [["appellation", wine.appellation], ["grape", grapes[0]], ["region", wine.region]];

  for (const [keyType, value] of candidates) {
    const label = value?.replace(/\s+/g, " ").trim() ?? "";
    const key = normalizeTerm(label);
    if (key) return { key_type: keyType, key, label };
  }
  return null;
}

const SCOPE_WINE: Record<WineColor, [still: string, sparkling: string, sweet: string, both: string]> = {
  rot: ["Rotwein", "roten Schaumwein", "roten Süsswein", "süssen roten Schaumwein"],
  weiss: ["Weisswein", "weissen Schaumwein", "weissen Süsswein", "süssen weissen Schaumwein"],
  rose: ["Rosé", "Rosé-Schaumwein", "süssen Rosé", "süssen Rosé-Schaumwein"],
};

const SCOPE_FIELD: Record<RuleTarget["key_type"], string> = {
  grape: "der Hauptsorte",
  appellation: "der Appellation",
  region: "der Region",
};

/**
 * Für welche Weine eine gemerkte Wahl gilt, in einem Satz: «Gilt für jeden Rotwein mit
 * der Hauptsorte Cornalin». Eine Regel gilt nur für dieselbe Farbe, getrennt nach
 * Still- und Schaumwein und nach trocken und süss, und nur wo Riedels Liste schweigt.
 */
export function describeRuleScope(target: RuleTarget, wine: WineForGlass): string {
  const kind = SCOPE_WINE[wine.color][(wine.sparkling ? 1 : 0) + (wine.sweet ? 2 : 0)];
  const scope = `Gilt für jeden ${kind} mit ${SCOPE_FIELD[target.key_type]} ${target.label}`;
  return target.key_type === "region" ? `${scope}, bei dem keine Rebsorte steht` : scope;
}

/**
 * Das Glas, das im Formular als Wahl von Hand gesetzt wird, wenn ein gespeicherter Wein
 * geöffnet wird. Leer: Die Empfehlung kommt zum selben Glas. Kommt sie heute zu einem
 * anderen (etwa weil das Glas von einer eigenen Regel stammt und Riedels Liste jetzt
 * vorgeht), bleibt das gespeicherte: Ein Wein wechselt sein Glas nicht von selbst.
 */
export function keptGlass(
  wine: Omit<WineForGlass, "color"> & {
    color: WineColor | null;
    glass: GlassKey | null;
    glass_source: GlassSource | null;
    glass_match?: string | null;
  },
  rules: readonly GlassRule[],
): GlassKey | "" {
  if (!wine.glass || !wine.glass_source || wine.glass_source === "standard") return "";
  if (wine.glass_source === "manuell") return wine.glass;
  if (!wine.color) return "";
  const next = recommendGlass({ ...wine, color: wine.color }, rules);
  // Eine Antwort der KI gilt ohnehin weiter (`recommendWithKnown`).
  if (wine.glass_source === "ki" && (next.source === "standard" || (next.source === "ki" && wine.glass_match))) return "";
  return next.glass === wine.glass ? "" : wine.glass;
}

/** Wählt das Formular wirklich ein anderes Glas als die Empfehlung? */
export function isManualChoice(choice: GlassChoice, recommended: GlassKey): choice is GlassChoice & { glass: GlassKey } {
  return choice.glass !== "" && choice.glass !== recommended;
}

/**
 * Die Empfehlung für einen Wein. `known`: die Antwort der KI zu genau diesem Wein –
 * gespeichert oder eben im Internet gefunden –, falls sie noch gilt. Sie zählt, wenn der Wein
 * weder auf Riedels Liste noch in einer eigenen Regel steht, und geht dem vor, was die KI zu
 * einem anderen Wein derselben Sorte gesagt hat.
 */
export function recommendWithKnown(
  wine: WineForGlass,
  rules: readonly GlassRule[],
  known: GlassFields | null = null,
): GlassRecommendation {
  const listed = recommendGlass(wine, rules);
  if (!known || listed.source === "riedel_liste" || listed.source === "eigene_regel") return listed;
  // Derselbe Eintrag: Bei der gemerkten Antwort steht auch eine Begründung.
  if (listed.source === "ki" && listed.glass === known.glass && listed.match === known.glass_match) return listed;
  return { glass: known.glass, source: "ki", match: known.glass_match, reason: known.glass_reason };
}

/**
 * Das Glas, mit dem ein Wein gespeichert wird, und – falls die Wahl gemerkt werden
 * soll – die Regel dazu.
 *
 * - Keine Wahl von Hand, oder dieselbe wie die Empfehlung: Es gilt die Empfehlung.
 * - Wahl von Hand ohne Merken: `manuell`. Solche Weine werden nie neu berechnet.
 * - Wahl von Hand mit Merken: Die Regel wird angelegt oder geändert, und der Wein
 *   bekommt sein Glas über diese Regel (`eigene_regel`).
 *
 * `known`: siehe `recommendWithKnown`.
 */
export function resolveGlass(
  wine: WineForGlass,
  choice: GlassChoice,
  rules: readonly GlassRule[],
  known: GlassFields | null = null,
): { fields: GlassFields; rule: GlassRule | null } {
  const recommended = recommendWithKnown(wine, rules, known);
  const fromRecommendation = (value: typeof recommended): GlassFields => ({
    glass: value.glass,
    glass_source: value.source,
    glass_match: value.match,
    glass_reason: value.reason,
  });

  if (!isManualChoice(choice, recommended.glass)) {
    return { fields: fromRecommendation(recommended), rule: null };
  }

  const manual: GlassFields = {
    glass: choice.glass,
    glass_source: "manuell",
    glass_match: null,
    glass_reason: null,
  };

  const target = choice.remember ? ruleTarget(wine, rules) : null;
  if (!target) return { fields: manual, rule: null };

  const rule: GlassRule = {
    ...target,
    color: wine.color,
    sparkling: Boolean(wine.sparkling),
    sweet: Boolean(wine.sweet),
    glass: choice.glass,
    source: "manuell",
    matched_entry: null,
    reason: null,
  };

  const after = recommendGlass(wine, withRule(rules, rule));
  // Sicherheitsnetz: Entscheidet die neue Regel den Wein doch nicht, bleibt seine Wahl von Hand.
  return { fields: after.glass === choice.glass ? fromRecommendation(after) : manual, rule };
}

/** Dieselbe Regel? Entspricht dem Schlüssel `glass_rules_key` in der Datenbank. */
function sameRuleKey(a: GlassRule, b: GlassRule): boolean {
  return (
    a.key_type === b.key_type &&
    normalizeTerm(a.key) === normalizeTerm(b.key) &&
    a.color === b.color &&
    a.sparkling === b.sparkling &&
    a.sweet === b.sweet
  );
}

/** Die Regeln mit einer neuen oder geänderten Regel. */
export function withRule(rules: readonly GlassRule[], rule: GlassRule): GlassRule[] {
  return [...rules.filter((existing) => !sameRuleKey(existing, rule)), rule];
}

const sameRecommendation = (a: GlassRecommendation, b: GlassRecommendation) =>
  a.glass === b.glass && a.source === b.source && a.match === b.match && a.reason === b.reason;

/**
 * Welche Weine ein anderes Glas bekommen, wenn sich die Regeln von `before` zu `after`
 * ändern. Angefasst werden nur Weine, für die gerade diese Änderung etwas ausmacht.
 * Weine mit einer Wahl von Hand bleiben, wie sie sind (SPEC §7). Eine gespeicherte Antwort
 * der KI wird weder durch den blossen Standard noch durch eine neue Antwort ersetzt.
 */
export function glassChanges<T extends WineForGlass & GlassFields & { id: string }>(
  wines: readonly T[],
  before: readonly GlassRule[],
  after: readonly GlassRule[],
): { id: string; fields: GlassFields }[] {
  const changes: { id: string; fields: GlassFields }[] = [];
  for (const wine of wines) {
    if (wine.glass_source === "manuell") continue;
    const next = recommendGlass(wine, after);
    if (sameRecommendation(recommendGlass(wine, before), next)) continue;
    if (wine.glass_source === "ki" && (next.source === "standard" || next.source === "ki")) continue;
    if (
      next.glass === wine.glass &&
      next.source === wine.glass_source &&
      next.match === wine.glass_match &&
      next.reason === wine.glass_reason
    ) {
      continue;
    }
    changes.push({
      id: wine.id,
      fields: {
        glass: next.glass,
        glass_source: next.source,
        glass_match: next.match,
        glass_reason: next.reason,
      },
    });
  }
  return changes;
}
