import "server-only";

import { requireUser } from "@/lib/auth";
import { alignRule, type GlassRule } from "@/lib/glasses";
import { getLocations } from "@/lib/locations";
import { createClient } from "@/lib/supabase/server";

// Was die Einstellungen anzeigen: Lagerorte mit ihrem Bestand und die Glas-Regeln.
// Alles läuft mit der Sitzung des Kontos, also unter Row Level Security.

const PAGE = 1000;

export type LocationRow = { id: string; name: string; bottles: number };

/** Die Lagerorte in ihrer Reihenfolge, je mit der Anzahl Flaschen, die dort liegen. */
export async function getLocationRows(): Promise<LocationRow[]> {
  await requireUser();
  const [locations, supabase] = await Promise.all([getLocations(), createClient()]);

  const bottles = new Map<string, number>();
  let read = 0;
  let total = Number.POSITIVE_INFINITY;
  while (read < total) {
    const { data, error, count } = await supabase
      .from("stock")
      .select("location_id, bottle_count", { count: "exact" })
      .gt("bottle_count", 0)
      .order("id")
      .range(read, read + PAGE - 1);
    if (error) throw new Error("Der Bestand konnte nicht geladen werden.", { cause: error });
    if (data.length === 0) break;
    total = count ?? 0;
    read += data.length;
    for (const row of data) bottles.set(row.location_id, (bottles.get(row.location_id) ?? 0) + row.bottle_count);
  }
  return locations.map((location) => ({ id: location.id, name: location.name, bottles: bottles.get(location.id) ?? 0 }));
}

export type GlassRuleRow = GlassRule & { id: string };

/** Eigene Regeln zuerst, dann die gemerkten Antworten der KI; je nach dem Alphabet. */
export async function getGlassRuleRows(): Promise<GlassRuleRow[]> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("glass_rules")
    .select("id, key_type, key, label, color, sparkling, sweet, glass, source, matched_entry, reason");
  if (error) throw new Error("Die Glas-Regeln konnten nicht geladen werden.", { cause: error });
  const compare = new Intl.Collator("de").compare;
  return data.map(alignRule).sort(
    (a, b) => Number(a.source === "ki") - Number(b.source === "ki") || compare(a.label, b.label) || compare(a.color, b.color),
  );
}
