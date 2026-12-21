"use server";

import { refresh } from "next/cache";
import { RedirectType, redirect, unstable_rethrow } from "next/navigation";

import { chooseGlass, describeWineInfo } from "@/lib/ai";
import type { WineFacts } from "@/lib/ai-prompts";
import { requireUser } from "@/lib/auth";
import { zurichYear } from "@/lib/drinking";
import { findDuplicate } from "@/lib/duplicates";
import { aiRule, glassFieldsFromAnswer, sameGlassInput } from "@/lib/glass-ai";
import { isUuid } from "@/lib/ids";
import { getLocations } from "@/lib/locations";
import { createUploadTarget, deletePhotoFiles, signPhotoUrls, type UploadTarget } from "@/lib/photo-store";
import { isPhotoPath, isPhotoType, photoPath, thumbPath } from "@/lib/photos";
import { INFO_MESSAGES } from "@/lib/scan";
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
import { glassChanges, resolveGlass, withRule, type GlassFields } from "@/lib/wine-glass";
import { wineFullName } from "@/lib/wine-text";
import { getCellar, getGlassRules, getWinesForGlass } from "@/lib/wines";

// Alles, was einen Wein oder seinen Bestand ändert. Jede Aktion prüft zuerst die Sitzung
// und glaubt dem Browser nichts: Eingaben werden hier nochmals gelesen und geprüft.
// Erwartbare Fehler kommen als Rückgabewert zurück, damit keine Eingabe verloren geht.

/** Ein Wein, den es schon gibt (SPEC §8: gleicher Produzent, Name und Jahrgang). */
export type DuplicateWine = { id: string; title: string; bottles: number };

export type SaveWineResult =
  | { ok: true; id: string }
  | { ok: false; errors: WineFormErrors; message: string | null; duplicate?: DuplicateWine };

/**
 * `stale`: Die Seite zeigte einen überholten Stand (auf dem anderen Gerät wurde inzwischen
 * entnommen, verschoben oder gelöscht). Sie ist jetzt neu geladen; nochmals versuchen
 * hilft nicht.
 */
export type ActionResult = { ok: true } | { ok: false; message: string; stale?: true };

/** Was die KI über einen Wein erfährt: nur der Wein selbst, nichts über Kauf, Geschenk oder Notizen. */
function factsOf(wine: WineFacts): WineFacts {
  return {
    producer: wine.producer,
    name: wine.name,
    vintage: wine.vintage,
    country: wine.country,
    region: wine.region,
    appellation: wine.appellation,
    grapes: wine.grapes,
    color: wine.color,
    sparkling: wine.sparkling,
    sweet: wine.sweet,
    oaked: wine.oaked,
  };
}

/**
 * Speichert einen neuen Wein (`id` leer) oder ändert einen bestehenden. Das Glas wird
 * hier berechnet (SPEC §7): Steht der Wein nirgends, wird die KI gefragt und ihre Antwort
 * gemerkt. Eine Wahl von Hand mit «merken» wird zur eigenen Regel. Nach einer neuen
 * Regel werden die übrigen Weine nachgeführt.
 *
 * Einen neuen Wein, den es schon gibt, speichert die Aktion nicht: Sie gibt ihn als
 * `duplicate` zurück, und die Oberfläche fragt, ob der Bestand erhöht werden soll.
 */
