"use server";

import { refresh } from "next/cache";
import { RedirectType, redirect, unstable_rethrow } from "next/navigation";

import { addToExistingWine, saveWine, type ActionResult, type SaveWineResult } from "@/app/(app)/wein/actions";
import { chooseGlass, describeWineInfo } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { zurichYear } from "@/lib/drinking";
import { findDuplicate } from "@/lib/duplicates";
import { aiRule, glassFieldsFromAnswer, glassFieldsFromEntry, sameGlassInput } from "@/lib/glass-ai";
import { glassWithoutColor } from "@/lib/glass-finder";
import { syncGlasses } from "@/lib/glass-sync";
import type { GlassRule } from "@/lib/glasses";
import { isUuid } from "@/lib/ids";
import { deleteUnusedPhotos } from "@/lib/photo-store";
import { isPhotoPath } from "@/lib/photos";
import { INFO_MESSAGES } from "@/lib/scan";
import { createClient } from "@/lib/supabase/server";
import { WINE_MESSAGES, wineErrorMessage } from "@/lib/wine-errors";
import { COLORS, MAX_BOTTLES, coerceWineFormValues, parseWishForm, wishToCellarValues } from "@/lib/wine-form";
import { keptGlass, resolveGlass, withRule, type GlassFields } from "@/lib/wine-glass";
import { getGlassRules, getWine } from "@/lib/wines";
import { wineToWish } from "@/lib/wish";
import { getWish, getWishlist } from "@/lib/wishlist";

// Alles, was die Merkliste ändert. Wie bei den Weinen im Keller: Jede Aktion prüft zuerst
// die Sitzung, liest die Eingaben selbst nochmals und gibt erwartbare Fehler als Wert zurück.

type WishGlass = GlassFields | Record<keyof GlassFields, null>;

const NO_GLASS: WishGlass = { glass: null, glass_source: null, glass_match: null, glass_reason: null };

/**
 * Speichert einen Wein auf der Merkliste (`id` leer: neu). Das Glas wird wie im Keller
 * berechnet (SPEC §7). Fehlt die Farbe, gibt es nur dann ein Glas, wenn die übrigen
 * Angaben es eindeutig machen; die KI wird dann nicht gefragt.
 */
