import "server-only";

import type { MarketSource, WebAnswer } from "@/lib/market";

// Der eine Ort, an dem die App mit dem KI-Anbieter spricht (SPEC §6: «hinter einer
// einzigen Funktion, damit sich der Anbieter später tauschen lässt»). Zurzeit Google
// Gemini über die Interactions API – ein einzelner HTTPS-Aufruf, ohne zusätzliche
// Bibliothek. Geprüft gegen Googles Doku am 21.12.2026:
//
//   POST https://generativelanguage.googleapis.com/v1/interactions
//   Kopfzeilen: x-goog-api-key, Api-Revision
//   Antwort als JSON nach Schema: response_format { type: "text", mime_type, schema }
//   Text der Antwort: steps[] mit type "model_output" → content[] mit type "text"
//
// Der Schlüssel bleibt auf dem Server. Wer diese Funktion aufruft, hat vorher die
// Sitzung geprüft und den Aufruf beim Tageslimit angemeldet (lib/ai.ts).

const DEFAULT_URL = "https://generativelanguage.googleapis.com/v1/interactions";
/** Stand der Schnittstelle, auf den sich Anfrage und Antwort beziehen. */
const API_REVISION = "2026-05-20";
/** Schnelles Modell mit Bildeingabe und strukturierter Ausgabe. Änderbar mit GEMINI_MODEL. */
const DEFAULT_MODEL = "gemini-helium";

export type ModelImage = {
  /** Bilddaten als Base64 */
  data: string;
  mimeType: string;
};

export type ModelRequest = {
  /** Auftrag und Regeln, die für den ganzen Aufruf gelten */
  instructions: string;
  /** Die Frage selbst */
  text: string;
  image?: ModelImage;
  /** JSON-Schema der Antwort. Nur bei der Websuche darf es fehlen */
  schema?: Record<string, unknown>;
  /**
   * Mit der Google-Suche antworten: Das Ergebnis ist dann eine `WebAnswer`, mit Schema samt
   * `data`. Schema und Suche zusammen können laut Doku (25.12.2026) die Modelle ab Gemini 3.
   */
  webSearch?: boolean;
  timeoutMs: number;
  maxOutputTokens: number;
  /** Bricht den Aufruf vorzeitig ab, z. B. wenn der Browser nicht mehr wartet */
  signal?: AbortSignal;
};

export type ModelFailure =
  /** Kein Schlüssel hinterlegt */
  | "config"
  /** Keine Antwort in der vorgegebenen Zeit */
  | "timeout"
  /** Dienst nicht erreichbar oder gestört */
  | "unreachable"
  /** Der Dienst hat den Aufruf abgelehnt (Schlüssel, Abrechnung, Kontingent, Anfrage) */
  | "rejected"
  /** HTTP 400 auf eine Anfrage mit Antwort-Schema: Es war dem Dienst vielleicht zu verschachtelt */
  | "schema"
  /** HTTP 404: Das Modell aus GEMINI_MODEL gibt es nicht */
  | "model"
  /** Antwort unvollständig, blockiert oder kein lesbares JSON */
  | "invalid";

export type ModelResult = { ok: true; data: unknown } | { ok: false; reason: ModelFailure };

/** Wie gefragt wird. Leer = der übliche Weg; die Umwege wählt `nextAttempt`. */
export type Attempt = {
  /** Das Schema steht nur als Text in der Anweisung, statt die Antwort zu erzwingen */
  schemaAsText?: boolean;
  /** Das Modell der App statt des Modells aus GEMINI_MODEL */
  defaultModel?: boolean;
};

/** Der Umweg nach einer Ablehnung – oder null, wenn ein weiterer Versuch nichts bringt. */
export function nextAttempt(attempt: Attempt, reason: ModelFailure): Attempt | null {
  if (reason === "schema" && !attempt.schemaAsText) return { ...attempt, schemaAsText: true };
  if (reason === "model" && !attempt.defaultModel) return { ...attempt, defaultModel: true };
  return null;
}

/** Ist ein Schlüssel für die KI hinterlegt? */
export function isModelConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

/** Der Text der Antwort: alle Textstücke der Ausgabe des Modells, aneinandergehängt. */
function outputText(interaction: unknown): string {
  const steps = (interaction as { steps?: unknown })?.steps;
  if (!Array.isArray(steps)) return "";
  let text = "";
  for (const step of steps) {
    const { type, content } = (step ?? {}) as { type?: unknown; content?: unknown };
    if (type !== "model_output" || !Array.isArray(content)) continue;
    for (const part of content) {
      const { type: kind, text: piece } = (part ?? {}) as { type?: unknown; text?: unknown };
      if (kind === "text" && typeof piece === "string") text += piece;
    }
  }
  return text;
}

/** Text, Quellen und Googles Suchvorschläge einer Antwort mit Websuche. */
function webAnswer(interaction: unknown): WebAnswer {
  const sources: MarketSource[] = [];
  let suggestions = "";
  const steps = (interaction as { steps?: unknown })?.steps;
  for (const step of Array.isArray(steps) ? steps : []) {
    const { type, content, result } = (step ?? {}) as { type?: unknown; content?: unknown; result?: unknown };
    if (type === "google_search_result" && Array.isArray(result)) {
      for (const item of result) {
        const html = (item as { search_suggestions?: unknown } | null)?.search_suggestions;
        if (typeof html === "string" && html.trim()) suggestions = html;
      }
    }
    if (type !== "model_output" || !Array.isArray(content)) continue;
    for (const part of content) {
      const annotations = (part as { annotations?: unknown } | null)?.annotations;
      for (const item of Array.isArray(annotations) ? annotations : []) {
        const { type: kind, url, title } = (item ?? {}) as { type?: unknown; url?: unknown; title?: unknown };
        if (kind !== "url_citation" || typeof url !== "string") continue;
        sources.push({ url, title: typeof title === "string" && title ? title : "Quelle" });
      }
    }
  }
  return { text: outputText(interaction), sources, suggestions };
}

