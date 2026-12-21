import { PageTitle } from "@/components/ui/card";
import { getLocations } from "@/lib/locations";
import { wineToFormValues, type StockBaseline } from "@/lib/wine-form";
import { getGlassRules, getWine } from "@/lib/wines";

import { WineForm } from "./wine-form";
import { WineGone } from "./wine-gone";

/**
 * Lädt den Wein und füllt damit das Formular. Gehört hinter <Suspense>. Gibt es den Wein
 * nicht (mehr), steht hier der Hinweis darauf.
 */
export async function EditWine({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [found, locations, rules] = await Promise.all([getWine(id), getLocations(), getGlassRules()]);
  if (!found) return <WineGone />;

  // Bestand in der Reihenfolge der Lagerorte, wie überall sonst.
  const baseline: StockBaseline[] = locations.flatMap((location) => {
    const row = found.stock.find((item) => item.locationId === location.id);
    return row ? [{ locationId: row.locationId, count: row.count, detail: row.detail ?? "" }] : [];
  });

  return (
    <>
      <PageTitle>Wein bearbeiten</PageTitle>
      <WineForm
        locations={locations.map(({ id: locationId, name }) => ({ id: locationId, name }))}
        rules={rules}
        editing={{ id: found.wine.id, values: wineToFormValues(found.wine, baseline), baseline }}
      />
    </>
  );
}
