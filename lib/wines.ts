import "server-only";

import { requireUser } from "@/lib/auth";
import { sortCellar, type CellarWine } from "@/lib/cellar";
import { alignRule, type GlassRule, type WineForGlass } from "@/lib/glasses";
import { isUuid } from "@/lib/ids";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import type { GlassFields } from "@/lib/wine-glass";

// Weine und Bestand des angemeldeten Kontos lesen. Alles läuft mit der Sitzung des
// Kontos, also unter Row Level Security: Es kommen nur eigene Zeilen zurück.

export type Wine = Tables<"wines">;

/** Bestand eines Weins an einem Lagerort samt Vermerk, wo genau die Flaschen liegen. */
export type WineStock = { locationId: string; count: number; detail: string | null };

/** Die API liefert höchstens so viele Zeilen auf einmal (Supabase: 1000). */
const PAGE = 1000;

const CELLAR_COLUMNS =
  "id, producer, name, vintage, country, region, appellation, grapes, color, sparkling, sweet, glass, label_photo_path, info_drink_from, info_drink_until, stock(location_id, bottle_count)";

/** Nur, woran sich ein Wein wiedererkennen lässt: für «Liegt im Keller» auf der Merkliste. */
export async function getCellarIdentities() {
  await requireUser();
  const supabase = await createClient();
  const wines: { id: string; producer: string | null; name: string; vintage: number | null; created_at: string }[] = [];
  let total = Number.POSITIVE_INFINITY;
  while (wines.length < total) {
    const { data, error, count } = await supabase
      .from("wines")
      .select("id, producer, name, vintage, created_at", { count: "exact" })
      .order("id")
      .range(wines.length, wines.length + PAGE - 1);
    if (error) throw new Error("Der Keller konnte nicht geladen werden.", { cause: error });
    if (data.length === 0) break;
    total = count ?? 0;
    wines.push(...data);
  }
  return wines;
}

/** Alle Weine des Kontos für die Liste im Keller, fertig sortiert. */
export async function getCellar(): Promise<CellarWine[]> {
  await requireUser();
  const supabase = await createClient();

  const wines: CellarWine[] = [];
  let total = Number.POSITIVE_INFINITY;
  // In Seiten lesen, damit bei einem sehr grossen Keller nichts stillschweigend fehlt.
  while (wines.length < total) {
    const { data, error, count } = await supabase
      .from("wines")
      .select(CELLAR_COLUMNS, { count: "exact" })
      .order("id")
      .range(wines.length, wines.length + PAGE - 1);
    if (error) throw new Error("Der Keller konnte nicht geladen werden.", { cause: error });
    if (data.length === 0) break;
    total = count ?? 0;
    for (const { stock, ...wine } of data) {
      wines.push({
        ...wine,
        stock: stock.map((row) => ({ locationId: row.location_id, count: row.bottle_count })),
      });
    }
  }
  return sortCellar(wines);
}

/** Ein Wein mit seinem Bestand. `null`, wenn es ihn für dieses Konto nicht gibt. */
export async function getWine(id: string): Promise<{ wine: Wine; stock: WineStock[] } | null> {
  await requireUser();
  if (!isUuid(id)) return null;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("wines")
    .select("*, stock(location_id, bottle_count, location_detail)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Der Wein konnte nicht geladen werden.", { cause: error });
  if (!data) return null;

  const { stock, ...wine } = data;
  return {
    wine,
    stock: stock.map((row) => ({
      locationId: row.location_id,
      count: row.bottle_count,
      detail: row.location_detail,
    })),
  };
}

/** Eigene und gelernte Glas-Regeln des Kontos. */
export async function getGlassRules(): Promise<GlassRule[]> {
  await requireUser();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("glass_rules")
    .select("key_type, key, label, color, sparkling, sweet, glass, source, matched_entry, reason");
  if (error) throw new Error("Die Glas-Regeln konnten nicht geladen werden.", { cause: error });
  return data.map(alignRule);
}

export type WineGlassRow = WineForGlass & GlassFields & { id: string };

/** Was es braucht, um die Gläser aller Weine nach einer neuen Regel nachzuführen. */
export async function getWinesForGlass(): Promise<WineGlassRow[]> {
  await requireUser();
  const supabase = await createClient();

  const wines: WineGlassRow[] = [];
  let total = Number.POSITIVE_INFINITY;
  while (wines.length < total) {
    const { data, error, count } = await supabase
      .from("wines")
      .select(
        "id, name, appellation, region, country, grapes, color, sparkling, sweet, oaked, glass, glass_source, glass_match, glass_reason",
        { count: "exact" },
      )
      .order("id")
      .range(wines.length, wines.length + PAGE - 1);
    if (error) throw new Error("Die Weine konnten nicht geladen werden.", { cause: error });
    if (data.length === 0) break;
    total = count ?? 0;
    wines.push(...data);
  }
  return wines;
}
