import "server-only";

import { requireUser } from "@/lib/auth";
import type { ExportWine } from "@/lib/csv";
import { sortCellar } from "@/lib/cellar";
import { createClient } from "@/lib/supabase/server";

// Alles zum Keller für den CSV-Export. Läuft mit der Sitzung des Kontos, also unter Row
// Level Security: Es kommen nur eigene Zeilen zurück.

const PAGE = 1000;

export async function getCellarForExport(): Promise<ExportWine[]> {
  await requireUser();
  const supabase = await createClient();

  const wines: (ExportWine & { id: string })[] = [];
  let total = Number.POSITIVE_INFINITY;
  // In Seiten lesen, damit bei einem sehr grossen Keller nichts stillschweigend fehlt.
  while (wines.length < total) {
    const { data, error, count } = await supabase
      .from("wines")
      .select("*, stock(location_id, bottle_count, location_detail)", { count: "exact" })
      .order("id")
      .range(wines.length, wines.length + PAGE - 1);
    if (error) throw new Error("Der Keller konnte nicht geladen werden.", { cause: error });
    if (data.length === 0) break;
    total = count ?? 0;
    for (const { stock, ...wine } of data) {
      wines.push({
        ...wine,
        stock: stock.map((row) => ({ locationId: row.location_id, count: row.bottle_count, detail: row.location_detail })),
      });
    }
  }
  return sortCellar(wines);
}
