import { createClient } from "@supabase/supabase-js";

import { cronAuthorized } from "@/lib/keepalive";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";

// Keep-alive (SPEC §4): Vercel ruft diese Adresse einmal täglich auf (vercel.json) und
// schickt dabei «Authorization: Bearer <CRON_SECRET>» mit. Die Route macht eine kleine
// Datenbank-Abfrage, damit Supabase das Gratis-Projekt nicht wegen Inaktivität pausiert.
//
// Der Aufruf hat keine Sitzung. Er arbeitet darum mit dem öffentlichen Schlüssel und darf
// in der Datenbank genau eines: keepalive_ping() aufrufen (supabase/schema.sql). An Daten
// des Kontos kommt er nicht heran.

const answer = (body: { ok: boolean }, status: number) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

export async function GET(request: Request) {
  // Ohne das Geheimnis kann niemand von aussen die Datenbank anstossen.
  if (!cronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return answer({ ok: false }, 401);
  }

  try {
    const { url, publishableKey } = getSupabaseEnv();
    const supabase = createClient<Database>(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error } = await supabase.rpc("keepalive_ping");
    if (error) {
      console.error("Keep-alive gescheitert:", error.message);
      return answer({ ok: false }, 502);
    }
    return answer({ ok: true }, 200);
  } catch (error) {
    console.error("Keep-alive gescheitert:", error);
    return answer({ ok: false }, 502);
  }
}
