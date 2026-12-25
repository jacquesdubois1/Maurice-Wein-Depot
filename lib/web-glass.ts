import type { WebGlass } from "@/lib/glass-ai";
import { recommendGlass, type GlassRule, type WineColor } from "@/lib/glasses";
import type { ScannedWine } from "@/lib/scan";

// Das Glas im Internet nachschlagen lassen, vom Browser aus (Wunsch vom 25.12.2026).

export type WebGlassResponse = { ok: true; glass: WebGlass | null } | { ok: false };

/**
 * Lohnt sich die Suche? Nur, wenn weder Riedels Liste noch eine eigene Regel das Glas nennt.
 * Was die KI zu einem anderen Wein derselben Sorte gesagt hat, genügt bei einem Scan nicht.
 */
export function needsWebGlass(wine: ScannedWine, color: WineColor, rules: readonly GlassRule[]): boolean {
  const { source } = recommendGlass({ ...wine, color }, rules);
  return source === "standard" || source === "ki";
}

/** `null`: nichts gefunden oder nicht erreichbar. Dann geht es ohne das Internet weiter. */
export async function fetchWebGlass(wine: ScannedWine, color: WineColor, signal: AbortSignal): Promise<WebGlass | null> {
  try {
    const response = await fetch("/api/glass", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ wine, color }),
      signal,
    });
    const result = (await response.json()) as WebGlassResponse;
    return result.ok ? result.glass : null;
  } catch {
    return null;
  }
}
