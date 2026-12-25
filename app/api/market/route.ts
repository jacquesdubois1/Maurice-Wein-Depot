import { searchMarket } from "@/lib/ai";
import { ServiceUnreachableError, currentUser } from "@/lib/auth";
import { MARKET_MESSAGES, readMarketFacts, type MarketResponse } from "@/lib/market";

// Preis und Bewertung per Google-Suche. Bewusst eine Route und keine Server Action:
// Server Actions laufen nacheinander, und das Speichern soll nie auf die Suche warten.

/** Etwas mehr als die Zeit, die die Suche höchstens bekommt. */
export const maxDuration = 30;

const answer = (body: MarketResponse, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function POST(request: Request) {
  try {
    const user = await currentUser();
    if (!user) return answer({ ok: false, message: MARKET_MESSAGES.failed }, 401);
    const facts = readMarketFacts(await request.json().catch(() => null));
    if (!facts) return answer({ ok: false, message: MARKET_MESSAGES.failed }, 400);

    const result = await searchMarket(facts, request.signal);
    if (result.ok) return answer({ ok: true, market: result.value });
    const known = result.reason === "limit" || result.reason === "timeout" ? result.reason : "failed";
    return answer({ ok: false, message: MARKET_MESSAGES[known] });
  } catch (error) {
    if (!(error instanceof ServiceUnreachableError)) console.error("Preissuche gescheitert:", error);
    return answer({ ok: false, message: MARKET_MESSAGES.failed });
  }
}
