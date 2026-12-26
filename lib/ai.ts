import "server-only";

import {
  GLASS_INSTRUCTIONS,
  GLASS_WEB_INSTRUCTIONS,
  INFO_INSTRUCTIONS,
  INFO_SCHEMA,
  SCAN_INSTRUCTIONS,
  SCAN_SCHEMA,
  SCAN_TEXT,
  SEARCH_INSTRUCTIONS,
  describeWine,
  glassQuestion,
  glassSchema,
  searchQuestion,
  type InfoFacts,
  type WineFacts,
} from "@/lib/ai-prompts";
import { glassChoices } from "@/lib/glasses";
import { readGlassAnswer, readWebGlass, type GlassAnswer, type WebGlass } from "@/lib/glass-ai";
import { MARKET_INSTRUCTIONS, marketQuestion, readMarket, type Market, type MarketFacts, type WebAnswer } from "@/lib/market";
import { readInfo, readScan, readSearch, type AiFailure, type ScannedInfo, type ScannedWine } from "@/lib/scan";
import { createClient } from "@/lib/supabase/server";
import { askModel, isModelConfigured, nextAttempt, type Attempt, type ModelImage, type ModelRequest } from "@/lib/vision";

// Alle KI-Abfragen der App. Jede läuft über `ask`: erst das Tageslimit (SPEC §4:
// höchstens 40 Aufrufe pro Tag, gezählt in der Datenbank), dann der Aufruf.
// Wer hier aufruft, hat vorher die Sitzung geprüft.

export type AiResult<T> = { ok: true; value: T } | { ok: false; reason: AiFailure };

/** Zeit für das Lesen eines Etiketts (SPEC §6). */
const SCAN_TIMEOUT_MS = 20_000;
/** Zeit für die Wein-Info ohne Bild. */
const INFO_TIMEOUT_MS = 20_000;
/** Zeit für die Suche nach Preis und Bewertung: Sie läuft nebenher. */
const MARKET_TIMEOUT_MS = 25_000;
/** Zeit für die Frage nach dem Glas: Sie läuft beim Speichern mit und soll es nicht aufhalten. */
const GLASS_TIMEOUT_MS = 10_000;
/** Zeit für die Suche nach dem Glas im Internet: Sie läuft nach dem Scan nebenher. */
const GLASS_WEB_TIMEOUT_MS = 20_000;

/**
 * Der Weg, der zuletzt geklappt hat. Lehnt der Dienst das Schema oder den Modellnamen ab,
 * soll nicht jede Abfrage erneut daran scheitern und das Tageslimit doppelt belasten.
 * Getrennt für Abfragen mit Websuche: Dort kann ein Schema abgelehnt werden, das sonst geht.
 */
const workingAttempt: Record<"plain" | "web", Attempt> = { plain: {}, web: {} };

async function ask(request: ModelRequest): Promise<AiResult<unknown>> {
  // Ohne Schlüssel gibt es nichts zu zählen.
  if (!isModelConfigured()) return { ok: false, reason: "config" };

  // Alle Versuche zusammen bekommen nicht mehr Zeit als einer.
  const deadline = Date.now() + request.timeoutMs;
  const kind = request.webSearch ? "web" : "plain";
  let attempt = workingAttempt[kind];
  for (;;) {
    const timeoutMs = deadline - Date.now();
    if (timeoutMs <= 0) return { ok: false, reason: "timeout" };
    const result = await askOnce({ ...request, timeoutMs }, attempt);
    if (result.ok) {
      workingAttempt[kind] = attempt;
      return result;
    }
    if (!result.next) return { ok: false, reason: result.reason };
    attempt = result.next;
  }
}

/** Ein gezählter Aufruf. `next` nennt den Umweg, falls sich ein weiterer Versuch lohnt. */
async function askOnce(
  request: ModelRequest,
  attempt: Attempt,
): Promise<{ ok: true; value: unknown } | { ok: false; reason: AiFailure; next?: Attempt | null }> {
  // Zählen vor dem Aufruf: Auch ein Aufruf, der scheitert, kann Geld gekostet haben.
  const supabase = await createClient();
  const { data: count, error } = await supabase.rpc("use_ai_call");
  if (error) {
    console.error("Tageslimit nicht prüfbar:", error.message);
    return { ok: false, reason: "unreachable" };
  }
  if (count === null) return { ok: false, reason: "limit" };

  const result = await askModel(request, attempt);
  if (result.ok) return { ok: true, value: result.data };
  switch (result.reason) {
    case "config":
    case "timeout":
      return { ok: false, reason: result.reason };
    default:
      // Auch wenn der KI-Dienst nicht antwortet: Mit der Verbindung des Handys hat das
      // nichts zu tun. «unreachable» meldet nur der Browser, wenn er die App nicht erreicht.
      return { ok: false, reason: "failed", next: nextAttempt(attempt, result.reason) };
  }
}

