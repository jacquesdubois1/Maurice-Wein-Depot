"use server";

import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import { chooseGlass } from "@/lib/ai";
import { ServiceUnreachableError, requireUser } from "@/lib/auth";
import { MIN_QUERY, cleanQuery, rememberedAnswer, type FinderHit } from "@/lib/glass-finder";
import { syncGlasses } from "@/lib/glass-sync";
import { normalizeTerm, standardGlass, type GlassKey, type GlassRule, type WineColor } from "@/lib/glasses";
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
  const fallback = standardGlass({ name: "", color });
  let stored = false;
  let hit: FinderHit;
  try {
    await requireUser();
    const query = cleanQuery(input?.query);
    const key = normalizeTerm(query);
    if (key.length < MIN_QUERY) return { ok: false, reason: "failed", glass: fallback };

    const rules = await getGlassRules();
    const known = rememberedAnswer(query, color, rules);
    if (known) return { ok: true, hit: known };

    const answer = await chooseGlass({ name: query, color, sparkling: false, sweet: false });
    if (!answer.ok) return { ok: false, reason: answer.reason, glass: fallback };
    hit = { glass: answer.value.glass, source: "ki", match: answer.value.matchedEntry, color, reason: answer.value.reason };

    // Gemerkt wird unter dem Suchtext, wie die Antwort für eine Hauptrebsorte: Ein Wein
    // mit dieser Rebsorte bekommt beim Erfassen dasselbe Glas, ohne neue Frage an die KI.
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
      await syncGlasses(supabase, withRule(rules, rule));
    }
  } catch (error) {
    unstable_rethrow(error);
    if (!(error instanceof ServiceUnreachableError)) console.error("Glas-Finder gescheitert:", error);
    return { ok: false, reason: "unreachable", glass: fallback };
  }
  if (stored) refresh();
  return { ok: true, hit };
}
