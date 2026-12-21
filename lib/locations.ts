import "server-only";

import { requireUser } from "@/lib/auth";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

export type Location = Pick<Tables<"locations">, "id" | "name" | "sort_order">;

/**
 * Lagerorte des angemeldeten Kontos, in der eingestellten Reihenfolge.
 * Hat das Konto noch keine, legt die Datenbank «Uetikon» und «Bern» an
 * (Funktion ensure_default_locations in supabase/schema.sql).
 */
export async function getLocations(): Promise<Location[]> {
  await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("locations")
    .select("id, name, sort_order")
    .order("sort_order")
    .order("name");
  if (error) throw new Error("Lagerorte konnten nicht geladen werden.", { cause: error });
  if (data.length > 0) return data;

  const { data: created, error: createError } =
    await supabase.rpc("ensure_default_locations");
  if (createError) {
    throw new Error("Lagerorte konnten nicht angelegt werden.", { cause: createError });
  }
  return created.map(({ id, name, sort_order }) => ({ id, name, sort_order }));
}