/** Liest ein Etikett-Foto (SPEC §6). Mehrere Weine im Bild ergeben eine Liste ohne Wein-Info. */
export async function scanLabel(
  image: ModelImage,
  options: { currentYear: number; signal?: AbortSignal },
): Promise<AiResult<ScannedWine[]>> {
  const result = await ask({
    instructions: SCAN_INSTRUCTIONS,
    text: SCAN_TEXT,
    image,
    schema: SCAN_SCHEMA,
    timeoutMs: SCAN_TIMEOUT_MS,
    maxOutputTokens: 6000,
    signal: options.signal,
  });
  if (!result.ok) return result;
  return { ok: true, value: readScan(result.value, { currentYear: options.currentYear }) };
}

/** Sucht zu einem eingetippten Namen den Wein und füllt seine Angaben (Erfassen ohne Foto). */
export async function findWines(
  query: string,
  options: { currentYear: number; signal?: AbortSignal },
): Promise<AiResult<ScannedWine[]>> {
  const result = await ask({
    instructions: SEARCH_INSTRUCTIONS,
    text: searchQuestion(query),
    schema: SCAN_SCHEMA,
    timeoutMs: SCAN_TIMEOUT_MS,
    maxOutputTokens: 6000,
    signal: options.signal,
  });
  if (!result.ok) return result;
  return { ok: true, value: readSearch(result.value, { query, currentYear: options.currentYear }) };
}

/** Schreibt die Wein-Info zu einem Wein ohne Bild (SPEC §6: «Wein-Info ergänzen»). */
export async function describeWineInfo(wine: InfoFacts): Promise<AiResult<ScannedInfo | null>> {
  const result = await ask({
    instructions: INFO_INSTRUCTIONS,
    text: describeWine(wine),
    schema: INFO_SCHEMA,
    timeoutMs: INFO_TIMEOUT_MS,
    maxOutputTokens: 2500,
  });
  if (!result.ok) return result;
  return { ok: true, value: readInfo(result.value, wine.vintage ?? null) };
}

/** Sucht Preis und Bewertung im Internet. `null`: nichts mit Quelle gefunden. */
export async function searchMarket(wine: MarketFacts, signal?: AbortSignal): Promise<AiResult<Market | null>> {
  const result = await ask({
    instructions: MARKET_INSTRUCTIONS,
    text: marketQuestion(wine),
    webSearch: true,
    timeoutMs: MARKET_TIMEOUT_MS,
    maxOutputTokens: 3000,
    signal,
  });
  if (!result.ok) return result;
  return { ok: true, value: readMarket(result.value as WebAnswer) };
}

/** Fragt nach dem Glas für einen Wein, der nicht auf Riedels Liste steht (SPEC §7). */
export async function chooseGlass(wine: WineFacts): Promise<AiResult<GlassAnswer>> {
  const result = await ask({
    instructions: GLASS_INSTRUCTIONS,
    text: glassQuestion(wine),
    schema: glassSchema(wine),
    timeoutMs: GLASS_TIMEOUT_MS,
    maxOutputTokens: 1500,
  });
  if (!result.ok) return result;
  const answer = readGlassAnswer(result.value, glassChoices(wine));
  return answer ? { ok: true, value: answer } : { ok: false, reason: "failed" };
}

/**
 * Schlägt den Wein im Internet nach und nennt danach das Glas (Wunsch vom 25.12.2026).
 * `null`: keine Antwort, die auf einen Eintrag von Riedels Liste führt.
 */
export async function searchGlass(wine: WineFacts, signal?: AbortSignal): Promise<AiResult<WebGlass | null>> {
  const result = await ask({
    instructions: GLASS_WEB_INSTRUCTIONS,
    text: glassQuestion(wine),
    schema: glassSchema(wine),
    webSearch: true,
    timeoutMs: GLASS_WEB_TIMEOUT_MS,
    maxOutputTokens: 3000,
    signal,
  });
  if (!result.ok) return result;
  return { ok: true, value: readWebGlass(result.value as WebAnswer, glassChoices(wine)) };
}