export async function saveWine(input: {
  id: string | null;
  values: unknown;
  baseline?: unknown;
  /**
   * Nur beim Bearbeiten: Was am Foto und an der Wein-Info wirklich geändert wurde. Nur
   * das wird geschrieben – sonst überschriebe ein lange offenes Formular, was inzwischen
   * auf dem anderen Gerät dazukam.
   */
  changed?: { photo?: boolean; info?: boolean };
}): Promise<SaveWineResult> {
  const fail = (message: string): SaveWineResult => ({ ok: false, errors: {}, message });

  try {
    const user = await requireUser();
    const id = input?.id ?? null;
    if (id !== null && !isUuid(id)) return fail(WINE_MESSAGES.wineGone);

    const supabase = await createClient();
    const [locations, rules] = await Promise.all([getLocations(), getGlassRules()]);

    const parsed = parseWineForm(coerceWineFormValues(input.values), {
      mode: id ? "edit" : "create",
      locationIds: locations.map((location) => location.id),
      currentYear: zurichYear(),
    });
    if (!parsed.ok) return { ok: false, errors: parsed.errors, message: null };

    // Nur Fotos aus dem eigenen Ordner kommen in die Datenbank.
    const photo = isPhotoPath(parsed.photoPath, user.id) ? parsed.photoPath : null;

    if (!id) {
      const existing = findDuplicate(parsed.wine, await getCellar());
      if (existing) {
        return {
          ok: false,
          errors: {},
          message: null,
          duplicate: {
            id: existing.id,
            title: wineFullName(existing),
            bottles: existing.stock.reduce((sum, row) => sum + row.count, 0),
          },
        };
      }
    }

    // Beim Bearbeiten: der Stand vor der Änderung, für das Glas und das alte Foto.
    let previous = null;
    if (id) {
      const { data, error } = await supabase
        .from("wines")
        .select(
          "name, appellation, region, country, grapes, color, sparkling, sweet, oaked, glass, glass_source, glass_match, glass_reason, label_photo_path",
        )
        .eq("id", id)
        .maybeSingle();
      if (error) return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
      if (!data) return fail(WINE_MESSAGES.wineGone);
      previous = data;
    }

    // Eine gespeicherte Antwort der KI gilt weiter, solange sich am Wein nichts geändert
    // hat, wovon das Glas abhängt – dann wird nicht nochmals gefragt.
    const known: GlassFields | null =
      previous?.glass_source === "ki" && sameGlassInput(previous, parsed.wine)
        ? {
            glass: previous.glass,
            glass_source: "ki",
            glass_match: previous.glass_match,
            glass_reason: previous.glass_reason,
          }
        : null;

    const resolved = resolveGlass(
      parsed.wine,
      { glass: parsed.glass, remember: parsed.rememberGlass },
      rules,
      known,
    );
    let fields = resolved.fields;
    let rule = resolved.rule;

    // Der Wein steht nirgends (SPEC §7, Schritt 4): die KI fragen. Antwortet sie nicht,
    // bleibt es beim Standard, und beim nächsten Speichern wird nochmals gefragt.
    if (fields.glass_source === "standard") {
      const answer = await chooseGlass(factsOf(parsed.wine));
      if (answer.ok) {
        fields = glassFieldsFromAnswer(answer.value);
        rule = aiRule(parsed.wine, answer.value);
      }
    }

    // Zuerst die Regel: Von ihr hängt ab, was beim Wein als Herkunft des Glases steht.
    if (rule) {
      const { error } = await supabase
        .from("glass_rules")
        .upsert(rule, { onConflict: "user_id,key_type,key,color,sparkling,sweet" });
      if (error) {
        // Eine eigene Regel muss gespeichert sein. Eine Antwort der KI steht auch ohne
        // Regel beim Wein; sie wird dann beim nächsten Wein dieser Sorte nochmals erfragt.
        if (rule.source === "manuell") return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
        console.error("Antwort der KI nicht gemerkt:", error.message);
        rule = null;
      }
    }

    let savedId: string;
    if (id) {
      const changed = input.changed ?? {};
      const wine = {
        ...parsed.wine,
        ...fields,
        ...(changed.photo ? { label_photo_path: photo } : {}),
        ...(changed.info ? parsed.info : {}),
      };
      const { data, error } = await supabase.rpc("update_wine", {
        p_wine_id: id,
        p_wine: wine,
        p_stock: stockChanges(parsed.stock, coerceStockBaseline(input.baseline)),
      });
      if (error) return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
      if (!data) return fail(WINE_MESSAGES.wineGone);
      savedId = id;

      // Das ersetzte oder entfernte Foto braucht niemand mehr.
      const old = previous?.label_photo_path;
      if (changed.photo && old && old !== photo && isPhotoPath(old, user.id)) await deletePhotoFiles([old]);
    } else {
      const wine = { ...parsed.wine, ...fields, ...parsed.info, label_photo_path: photo };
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

/**
 * Antwort «Ja» auf «Diesen Wein hast du schon. Bestand erhöhen?» (SPEC §8): Die Flaschen
 * aus dem Formular kommen zum bestehenden Wein dazu, gezählt in der Datenbank. Hat der
 * bestehende Wein noch kein Foto, bekommt er das neue.
 */
export async function addToExistingWine(input: { wineId: string; values: unknown }): Promise<SaveWineResult> {
  const fail = (message: string): SaveWineResult => ({ ok: false, errors: {}, message });

  try {
    const user = await requireUser();
    const wineId = input?.wineId;
    if (!isUuid(wineId)) return fail(WINE_MESSAGES.duplicateGone);

    const supabase = await createClient();
    const locations = await getLocations();
    const parsed = parseWineForm(coerceWineFormValues(input.values), {
      mode: "create",
      locationIds: locations.map((location) => location.id),
      currentYear: zurichYear(),
    });
    if (!parsed.ok) return { ok: false, errors: parsed.errors, message: null };

    const { data: added, error } = await supabase.rpc("add_bottles", { p_wine_id: wineId, p_stock: parsed.stock });
    if (error) return fail(wineErrorMessage(error, WINE_MESSAGES.addFailed));
    if (!added) return fail(WINE_MESSAGES.duplicateGone);

    // Das Foto aus dem Formular: dem Wein geben, wenn er noch keines hat, sonst löschen.
    // Scheitert das, sind die Flaschen trotzdem gebucht.
    const photo = isPhotoPath(parsed.photoPath, user.id) ? parsed.photoPath : null;
    if (photo) {
      try {
        const { data: updated } = await supabase
          .from("wines")
          .update({ label_photo_path: photo })
          .eq("id", wineId)
          .is("label_photo_path", null)
          .select("id");
        if (!updated || updated.length === 0) await deletePhotoFiles([photo]);
      } catch (photoError) {
        unstable_rethrow(photoError);
        console.error("Foto nicht übernommen:", photoError);
      }
    }

    refresh();
    return { ok: true, id: wineId };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Bestand nicht erhöht:", error);
    return fail(wineErrorMessage(error, WINE_MESSAGES.addFailed));
  }
}

/**
 * «Wein-Info ergänzen» und «Neu erzeugen» (SPEC §6): fragt die KI ohne Bild nach einer
 * Einschätzung und speichert sie beim Wein. Zählt zum Tageslimit.
 */
export async function generateWineInfo(wineId: string): Promise<ActionResult> {
  try {
    await requireUser();
    if (!isUuid(wineId)) return { ok: false, message: WINE_MESSAGES.wineGone };

    const supabase = await createClient();
    const { data: wine, error } = await supabase
      .from("wines")
      .select("producer, name, vintage, country, region, appellation, grapes, color, sparkling, sweet, oaked")
      .eq("id", wineId)
      .maybeSingle();
    if (error) return { ok: false, message: wineErrorMessage(error, INFO_MESSAGES.failed) };
    if (!wine) {
      refresh();
      return { ok: false, message: WINE_MESSAGES.wineGone, stale: true };
    }

    const result = await describeWineInfo(factsOf(wine));
    if (!result.ok) return { ok: false, message: INFO_MESSAGES[result.reason] };
    const info = result.value;
    if (!info) return { ok: false, message: INFO_MESSAGES.nothing };

    const { error: saveError } = await supabase
      .from("wines")
      .update({
        info_description: info.description,
        info_serving_temp: info.servingTemp,
        info_decant: info.decant,
        info_food: info.food,
        info_drink_from: info.drinkFrom,
        info_drink_until: info.drinkUntil,
        info_source: "ki",
      })
      .eq("id", wineId);
    if (saveError) return { ok: false, message: wineErrorMessage(saveError, WINE_MESSAGES.infoSaveFailed) };

    refresh();
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Wein-Info nicht ergänzt:", error);
    return { ok: false, message: wineErrorMessage(error, INFO_MESSAGES.failed) };
  }
}

// --- Etikett-Fotos -------------------------------------------------------------

export type PhotoUpload = { photo: UploadTarget; thumb: UploadTarget | null };

/**
 * Bereitet das Hochladen eines Fotos vor: Der Browser bekommt eine Adresse, an die er
 * genau diese Datei direkt in den Speicher des Kontos schicken darf – das Foto selbst
 * reist nicht über diese App. `thumb`: dazu das kleine Bild für die Liste im Keller.
 */
export async function preparePhotoUpload(input: { type: string; thumb: boolean }): Promise<PhotoUpload | null> {
  try {
    const user = await requireUser();
    if (!isPhotoType(input?.type)) return null;

    const path = photoPath(user.id, crypto.randomUUID(), input.type);
    const [photo, thumb] = await Promise.all([
      createUploadTarget(path),
      input.thumb === true ? createUploadTarget(thumbPath(path)) : null,
    ]);
    return photo ? { photo, thumb } : null;
  } catch (error) {
    unstable_rethrow(error);
    console.error("Foto-Upload nicht vorbereitet:", error);
    return null;
  }
}

/** Adresse zum Ansehen eines eigenen Fotos – für das Foto eines Entwurfs, den das Formular wieder öffnet. */
export async function getPhotoUrl(path: unknown): Promise<string | null> {
  try {
    const user = await requireUser();
    if (!isPhotoPath(path, user.id)) return null;
    return (await signPhotoUrls([path]))[path] ?? null;
  } catch (error) {
    unstable_rethrow(error);
    return null;
  }
}

/**
 * Räumt ein hochgeladenes Foto weg, das zu keinem Wein gehört (Entwurf verworfen,
 * anderes Foto gewählt). Ein Foto, das bei einem Wein eingetragen ist, bleibt.
 */
export async function discardPhoto(path: unknown): Promise<void> {
  try {
    const user = await requireUser();
    if (!isPhotoPath(path, user.id)) return;

    const supabase = await createClient();
    const [wines, wishes] = await Promise.all([
      supabase.from("wines").select("id").eq("label_photo_path", path).limit(1),
      supabase.from("wishlist").select("id").eq("label_photo_path", path).limit(1),
    ]);
    if (wines.error || wishes.error) return;
    if (wines.data.length > 0 || wishes.data.length > 0) return;

    await deletePhotoFiles([path]);
  } catch (error) {
    unstable_rethrow(error);
    console.error("Foto nicht entfernt:", error);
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
    const user = await requireUser();
    if (!isUuid(wineId)) return { ok: false, message: WINE_MESSAGES.deleteFailed };

    const supabase = await createClient();
    const { data, error } = await supabase.from("wines").delete().eq("id", wineId).select("label_photo_path");
    if (error) return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.deleteFailed) };

    // Mit dem Wein geht sein Foto.
    const photos = data.flatMap((row) => (isPhotoPath(row.label_photo_path, user.id) ? [row.label_photo_path] : []));
    await deletePhotoFiles(photos);
  } catch (error) {
    unstable_rethrow(error);
    console.error("Wein nicht gelöscht:", error);
    return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.deleteFailed) };
  }

  refresh();
  redirect("/", RedirectType.replace);
}
