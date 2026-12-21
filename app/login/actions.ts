"use server";

import { redirect } from "next/navigation";

import { LOGIN_MESSAGES, loginErrorMessage } from "@/lib/login-errors";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  /** Fehlermeldung in Klartext oder null. */
  error: string | null;
  /** Eingegebene E-Mail-Adresse, damit sie nach einem Fehler stehen bleibt. */
  email: string;
};

export async function login(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const emailField = formData.get("email");
  const passwordField = formData.get("password");
  const email = typeof emailField === "string" ? emailField.trim() : "";
  const password = typeof passwordField === "string" ? passwordField : "";

  if (!email || !password) {
    return { error: LOGIN_MESSAGES.missingFields, email };
  }

  const supabase = await createClient();

  let error: unknown;
  try {
    ({ error } = await supabase.auth.signInWithPassword({ email, password }));
  } catch (thrown) {
    error = thrown;
  }
  if (error) {
    return { error: loginErrorMessage(error), email };
  }

  // Beim ersten Login die Lagerorte «Uetikon» und «Bern» anlegen.
  // Schlägt das fehl, holt es lib/locations.ts beim ersten Lesen nach.
  const { error: locationsError } = await supabase.rpc(
    "ensure_default_locations",
  );
  if (locationsError) {
    console.error("Standard-Lagerorte nicht angelegt:", locationsError.message);
  }

  redirect("/");
}
