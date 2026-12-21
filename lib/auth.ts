import "server-only";

import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type CurrentUser = {
  id: string;
  email: string | null;
};

/** Supabase ist gerade nicht erreichbar; die Sitzung selbst ist nicht verloren. */
export class ServiceUnreachableError extends Error {
  constructor() {
    super("Der Server ist gerade nicht erreichbar.");
    this.name = "ServiceUnreachableError";
  }
}

/**
 * Das angemeldete Konto – oder `null`, wenn niemand angemeldet ist. Für Route Handler,
 * die ohne Login mit 401 antworten statt umzuleiten.
 */
export async function currentUser(): Promise<CurrentUser | null> {
  const supabase = await createClient();

  // getClaims() prüft die Signatur des Tokens (nie getSession() verwenden).
  const { data, error } = await supabase.auth.getClaims();

  if (error && isAuthRetryableFetchError(error)) {
    throw new ServiceUnreachableError();
  }
  if (!data?.claims) return null;

  return {
    id: data.claims.sub,
    email: typeof data.claims.email === "string" ? data.claims.email : null,
  };
}

/**
 * Liefert das angemeldete Konto oder leitet auf die Login-Seite um.
 * Am Anfang jeder Seite, jeder Server Action und jedes Route Handlers
 * aufrufen, die Daten lesen oder ändern – proxy.ts allein ist kein Schutz.
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await currentUser();
  if (!user) redirect("/login");
  return user;
}
