import "server-only";

import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";

import type { Database } from "./database.types";
import { getSupabaseEnv } from "./env";

/**
 * Supabase-Client für Server Components, Server Actions und Route Handler.
 * Arbeitet mit der Sitzung aus den Cookies, also immer mit den Rechten des
 * angemeldeten Kontos (Row Level Security). Pro Anfrage neu erzeugen.
 */
export async function createClient() {
  const { url, publishableKey } = getSupabaseEnv();

  // Daten des Kontos werden nie vorab gerendert, sondern erst bei der echten
  // Anfrage gelesen: io() hält jedes Vorab-Rendern hier an (auch das für
  // vorgeladene Links). Nötig, weil der Supabase-Client die Uhrzeit liest;
  // bei echten Anfragen und in Server Actions kehrt io() sofort zurück.
  await io();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // In Server Components lassen sich keine Cookies schreiben.
          // Das ist in Ordnung: proxy.ts erneuert die Sitzung vor jeder Anfrage.
        }
      },
    },
  });
}