export async function saveWish(input: {
  id: string | null;
  values: unknown;
  /** Nur beim Bearbeiten: Was am Foto und an der Wein-Info wirklich geändert wurde. */
  changed?: { photo?: boolean; info?: boolean };
  /** Nur bei einem neuen Eintrag: siehe `saveWine` */
  glassEntry?: string | null;
}): Promise<SaveWineResult> {
  const fail = (message: string): SaveWineResult => ({ ok: false, errors: {}, message });

  try {
    const user = await requireUser();
    const id = input?.id ?? null;
    if (id !== null && !isUuid(id)) return fail(WINE_MESSAGES.wishGone);

    const supabase = await createClient();
    const parsed = parseWishForm(coerceWineFormValues(input.values), { currentYear: zurichYear() });
    if (!parsed.ok) return { ok: false, errors: parsed.errors, message: null };
    const wish = parsed.wish;
    const photo = isPhotoPath(parsed.photoPath, user.id) ? parsed.photoPath : null;
    const rules = await getGlassRules();

    let previous = null;
    if (id) {
      const { data, error } = await supabase
        .from("wishlist")
        .select(
          "name, appellation, region, country, grapes, color, sparkling, sweet, oaked, glass, glass_source, glass_match, glass_reason, label_photo_path",
        )
        .eq("id", id)
        .maybeSingle();
      if (error) return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
      if (!data) return fail(WINE_MESSAGES.wishGone);
      previous = data;
    }

    // Das gespeicherte Glas bleibt, solange sich am Wein nichts geändert hat, wovon es
    // abhängt. Eine Wahl von Hand (aus dem Keller mitgenommen) bleibt, bis die Farbe wechselt.
    const kept: GlassFields | null =
      previous?.glass && previous.glass_source && previous.glass_source !== "standard" && previous.color &&
      previous.color === wish.color &&
      (previous.glass_source === "manuell" ||
        sameGlassInput({ ...previous, color: previous.color }, { ...wish, color: wish.color }))
        ? {
            glass: previous.glass,
            glass_source: previous.glass_source,
            glass_match: previous.glass_match,
            glass_reason: previous.glass_reason,
          }
        : null;

    let fields: WishGlass = NO_GLASS;
    let rule: GlassRule | null = null;
    if (kept) {
      fields = kept;
    } else if (wish.color) {
      const wine = { ...wish, color: wish.color };
      const found = id ? null : glassFieldsFromEntry(input.glassEntry);
      fields = resolveGlass(wine, { glass: "", remember: false }, rules, found).fields;
      if (fields.glass_source === "standard") {
        const answer = await chooseGlass({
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
        });
        if (answer.ok) {
          fields = glassFieldsFromAnswer(answer.value);
          rule = aiRule(wine, answer.value);
        }
      }
    } else {
      const found = glassWithoutColor(wish, rules);
      if (found) {
        fields = { glass: found.glass, glass_source: found.source, glass_match: found.match, glass_reason: found.reason };
      }
    }

    if (rule) {
      const { error } = await supabase
        .from("glass_rules")
        .upsert(rule, { onConflict: "user_id,key_type,key,color,sparkling,sweet" });
      if (error) {
        console.error("Antwort der KI nicht gemerkt:", error.message);
        rule = null;
      }
    }

    let savedId: string;
    if (id) {
      const changed = input.changed ?? {};
      const { data, error } = await supabase
        .from("wishlist")
        .update({
          ...wish,
          ...fields,
          ...(changed.photo ? { label_photo_path: photo } : {}),
          ...(changed.info ? parsed.info : {}),
        })
        .eq("id", id)
        .select("id");
      if (error) return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
      if (data.length === 0) return fail(WINE_MESSAGES.wishGone);
      savedId = id;

      const old = previous?.label_photo_path;
      if (changed.photo && old && old !== photo && isPhotoPath(old, user.id)) await deleteUnusedPhotos([old]);
    } else {
      const { data, error } = await supabase
        .from("wishlist")
        .insert({ ...wish, ...fields, ...parsed.info, label_photo_path: photo })
        .select("id")
        .single();
      if (error) return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
      savedId = data.id;
    }

    if (rule) {
      try {
        await syncGlasses(supabase, rules, withRule(rules, rule), { exceptWishId: savedId });
      } catch (error) {
        unstable_rethrow(error);
        console.error("Gläser nicht nachgeführt:", error);
      }
    }

    refresh();
    return { ok: true, id: savedId };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Wein nicht gemerkt:", error);
    return fail(wineErrorMessage(error, WINE_MESSAGES.saveFailed));
  }
}

/** «Wein-Info ergänzen» für einen gemerkten Wein – wie im Keller, zählt zum Tageslimit. */
export async function generateWishInfo(wishId: string): Promise<ActionResult> {
  try {
    await requireUser();
    if (!isUuid(wishId)) return { ok: false, message: WINE_MESSAGES.wishGone };

    const supabase = await createClient();
    const { data: wish, error } = await supabase
      .from("wishlist")
      .select("producer, name, vintage, country, region, appellation, grapes, color, sparkling, sweet, oaked")
      .eq("id", wishId)
      .maybeSingle();
    if (error) return { ok: false, message: wineErrorMessage(error, INFO_MESSAGES.failed) };
    if (!wish) {
      refresh();
      return { ok: false, message: WINE_MESSAGES.wishGone, stale: true };
    }

    const result = await describeWineInfo(wish);
    if (!result.ok) return { ok: false, message: INFO_MESSAGES[result.reason] };
    const info = result.value;
    if (!info) return { ok: false, message: INFO_MESSAGES.nothing };

    const { error: saveError } = await supabase
      .from("wishlist")
      .update({
        info_description: info.description,
        info_serving_temp: info.servingTemp,
        info_decant: info.decant,
        info_food: info.food,
        info_taste: info.taste,
        info_drink_from: info.drinkFrom,
        info_drink_until: info.drinkUntil,
        info_source: "ki",
      })
      .eq("id", wishId);
    if (saveError) return { ok: false, message: wineErrorMessage(saveError, WINE_MESSAGES.infoSaveFailed) };

    refresh();
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Wein-Info nicht ergänzt:", error);
    return { ok: false, message: wineErrorMessage(error, INFO_MESSAGES.failed) };
  }
}

