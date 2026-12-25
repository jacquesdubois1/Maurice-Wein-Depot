// Glas für einen Wein, der nicht auf Riedels Liste steht (SPEC §7, Schritt 4): Antwort
// der KI prüfen und als Regel merken, damit dieselbe Sorte immer dasselbe Glas bekommt.
// Reine Logik – der Aufruf steckt in lib/ai.ts.

import {
  GLASS_KEYS,
  entryByName,
  normalizeTerm,
  type GlassKey,
  type GlassRule,
  type WineForGlass,
} from "@/lib/glasses";
import type { GlassFields, RuleTarget } from "@/lib/wine-glass";

export type GlassAnswer = {
  glass: GlassKey;
  /** Der ähnlichste Eintrag aus Riedels Liste, in dessen Wortlaut. `null`, wenn die KI keinen echten nennt. */
  matchedEntry: string | null;
  reason: string | null;
};

const MAX_REASON = 300;

/**
 * Prüft die Antwort der KI. Das Glas muss eines der sechs sein, sonst gilt die Antwort
 * nicht. Der genannte Eintrag zählt nur, wenn es ihn auf Riedels Liste wirklich gibt –
 * angezeigt wird dann der Wortlaut der Liste, nicht der der KI. Und dann gilt auch das
 * Glas, das Riedel für diesen Eintrag nennt, selbst wenn die KI ein anderes angibt.
 */
export function readGlassAnswer(raw: unknown): GlassAnswer | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { glass, matched_entry: matched, reason } = raw as Record<string, unknown>;
  if (!GLASS_KEYS.includes(glass as GlassKey)) return null;

  const entry = typeof matched === "string" ? entryByName(matched) : null;
  const sentence = typeof reason === "string" ? reason.replace(/\s+/g, " ").trim().slice(0, MAX_REASON) : "";

  return {
    glass: entry?.glass ?? (glass as GlassKey),
    matchedEntry: entry?.label ?? null,
    reason: sentence || null,
  };
}

/** Die vier Spalten eines Weins, dessen Glas die KI gewählt hat. */
export function glassFieldsFromAnswer(answer: GlassAnswer): GlassFields {
  return {
    glass: answer.glass,
    glass_source: "ki",
    glass_match: answer.matchedEntry,
    glass_reason: answer.reason,
  };
}

/**
 * Wofür die Antwort der KI gemerkt wird (SPEC §7: «für Appellation bzw. Hauptrebsorte»).
 * Die Hauptrebsorte geht vor: Sie sagt mehr über das Glas als eine weite Appellation
 * («Valais» reicht von Fendant bis Cornalin). Ohne Rebsorten die Appellation. Die Region
 * allein ist zu grob – dann wird nichts gemerkt, und die Antwort steht nur beim Wein.
 */
export function aiRuleTarget(wine: WineForGlass): RuleTarget | null {
  const candidates: [RuleTarget["key_type"], string | null | undefined][] = [
    ["grape", wine.grapes?.find((grape) => grape.trim() !== "")],
    ["appellation", wine.appellation],
  ];
  for (const [keyType, value] of candidates) {
    const label = value?.replace(/\s+/g, " ").trim() ?? "";
    const key = normalizeTerm(label);
    if (key) return { key_type: keyType, key, label };
  }
  return null;
}

/**
 * Die Regel, unter der die Antwort der KI gemerkt wird – oder `null`, wenn es nichts zu
 * merken gibt. Eine Antwort ohne Eintrag von Riedels Liste gilt nur für diesen einen Wein.
 */
export function aiRule(wine: WineForGlass, answer: GlassAnswer): GlassRule | null {
  const target = answer.matchedEntry ? aiRuleTarget(wine) : null;
  if (!target) return null;
  return {
    ...target,
    color: wine.color,
    sparkling: Boolean(wine.sparkling),
    sweet: Boolean(wine.sweet),
    glass: answer.glass,
    source: "ki",
    matched_entry: answer.matchedEntry,
    reason: answer.reason,
  };
}

/**
 * Hat sich an einem Wein etwas geändert, von dem sein Glas abhängt? Wenn nicht, bleibt
 * beim Bearbeiten die gespeicherte Antwort der KI stehen, statt nochmals zu fragen.
 */
export function sameGlassInput(a: WineForGlass, b: WineForGlass): boolean {
  const word = (value: string | null | undefined) => normalizeTerm(value ?? "");
  const grapes = (wine: WineForGlass) => (wine.grapes ?? []).map(word).filter(Boolean).join("|");
  return (
    word(a.name) === word(b.name) &&
    word(a.appellation) === word(b.appellation) &&
    word(a.region) === word(b.region) &&
    word(a.country) === word(b.country) &&
    grapes(a) === grapes(b) &&
    a.color === b.color &&
    Boolean(a.sparkling) === Boolean(b.sparkling) &&
    Boolean(a.sweet) === Boolean(b.sweet) &&
    Boolean(a.oaked) === Boolean(b.oaked)
  );
}
