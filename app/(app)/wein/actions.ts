"use server";

import { refresh } from "next/cache";
import { RedirectType, redirect, unstable_rethrow } from "next/navigation";

import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import { getLocations } from "@/lib/locations";
import { createClient } from "@/lib/supabase/server";
import { WINE_MESSAGES, isGone, wineErrorMessage } from "@/lib/wine-errors";
import {
  MAX_BOTTLES,
  coerceStockBaseline,
  coerceWineFormValues,
  parseWineForm,
  stockChanges,
  type WineFormErrors,
} from "@/lib/wine-form";
import { glassChanges, resolveGlass, withRule } from "@/lib/wine-glass";
import { getGlassRules, getWinesForGlass } from "@/lib/wines";

// Alles, was einen Wein oder seinen Bestand ändert. Jede Aktion prüft zuerst die Sitzung
// und glaubt dem Browser nichts: Eingaben werden hier nochmals gelesen und geprüft.
// Erwartbare Fehler kommen als Rückgabewert zurück, damit keine Eingabe verloren geht.

export type SaveWineResult =
  | { ok: true; id: string }
  | { ok: false; errors: WineFormErrors; message: string | null };

/**
 * `stale`: Die Seite zeigte einen überholten Stand (auf dem anderen Gerät wurde inzwischen
 * entnommen, verschoben oder gelöscht). Sie ist jetzt neu geladen; nochmals versuchen
 * hilft nicht.
 */
export type ActionResult = { ok: true } | { ok: false; message: string; stale?: true };

/**
 * Speichert einen neuen Wein (`id` leer) oder ändert einen bestehenden. Das Glas wird
 * hier berechnet (SPEC §7); eine Wahl von Hand mit «merken» wird zur eigenen Regel, und
 * die übrigen Weine werden danach nachgeführt.
 */
export async function saveWine(input: {
  id: string | null;
  values: unknown;
  baseline?: unknown;
}): Promise<SaveWineResult> {
  const fail = (message: string): SaveWineResult => ({ ok: false, errors: {}, message });

  try {
    await requireUser();
    const id = input?.id ?? null;
    if (id !== null && !isUuid(id)) return fail(WINE_MESSAGES.wineGone);

    const supabase = await createClient();
    const [locations, rules] = await Promise.all([getLocations(), getGlassRules()]);

    const parsed = parseWineForm(coerceWineFormValues(input.values), {
      mode: id ? "edit" : "create",
      locationIds: locations.map((location) => location.id),
      currentYear: new Date().getFullYear(),
    });
    if (!parsed.ok) return { ok: false, errors: parsed.errors, message: null };

    const { fields, rule } = resolveGlass(
      parsed.wine,
      { glass: parsed.glass, remember: parsed.rememberGlass },
      rules,
    );

    // Zuerst die Regel: Von ihr hängt ab, was beim Wein als Herkunft des Glases steht.
    if (rule) {
      const { error } = await supabase
        .from("glass_rules")
        .upsert(rule, { onConflict: "user_id,key_type,key,color,sparkling,sweet" });
      if (error) return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
    }

    const wine = { ...parsed.wine, ...fields };
    let savedId: string;
    if (id) {
      const { data, error } = await supabase.rpc("update_wine", {
        p_wine_id: id,
        p_wine: wine,
        p_stock: stockChanges(parsed.stock, coerceStockBaseline(input.baseline)),
      });
      if (error) return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
      if (!data) return fail(WINE_MESSAGES.wineGone);
      savedId = id;
    } else {
      const { data, error } = await supabase.rpc("create_wine", { p_wine: wine, p_stock: parsed.stock });
      if (error) return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
      savedId = data;
    }

    if (rule) {
      // Der Wein selbst ist gespeichert. Scheitert das Nachführen der übrigen, wird es
      // beim nächsten Speichern einer Regel oder des betroffenen Weins nachgeholt.
      try {
        const others = (await getWinesForGlass()).filter((other) => other.id !== savedId);
        const results = await Promise.all(
          glassChanges(others, withRule(rules, rule)).map((change) =>
            supabase.from("wines").update(change.fields).eq("id", change.id),
          ),
        );
        const failed = results.find((result) => result.error);
        if (failed?.error) console.error("Gläser nicht nachgeführt:", failed.error.message);
      } catch (error) {
        unstable_rethrow(error);
        console.error("Gläser nicht nachgeführt:", error);
      }
    }

    refresh();
    return { ok: true, id: savedId };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Wein nicht gespeichert:", error);
    return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
  }
}

/** Antwort auf eine Buchung, die die Datenbank abgelehnt hat. */
function stockError(error: unknown): ActionResult {
  if (isGone(error)) {
    // Den Wein oder den Lagerort gibt es nicht mehr: Die Seite zeigt gleich, was noch da ist.
    refresh();
    return { ok: false, message: WINE_MESSAGES.stockGone, stale: true };
  }
  return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.stockFailed) };
}

/**
 * Bestand an einem Lagerort ändern: −1 beim Entnehmen, +1 beim Dazulegen, +n beim
 * «Rückgängig». Gezählt wird in der Datenbank, damit zwei Geräte sich nicht überschreiben.
 */
export async function changeStock(
  wineId: string,
  locationId: string,
  delta: number,
): Promise<ActionResult> {
  try {
    await requireUser();
    if (
      !isUuid(wineId) ||
      !isUuid(locationId) ||
      !Number.isInteger(delta) ||
      delta === 0 ||
      Math.abs(delta) > MAX_BOTTLES
    ) {
      return { ok: false, message: WINE_MESSAGES.stockFailed };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("adjust_stock", {
      p_wine_id: wineId,
      p_location_id: locationId,
      p_delta: delta,
    });
    if (error) return stockError(error);

    refresh();
    // null: Dort liegen nicht mehr genug Flaschen (auf dem anderen Gerät entnommen).
    if (data === null) return { ok: false, message: WINE_MESSAGES.stockEmpty, stale: true };
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Bestand nicht geändert:", error);
    return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.stockFailed) };
  }
}

/** Flaschen von einem Lagerort an einen anderen verschieben – beides zusammen oder gar nicht. */
export async function moveStock(
  wineId: string,
  fromId: string,
  toId: string,
  count: number,
): Promise<ActionResult> {
  try {
    await requireUser();
    if (
      !isUuid(wineId) ||
      !isUuid(fromId) ||
      !isUuid(toId) ||
      fromId === toId ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > MAX_BOTTLES
    ) {
      return { ok: false, message: WINE_MESSAGES.stockFailed };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("move_stock", {
      p_wine_id: wineId,
      p_from: fromId,
      p_to: toId,
      p_count: count,
    });
    if (error) return stockError(error);

    refresh();
    if (!data) return { ok: false, message: WINE_MESSAGES.moveShort, stale: true };
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Flaschen nicht verschoben:", error);
    return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.stockFailed) };
  }
}

/** Löscht einen Wein samt Bestand und führt danach zurück in den Keller. */
export async function deleteWine(wineId: string): Promise<ActionResult> {
  try {
    await requireUser();
    if (!isUuid(wineId)) return { ok: false, message: WINE_MESSAGES.deleteFailed };

    const supabase = await createClient();
    const { error } = await supabase.from("wines").delete().eq("id", wineId);
    if (error) return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.deleteFailed) };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Wein nicht gelöscht:", error);
    return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.deleteFailed) };
  }

  refresh();
  redirect("/", RedirectType.replace);
}
