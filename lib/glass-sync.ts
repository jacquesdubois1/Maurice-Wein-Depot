import "server-only";

import { glassWithoutColor } from "@/lib/glass-finder";
import type { GlassRule } from "@/lib/glasses";
import { createClient } from "@/lib/supabase/server";
import { glassChanges, type GlassFields } from "@/lib/wine-glass";
import { getWinesForGlass } from "@/lib/wines";

// Nach einer neuen, geänderten oder gelöschten Glas-Regel: die Gläser der gespeicherten
// Weine nachführen (SPEC §7) – im Keller und auf der Merkliste. Weine mit einer Wahl von
// Hand bleiben, wie sie sind. Wer hier aufruft, hat vorher die Sitzung geprüft.

type Supabase = Awaited<ReturnType<typeof createClient>>;

const WISH_COLUMNS =
  "id, name, appellation, region, country, grapes, color, sparkling, sweet, oaked, glass, glass_source, glass_match, glass_reason";

/**
 * Führt die Gläser nach. `before` und `after`: die Regeln vor und nach der Änderung –
 * angefasst werden nur Weine, für die sie etwas ausmacht. `exceptWineId`: der Wein, der
 * eben mit seinem Glas gespeichert wurde. Scheitert etwas, steht es im Server-Log; der
 * betroffene Wein behält dann sein bisheriges Glas.
 */
export async function syncGlasses(
  supabase: Supabase,
  before: readonly GlassRule[],
  after: readonly GlassRule[],
  options: { exceptWineId?: string; exceptWishId?: string } = {},
): Promise<void> {
  const wines = (await getWinesForGlass()).filter((wine) => wine.id !== options.exceptWineId);
  const wineResults = await Promise.all(
    glassChanges(wines, before, after).map((change) => supabase.from("wines").update(change.fields).eq("id", change.id)),
  );

  const { data: wishes, error } = await supabase.from("wishlist").select(WISH_COLUMNS);
  if (error) {
    console.error("Gläser der Merkliste nicht nachgeführt:", error.message);
    return;
  }
  const rows = wishes.filter((wish) => wish.id !== options.exceptWishId);

  // Mit Farbe: wie ein Wein im Keller. Hat der Eintrag noch kein Glas, ändert sich hier nichts.
  const coloured = rows.flatMap((wish) =>
    wish.color && wish.glass && wish.glass_source
      ? [{ ...wish, color: wish.color, glass: wish.glass, glass_source: wish.glass_source }]
      : [],
  );
  const changes: { id: string; fields: GlassFields | Record<keyof GlassFields, null> }[] = glassChanges(coloured, before, after);

  // Ohne Farbe: Es zählt nur eine eindeutige Antwort (lib/glass-finder.ts).
  for (const wish of rows) {
    if (wish.color || wish.glass_source === "manuell") continue;
    const previous = glassWithoutColor(wish, before);
    const next = glassWithoutColor(wish, after);
    if (previous?.glass === next?.glass && previous?.match === next?.match) continue;
    changes.push({
      id: wish.id,
      fields: next
        ? { glass: next.glass, glass_source: next.source, glass_match: next.match, glass_reason: next.reason }
        : { glass: null, glass_source: null, glass_match: null, glass_reason: null },
    });
  }
  const wishResults = await Promise.all(
    changes.map((change) => supabase.from("wishlist").update(change.fields).eq("id", change.id)),
  );

  const failed = [...wineResults, ...wishResults].find((result) => result.error);
  if (failed?.error) console.error("Gläser nicht nachgeführt:", failed.error.message);
}
