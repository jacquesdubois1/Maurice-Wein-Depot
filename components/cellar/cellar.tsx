import { FirstBottle } from "@/components/drawings/first-bottle";
import { EmptyState } from "@/components/ui/empty-state";
import { Page } from "@/components/ui/page";
import { zurichYear } from "@/lib/drinking";
import { getLocations } from "@/lib/locations";
import { signPhotoUrls } from "@/lib/photo-store";
import { thumbPath } from "@/lib/photos";
import { getCellar } from "@/lib/wines";

import { CellarView } from "./cellar-view";

/** Lädt Weine und Lagerorte des Kontos. Gehört darum hinter <Suspense>. */
export async function Cellar() {
  const [wines, locations] = await Promise.all([getCellar(), getLocations()]);

  if (wines.length === 0) {
    return (
      <Page title="Keller">
        <EmptyState
          title="Noch keine Flasche im Keller"
          visual={<FirstBottle className="w-full" />}
        >
          Sobald du den ersten Wein erfasst, liegt er hier
        </EmptyState>
      </Page>
    );
  }

  // Kleine Bilder der Etiketten für die Karten: privat gespeichert, eine Adresse pro Bild.
  const thumbs = await signPhotoUrls(
    wines.flatMap((wine) => (wine.label_photo_path ? [thumbPath(wine.label_photo_path)] : [])),
  );

  return (
    <CellarView
      wines={wines}
      locations={locations.map(({ id, name }) => ({ id, name }))}
      thumbs={thumbs}
      year={zurichYear()}
    />
  );
}
