import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

import { decideAccess } from "@/lib/access";

import type { Database } from "./database.types";
import { getSupabaseEnv, SupabaseConfigError } from "./env";

/**
 * Läuft vor jeder Anfrage (siehe proxy.ts im Projektstamm):
 * erneuert die Sitzung, schreibt die neuen Cookies und lässt ohne Login
 * nur die Login-Seite durch.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  let env;
  try {
    env = getSupabaseEnv();
  } catch (error) {
    if (error instanceof SupabaseConfigError) {
      return new NextResponse(error.message, { status: 500 });
    }
    throw error;
  }

  const supabase = createServerClient<Database>(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
        // Antworten mit Sitzungs-Cookies dürfen nirgends zwischengespeichert werden.
        Object.entries(headers).forEach(([key, value]) =>
          supabaseResponse.headers.set(key, value),
        );
      },
    },
  });

  // Wichtig: Zwischen createServerClient und getClaims() darf nichts stehen.
  // getClaims() prüft das Token und erneuert es bei Bedarf.
  let signedIn = false;
  let authUnreachable = false;
  try {
    const { data, error } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims);
    authUnreachable = Boolean(error) && isAuthRetryableFetchError(error);
  } catch {
    authUnreachable = true;
  }

  const decision = decideAccess({
    pathname: request.nextUrl.pathname,
    signedIn,
    authUnreachable,
    isServerAction: request.headers.has("next-action"),
  });

  if (decision === "weiter") return supabaseResponse;

  const response =
    decision === "api-abweisen"
      ? NextResponse.json(
          { error: "Du bist nicht angemeldet. Bitte melde dich neu an." },
          { status: 401 },
        )
      : NextResponse.redirect(
          new URL(decision === "zum-login" ? "/login" : "/", request.url),
        );

  // Erneuerte Sitzungs-Cookies und die zugehörigen Cache-Header mitgeben,
  // sonst geht die Sitzung beim Umleiten verloren.
  supabaseResponse.cookies
    .getAll()
    .forEach((cookie) => response.cookies.set(cookie));
  for (const name of ["cache-control", "expires", "pragma"]) {
    const value = supabaseResponse.headers.get(name);
    if (value) response.headers.set(name, value);
  }
  return response;
}
