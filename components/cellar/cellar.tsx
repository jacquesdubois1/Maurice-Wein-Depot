import { FirstBottle } from "@/components/drawings/first-bottle";
import { EmptyState } from "@/components/ui/empty-state";
import { getLocations } from "@/lib/locations";
import { getCellar } from "@/lib/wines";

import { CellarView } from "./cellar-view";

/** Lädt Weine und Lagerorte des Kontos. Gehört darum hinter <Suspense>. */
export async function Cellar() {
  const [wines, locations] = await Promise.all([getCellar(), getLocations()]);

  if (wines.length === 0) {
    return (
      <div className="mt-4">
        <EmptyState
          title="Noch keine Flasche im Keller"
          visual={<FirstBottle className="w-full" />}
        >
          Sobald du den ersten Wein erfasst, liegt er hier
        </EmptyState>
      </div>
    );
  }

  return (
    <CellarView
      wines={wines}
      locations={locations.map(({ id, name }) => ({ id, name }))}
    />
  );
}
