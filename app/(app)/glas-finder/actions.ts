"use server";

import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { chooseGlass } from "@/lib/ai";
import { ServiceUnreachableError, requireUser } from "@/lib/auth";
import { MIN_QUERY, cleanQuery, rememberedAnswer, type FinderHit } from "@/lib/glass-finder";
import { aiRule, readLabelWine } from "@/lib/glass-ai";
import { syncGlasses } from "@/lib/glass-sync";
import { matchRiedelList, namesSparkling, normalizeTerm, recommendGlass, standardGlass, type GlassRecommendation, type GlassKey, type GlassRule, type WineColor } from "@/lib/glasses";
import { zurichYear } from "@/lib/drinking";
import type { AiFailure } from "@/lib/scan";
import { createClient } from "@/lib/supabase/server";
import { withRule } from "@/lib/wine-glass";
import { getGlassRules } from "@/lib/wines";

/**
 * `ok: false`: Die KI konnte nicht gefragt werden. Dann gilt der Standard ohne KI
 * (SPEC §7) – `glass` –, und die Oberfläche sagt, warum.
 */
export type SimilarGlassResult = { ok: true; hit: FinderHit } | { ok: false; reason: AiFailure; glass: GlassKey };

const COLORS: readonly WineColor[] = ["rot", "weiss", "rose"];

/**
 * Glas-Finder (SPEC §8): das ähnlichste Glas für einen Wein, der nicht auf Riedels Liste
 * steht. Gleiche Logik wie beim Erfassen: Ist die Antwort schon gemerkt, wird die KI
 * nicht nochmals gefragt; eine neue Antwort wird gemerkt. Zählt zum Tageslimit.
 */
export async function findSimilarGlass(input: { query: string; color: string }): Promise<SimilarGlassResult> {
  const color = COLORS.find((candidate) => candidate === input?.color) ?? "rot";
  let fallback = standardGlass({ color });
  let stored = false;
  let hit: FinderHit;
  try {
    await requireUser();
    const query = cleanQuery(input?.query);
    const key = normalizeTerm(query);
    if (key.length < MIN_QUERY) return { ok: false, reason: "failed", glass: fallback };

    const sparkling = namesSparkling(query);
    fallback = standardGlass({ color, sparkling });
    // Mit der Farbe steht der Wein vielleicht doch auf der Liste («Champagner», rosé).
    const listed = matchRiedelList({ name: query, color, sparkling });
    if (listed && listed.via !== "fallback") {
      return {
        ok: true,
        hit: { glass: listed.entry.glass, source: "riedel_liste", match: listed.entry.label, color, reason: null },
      };
    }

    const rules = await getGlassRules();
    const known = rememberedAnswer(query, color, rules);
    if (known) return { ok: true, hit: known };

    const answer = await chooseGlass({ name: query, color, sparkling, sweet: false });
    if (!answer.ok) return { ok: false, reason: answer.reason, glass: fallback };
    hit = { glass: answer.value.glass, source: "ki", match: answer.value.matchedEntry, color, reason: answer.value.reason };

    // Gemerkt wird unter dem Suchtext, wie die Antwort für eine Hauptrebsorte: Ein Wein
    // mit dieser Rebsorte bekommt beim Erfassen dasselbe Glas, ohne neue Frage an die KI.
    // Nennt die KI keinen Eintrag von Riedels Liste, wird nichts gemerkt, bei Schaumwein auch nicht.
    if (!hit.match || sparkling) return { ok: true, hit };
    const rule: GlassRule = {
      key_type: "grape",
      key,
      label: query,
      color,
      sparkling: false,
      sweet: false,
      glass: hit.glass,
      source: "ki",
      matched_entry: hit.match,
      reason: hit.reason,
    };
    const supabase = await createClient();
    const { error } = await supabase.from("glass_rules").upsert(rule, { onConflict: "user_id,key_type,key,color,sparkling,sweet" });
    if (error) console.error("Antwort der KI nicht gemerkt:", error.message);
    else {
      stored = true;
      await syncGlasses(supabase, rules, withRule(rules, rule));
    }
  } catch (error) {
    unstable_rethrow(error);
    if (!(error instanceof ServiceUnreachableError)) console.error("Glas-Finder gescheitert:", error);
    return { ok: false, reason: "unreachable", glass: fallback };
  }
  if (stored) refresh();
  return { ok: true, hit };
}

/** Wie `SimilarGlassResult`, für einen fotografierten Wein. */
export type LabelGlassResult =
  | { ok: true; glass: GlassRecommendation }
  | { ok: false; reason: AiFailure; glass: GlassKey };

/**
 * Glas-Finder mit Foto: das ähnlichste Glas für einen Wein, dessen Etikett eben gelesen
 * wurde und der nicht auf Riedels Liste steht. Gemerkt wird wie beim Erfassen für die
 * Hauptrebsorte bzw. die Appellation. Der Wein selbst wird nirgends gespeichert.
 */
export async function findGlassForLabel(input: { wine: unknown; color: string }): Promise<LabelGlassResult> {
  const color = COLORS.find((candidate) => candidate === input?.color) ?? "rot";
  let fallback = standardGlass({ color });
  let stored = false;
  let glass: GlassRecommendation;
  try {
    await requireUser();
    // Der Browser schickt zurück, was /api/scan gelesen hat: Es wird nochmals geprüft.
    const wine = readLabelWine({ wine: input?.wine, color }, { currentYear: zurichYear() });
    if (!wine) return { ok: false, reason: "failed", glass: fallback };
    fallback = standardGlass(wine);

    const rules = await getGlassRules();
    const known = recommendGlass(wine, rules);
    if (known.source !== "standard") return { ok: true, glass: known };

    const answer = await chooseGlass(wine);
    if (!answer.ok) return { ok: false, reason: answer.reason, glass: fallback };
    glass = { glass: answer.value.glass, source: "ki", match: answer.value.matchedEntry, reason: answer.value.reason };

    const rule = aiRule(wine, answer.value);
    if (rule) {
      const supabase = await createClient();
      const { error } = await supabase.from("glass_rules").upsert(rule, { onConflict: "user_id,key_type,key,color,sparkling,sweet" });
      if (error) console.error("Antwort der KI nicht gemerkt:", error.message);
      else {
        stored = true;
        await syncGlasses(supabase, rules, withRule(rules, rule));
      }
    }
  } catch (error) {
    unstable_rethrow(error);
    if (!(error instanceof ServiceUnreachableError)) console.error("Glas-Finder gescheitert:", error);
    return { ok: false, reason: "unreachable", glass: fallback };
  }
  if (stored) refresh();
  return { ok: true, glass };
}
