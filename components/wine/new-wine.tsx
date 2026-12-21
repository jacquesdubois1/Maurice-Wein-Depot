import { getLocations } from "@/lib/locations";
import { getGlassRules } from "@/lib/wines";

import { WineForm } from "./wine-form";

/** Lädt Lagerorte und Glas-Regeln für das leere Formular. Gehört hinter <Suspense>. */
export async function NewWine() {
  const [locations, rules] = await Promise.all([getLocations(), getGlassRules()]);
  return <WineForm locations={locations.map(({ id, name }) => ({ id, name }))} rules={rules} />;
}
