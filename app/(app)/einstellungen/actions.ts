"use server";

import { refresh } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";

import { ServiceUnreachableError, requireUser } from "@/lib/auth";
import { syncGlasses } from "@/lib/glass-sync";
import { isUuid } from "@/lib/ids";
import { LOCATION_MESSAGES, cleanLocationName, deleteBlocker, locationNameError } from "@/lib/location-names";
import { getGlassRuleRows, getLocationRows } from "@/lib/settings";
import { createClient } from "@/lib/supabase/server";

// Alles, was die Einstellungen ändern. Jede Aktion prüft zuerst die Sitzung und liest die
// Eingaben selbst nochmals. Erwartbare Fehler kommen als Rückgabewert zurück.

export type SettingsResult = { ok: true } | { ok: false; message: string };

const failed = (error: unknown): SettingsResult => ({
  ok: false,
  message: error instanceof ServiceUnreachableError ? LOCATION_MESSAGES.unreachable : LOCATION_MESSAGES.failed,
});

/** Postgres: «unique_violation» und «foreign_key_violation». */
const TAKEN = "23505";
const IN_USE = "23503";

export async function signOut() {
  const supabase = await createClient();
  // «local»: nur dieses Gerät abmelden. Das Konto wird auf mehreren Geräten
  // benutzt – der Standard («global») würde alle anderen mit abmelden.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

/** Legt einen Lagerort an; er steht danach am Ende der Liste. */
export async function addLocation(input: string): Promise<SettingsResult> {
  try {
    await requireUser();
    const name = cleanLocationName(input);
    const locations = await getLocationRows();
    const problem = locationNameError(name, locations.map((location) => location.name));
    if (problem) return { ok: false, message: problem };

    const supabase = await createClient();
    const { data: last } = await supabase.from("locations").select("sort_order").order("sort_order", { ascending: false }).limit(1);
    const { error } = await supabase.from("locations").insert({ name, sort_order: (last?.[0]?.sort_order ?? 0) + 1 });
    if (error) {
      if (error.code === TAKEN) return { ok: false, message: LOCATION_MESSAGES.taken };
      console.error("Lagerort nicht angelegt:", error.message);
      return { ok: false, message: LOCATION_MESSAGES.failed };
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error("Lagerort nicht angelegt:", error);
    return failed(error);
  }
  refresh();
  return { ok: true };
}

export async function renameLocation(id: string, input: string): Promise<SettingsResult> {
  let gone = false;
  try {
    await requireUser();
    if (!isUuid(id)) return { ok: false, message: LOCATION_MESSAGES.failed };
    const name = cleanLocationName(input);
    const locations = await getLocationRows();
    const problem = locationNameError(name, locations.filter((location) => location.id !== id).map((location) => location.name));
    if (problem) return { ok: false, message: problem };

    const supabase = await createClient();
    const { data, error } = await supabase.from("locations").update({ name }).eq("id", id).select("id");
    if (error) {
      if (error.code === TAKEN) return { ok: false, message: LOCATION_MESSAGES.taken };
      console.error("Lagerort nicht umbenannt:", error.message);
      return { ok: false, message: LOCATION_MESSAGES.failed };
    }
    gone = data.length === 0;
  } catch (error) {
    unstable_rethrow(error);
    console.error("Lagerort nicht umbenannt:", error);
    return failed(error);
  }
  refresh();
  return gone ? { ok: false, message: LOCATION_MESSAGES.gone } : { ok: true };
}

/** Löscht einen Lagerort – nur ohne Bestand (SPEC §5), und nie den letzten. */
export async function deleteLocation(id: string): Promise<SettingsResult> {
  let result: SettingsResult = { ok: true };
  try {
    await requireUser();
    if (!isUuid(id)) return { ok: false, message: LOCATION_MESSAGES.failed };
    const locations = await getLocationRows();
    const location = locations.find((row) => row.id === id);
    if (!location) {
      result = { ok: false, message: LOCATION_MESSAGES.gone };
    } else {
      const blocker = deleteBlocker(location, locations.length);
      if (blocker) return { ok: false, message: blocker };

      const supabase = await createClient();
      // Zeilen ohne Flaschen (nur ein Vermerk zum Platz) gehen mit dem Ort. Liegt inzwischen
      // doch wieder eine Flasche dort, verweigert die Datenbank das Löschen des Orts.
      const cleared = await supabase.from("stock").delete().eq("location_id", id).eq("bottle_count", 0);
      const { error } = cleared.error ? cleared : await supabase.from("locations").delete().eq("id", id);
      if (error) {
        if (error.code === IN_USE) result = { ok: false, message: LOCATION_MESSAGES.inUse };
        else {
          console.error("Lagerort nicht gelöscht:", error.message);
          return { ok: false, message: LOCATION_MESSAGES.failed };
        }
      }
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error("Lagerort nicht gelöscht:", error);
    return failed(error);
  }
  refresh();
  return result;
}

/**
 * Löscht eine Glas-Regel. Danach bekommen die Weine, für die sie zählte, wieder die
 * Empfehlung ohne sie (SPEC §7).
 */
export async function deleteGlassRule(id: string): Promise<SettingsResult> {
  try {
    await requireUser();
    if (!isUuid(id)) return { ok: false, message: LOCATION_MESSAGES.failed };
    const supabase = await createClient();
    const before = await getGlassRuleRows();
    const { error } = await supabase.from("glass_rules").delete().eq("id", id);
    if (error) {
      console.error("Glas-Regel nicht gelöscht:", error.message);
      return { ok: false, message: LOCATION_MESSAGES.failed };
    }
    await syncGlasses(supabase, before, before.filter((rule) => rule.id !== id));
  } catch (error) {
    unstable_rethrow(error);
    console.error("Glas-Regel nicht gelöscht:", error);
    return failed(error);
  }
  refresh();
  return { ok: true };
}