/** Hakt einen Wein ab («Gekauft») oder nimmt das Häkchen wieder weg. */
export async function setWishBought(wishId: string, bought: boolean): Promise<ActionResult> {
  try {
    await requireUser();
    if (!isUuid(wishId)) return { ok: false, message: WINE_MESSAGES.wishGone };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("wishlist")
      .update({ bought_at: bought === true ? new Date().toISOString() : null })
      .eq("id", wishId)
      .select("id");
    if (error) return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.wishTickFailed) };

    refresh();
    if (data.length === 0) return { ok: false, message: WINE_MESSAGES.wishGone, stale: true };
    return { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Gemerkter Wein nicht abgehakt:", error);
    return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.wishTickFailed) };
  }
}

/**
 * «In den Keller» direkt aus der Liste: nur Lagerort und Anzahl. Gespeichert wird auf
 * demselben Weg wie mit dem Formular «Wein erfassen»; liegt der Wein schon im Keller,
 * kommen die Flaschen dort dazu. Danach verschwindet der Eintrag von der Merkliste.
 */
export async function moveWishToCellar(input: {
  wishId: string;
  locationId: string;
  count: number;
  /** Nur nötig, wenn beim gemerkten Wein die Farbe fehlt */
  color?: string;
}): Promise<ActionResult> {
  try {
    await requireUser();
    const { wishId, locationId, count } = input ?? {};
    if (!isUuid(wishId)) return { ok: false, message: WINE_MESSAGES.wishGone };
    if (!isUuid(locationId)) return { ok: false, message: WINE_MESSAGES.locationGone };
    if (!Number.isInteger(count) || count < 1 || count > MAX_BOTTLES) {
      return { ok: false, message: WINE_MESSAGES.wishMoveFailed };
    }

    const wish = await getWish(wishId);
    if (!wish) {
      refresh();
      return { ok: false, message: WINE_MESSAGES.wishGone, stale: true };
    }

    const color = wish.color ?? COLORS.find((candidate) => candidate === input.color) ?? null;
    const values = wishToCellarValues({ ...wish, color }, [locationId]);
    values.stock = [{ ...values.stock[0], locationId, count: String(count) }];
    // Das Glas, das auf der Merkliste stand, kommt mit.
    values.glass = keptGlass(wish, await getGlassRules());
    const glassEntry = wish.glass_source === "ki" ? wish.glass_match : null;

    let saved = await saveWine({ id: null, values, glassEntry });
    if (!saved.ok && saved.duplicate) saved = await addToExistingWine({ wineId: saved.duplicate.id, values });
    if (!saved.ok) {
      return { ok: false, message: saved.message ?? Object.values(saved.errors)[0] ?? WINE_MESSAGES.wishMoveFailed };
    }

    // Ab hier liegt der Wein im Keller. Scheitert das Entfernen, muss das klar gesagt werden:
    // Ein zweiter Versuch würde die Flaschen nochmals dazuzählen.
    const removed = await removeWish(wishId).catch((error) => {
      unstable_rethrow(error);
      console.error("Gemerkter Wein nicht entfernt:", error);
      return { ok: false as const };
    });
    refresh();
    return removed.ok ? { ok: true } : { ok: false, message: WINE_MESSAGES.wishStillListed, stale: true };
  } catch (error) {
    unstable_rethrow(error);
    console.error("Gemerkter Wein nicht in den Keller gelegt:", error);
    return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.wishMoveFailed) };
  }
}