/** Liest das JSON-Objekt aus dem Text, auch wenn darum herum noch etwas steht (```json …```). */
function parseObject(text: string): object {
  const data: unknown = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  if (typeof data !== "object" || data === null) throw new Error("kein Objekt");
  return data;
}

/** Fehlermeldung des Dienstes in einer Zeile fürs Server-Log – ohne Daten des Aufrufs. */
async function errorDetail(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    const first = Array.isArray(body) ? body[0] : body;
    const error = (first as { error?: { code?: unknown; status?: unknown; message?: unknown } })?.error;
    const code = error?.status ?? error?.code ?? "";
    const message = typeof error?.message === "string" ? error.message.slice(0, 200) : "";
    return `${code} ${message}`.trim();
  } catch {
    return "";
  }
}

/**
 * Stellt dem Modell eine Frage (mit oder ohne Bild) und gibt die Antwort als geprüftes
 * JSON-Objekt zurück – oder den Grund, warum es keine gibt. Wirft nie: Die App läuft
 * auch ohne KI weiter.
 */
export async function askModel(request: ModelRequest, attempt: Attempt = {}): Promise<ModelResult> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return { ok: false, reason: "config" };

  const url = process.env.GEMINI_API_URL?.trim() || DEFAULT_URL;
  const model = (!attempt.defaultModel && process.env.GEMINI_MODEL?.trim()) || DEFAULT_MODEL;

  const body = {
    model,
    system_instruction: attempt.schemaAsText && request.schema
      ? `${request.instructions}\n\nAntworte nur mit einem JSON-Objekt nach diesem Schema:\n${JSON.stringify(request.schema)}`
      : request.instructions,
    // Erst der Text, dann das Bild (Empfehlung der Doku).
    input: request.image
      ? [
          { type: "text", text: request.text },
          { type: "image", data: request.image.data, mime_type: request.image.mimeType },
        ]
      : request.text,
    generation_config: {
      // Wenig Nachdenken: Die Aufgaben sind einfach, und die Antwort soll rasch kommen.
      thinking_level: "low",
      max_output_tokens: request.maxOutputTokens,
    },
    ...(request.webSearch ? { tools: [{ type: "google_search" }] } : {}),
    ...(request.schema
      ? {
          response_format: {
            type: "text",
            mime_type: "application/json",
            ...(attempt.schemaAsText ? {} : { schema: request.schema }),
          },
        }
      : {}),
    // Nichts für spätere Abrufe aufbewahren (Standard wäre: speichern).
    store: false,
  };

  const timeout = AbortSignal.timeout(request.timeoutMs);
  const signal = request.signal ? AbortSignal.any([timeout, request.signal]) : timeout;

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": key,
        "api-revision": API_REVISION,
      },
      body: JSON.stringify(body),
      signal,
      cache: "no-store",
    });
  } catch (error) {
    const name = (error as { name?: unknown } | null)?.name;
    // Die Zeit ist um, oder der Aufrufer wartet nicht mehr («Nicht warten»): keine Störung.
    if (timeout.aborted || request.signal?.aborted || name === "TimeoutError" || name === "AbortError") {
      return { ok: false, reason: "timeout" };
    }
    console.error("KI nicht erreichbar:", (error as Error)?.message || error);
    return { ok: false, reason: "unreachable" };
  }

  if (!response.ok) {
    const detail = await errorDetail(response);
    console.error(`KI-Aufruf abgelehnt (HTTP ${response.status}, Modell ${model}): ${detail}`);
    if (response.status === 400 && request.schema && !attempt.schemaAsText) return { ok: false, reason: "schema" };
    if (response.status === 404 && model !== DEFAULT_MODEL) return { ok: false, reason: "model" };
    return { ok: false, reason: response.status >= 500 ? "unreachable" : "rejected" };
  }

  let interaction: unknown;
  try {
    interaction = await response.json();
  } catch (error) {
    const name = (error as { name?: unknown } | null)?.name;
    if (timeout.aborted || request.signal?.aborted || name === "TimeoutError" || name === "AbortError") {
      return { ok: false, reason: "timeout" };
    }
    console.error("Antwort der KI nicht lesbar.");
    return { ok: false, reason: "invalid" };
  }

  const status = (interaction as { status?: unknown })?.status;
  const text = outputText(interaction);
  if (request.webSearch && !request.schema && text.trim()) return { ok: true, data: webAnswer(interaction) };
  try {
    const data = parseObject(text);
    return { ok: true, data: request.webSearch ? { ...webAnswer(interaction), data } : data };
  } catch {
    // Unvollständig (zu lang), blockiert oder kein JSON.
    console.error(`Antwort der KI unbrauchbar (Status ${String(status)}, ${text.length} Zeichen).`);
    return { ok: false, reason: "invalid" };
  }
}
