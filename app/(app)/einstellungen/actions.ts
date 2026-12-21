"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export async function signOut() {
  const supabase = await createClient();
  // «local»: nur dieses Gerät abmelden. Das Konto wird auf mehreren Geräten
  // benutzt – der Standard («global») würde alle anderen mit abmelden.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