/**
 * «Auf die Merkliste» auf der Seite eines Weins im Keller (Wunsch vom 25.12.2026): Der Wein steht
 * danach unter «Noch kaufen» und ist nicht mehr im Keller. Gibt es ihn auf der Merkliste schon
 * (abgehakt oder nicht), gilt dieser Eintrag, damit er nicht doppelt dasteht. Erst merken, dann
 * löschen: Scheitert der zweite Schritt, ist nichts verloren, und ein neuer Versuch bringt es zu Ende.
 */
export async function moveWineToWishlist(wineId: string): Promise<ActionResult> {
  let wishId: string;
  try {
    const user = await requireUser();
    const found = await getWine(wineId);
    if (!found) {
      refresh();
      return { ok: false, message: WINE_MESSAGES.wineGone, stale: true };
    }
    const { wine } = found;
    const wish = wineToWish(wine);
    const existing = findDuplicate(wine, await getWishlist());

    const supabase = await createClient();
    const { data, error } = existing
      ? await supabase.from("wishlist").update(wish).eq("id", existing.id).select("id").single()
      : await supabase.from("wishlist").insert(wish).select("id").single();
    if (error) return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.wineToWishFailed) };
    wishId = data.id;

    const { error: deleteError } = await supabase.from("wines").delete().eq("id", wine.id);
    if (deleteError) {
      refresh();
      return { ok: false, message: wineErrorMessage(deleteError, WINE_MESSAGES.wineStillStored) };
    }

    // Das Foto des Weins zeigt jetzt der Eintrag. Hatte er ein anderes, braucht es niemand mehr.
    const old = existing?.label_photo_path;
    if (old && old !== wine.label_photo_path && wine.label_photo_path && isPhotoPath(old, user.id)) {
      await deleteUnusedPhotos([old]);
    }
  } catch (error) {
    unstable_rethrow(error);
    console.error("Wein nicht auf die Merkliste gesetzt:", error);
    return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.wineToWishFailed) };
  }

  refresh();
  redirect(`/merkliste/${wishId}`, RedirectType.replace);
}

/** Nimmt einen Wein von der Merkliste. Sein Foto bleibt, wenn es ein Wein im Keller zeigt. */
async function removeWish(wishId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!isUuid(wishId)) return { ok: false, message: WINE_MESSAGES.wishDeleteFailed };

  const supabase = await createClient();
  const { data, error } = await supabase.from("wishlist").delete().eq("id", wishId).select("label_photo_path");
  if (error) return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.wishDeleteFailed) };

  const photos = data.flatMap((row) => (isPhotoPath(row.label_photo_path, user.id) ? [row.label_photo_path] : []));
  await deleteUnusedPhotos(photos);
  return { ok: true };
}

/** «Von der Merkliste entfernen» auf der Seite des gemerkten Weins: danach zurück zur Liste. */
export async function deleteWish(wishId: string): Promise<ActionResult> {
  try {
    const result = await removeWish(wishId);
    if (!result.ok) return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error("Gemerkter Wein nicht entfernt:", error);
    return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.wishDeleteFailed) };
  }

  refresh();
  redirect("/merkliste", RedirectType.replace);
}

/**
 * Nach «Gekauft → in den Keller» (SPEC §8): Der Wein ist im Keller gespeichert, der
 * Eintrag auf der Merkliste wird entfernt. Wohin es danach geht, entscheidet die Seite.
 */
export async function removeBoughtWish(wishId: string): Promise<ActionResult> {
  try {
    const result = await removeWish(wishId);
    if (result.ok) refresh();
    return result;
  } catch (error) {
    unstable_rethrow(error);
    console.error("Gemerkter Wein nicht entfernt:", error);
    return { ok: false, message: wineErrorMessage(error, WINE_MESSAGES.wishDeleteFailed) };
  }
}
