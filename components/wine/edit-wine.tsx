import { Page } from "@/components/ui/page";
import { savedAiGlass } from "@/lib/glass-ai";
import { getLocations } from "@/lib/locations";
import { signPhotoUrls } from "@/lib/photo-store";
import { wineToFormValues, type StockBaseline } from "@/lib/wine-form";
import { keptGlass } from "@/lib/wine-glass";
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

  const { wine } = found;
  const photoUrls = wine.label_photo_path ? await signPhotoUrls([wine.label_photo_path]) : {};

  const values = { ...wineToFormValues(wine, baseline), glass: keptGlass(wine, rules) };

  return (
    <Page title="Wein bearbeiten">
      <WineForm
        locations={locations.map(({ id: locationId, name }) => ({ id: locationId, name }))}
        rules={rules}
        editing={{ id: wine.id, values, baseline }}
        aiGlass={savedAiGlass(wine)}
        photoUrls={photoUrls}
      />
    </Page>
  );
}
