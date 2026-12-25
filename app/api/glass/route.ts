import { searchGlass } from "@/lib/ai";
import { ServiceUnreachableError, currentUser } from "@/lib/auth";
import { zurichYear } from "@/lib/drinking";
import { readLabelWine } from "@/lib/glass-ai";
import type { WebGlassResponse } from "@/lib/web-glass";

// Das Glas zu einem gescannten Wein per Google-Suche. Eine Route und keine Server Action,
// aus demselben Grund wie bei /api/market: Das Speichern soll nie auf die Suche warten.
// Gespeichert wird hier nichts.

/** Etwas mehr als die Zeit, die die Suche höchstens bekommt. */
export const maxDuration = 30;

const answer = (body: WebGlassResponse, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  try {
    const user = await currentUser();
    if (!user) return answer({ ok: false }, 401);
    const wine = readLabelWine(await request.json().catch(() => null), { currentYear: zurichYear() });
    if (!wine) return answer({ ok: false }, 400);
    const result = await searchGlass(wine, request.signal);
    return answer(result.ok ? { ok: true, glass: result.value } : { ok: false });
  } catch (error) {
    if (!(error instanceof ServiceUnreachableError)) console.error("Glas-Suche gescheitert:", error);
    return answer({ ok: false });
  }
}
