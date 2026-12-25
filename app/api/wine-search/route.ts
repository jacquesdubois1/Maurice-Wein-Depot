import { findWines } from "@/lib/ai";
import { ServiceUnreachableError, currentUser } from "@/lib/auth";
import { zurichYear } from "@/lib/drinking";
import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH, type AiFailure, type ScanResponse } from "@/lib/scan";

// Wein suchen ohne Foto (Wunsch vom 25.12.2026): Der Browser schickt, was eingetippt wurde,
// die KI gibt die passenden Weine zurück – in derselben Form wie der Etikett-Scan.
// Gespeichert wird dabei nichts.

/** Etwas mehr als die 20 Sekunden, die die KI höchstens bekommt. */
export const maxDuration = 30;

const answer = (body: ScanResponse, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

const failed = (reason: AiFailure, status = 200) => answer({ ok: false, reason }, status);

export async function POST(request: Request) {
  try {
    // Ohne Login keine KI-Abfrage – sonst könnte jeder mit der Adresse das Kontingent verbrauchen.
    const user = await currentUser();
    if (!user) return failed("failed", 401);

    const body: unknown = await request.json().catch(() => null);
    const raw = (body as { query?: unknown } | null)?.query;
    const query = typeof raw === "string" ? raw.replace(/\s+/g, " ").trim() : "";
    if (query.length < MIN_QUERY_LENGTH || query.length > MAX_QUERY_LENGTH) return failed("failed", 400);

    const result = await findWines(query, { currentYear: zurichYear(), signal: request.signal });
    return result.ok ? answer({ ok: true, wines: result.value }) : failed(result.reason);
  } catch (error) {
    if (!(error instanceof ServiceUnreachableError)) console.error("Wein-Suche gescheitert:", error);
    return failed("unreachable");
  }
}
