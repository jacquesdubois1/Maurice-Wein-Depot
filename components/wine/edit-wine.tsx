import { Page } from "@/components/ui/page";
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

  // Hat die KI das Glas gewählt, gilt ihre Antwort weiter, solange sich am Wein nichts
  // ändert, wovon das Glas abhängt.
  const aiGlass =
    wine.glass_source === "ki"
      ? {
          fields: {
            glass: wine.glass,
            glass_source: wine.glass_source,
            glass_match: wine.glass_match,
            glass_reason: wine.glass_reason,
          },
          input: {
            name: wine.name,
            appellation: wine.appellation,
            region: wine.region,
            country: wine.country,
            grapes: wine.grapes,
            color: wine.color,
            sparkling: wine.sparkling,
            sweet: wine.sweet,
            oaked: wine.oaked,
          },
        }
      : null;

  const values = { ...wineToFormValues(wine, baseline), glass: keptGlass(wine, rules) };

  return (
    <Page title="Wein bearbeiten">
      <WineForm
        locations={locations.map(({ id: locationId, name }) => ({ id: locationId, name }))}
        rules={rules}
        editing={{ id: wine.id, values, baseline, aiGlass }}
        photoUrls={photoUrls}
      />
    </Page>
  );
}
