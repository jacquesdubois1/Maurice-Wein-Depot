import { getLocations } from "@/lib/locations";

/** Liste der Lagerorte. Liest Daten des Kontos, gehört darum hinter <Suspense>. */
export async function LocationList() {
  const locations = await getLocations();
  return (
    // -mb-2: Die letzte Zeile bringt ihren Abstand selbst mit, der Kartenrand bleibt überall gleich.
    <ul className="-mb-2 divide-y divide-line">
      {locations.map((location) => (
        <li key={location.id} className="flex min-h-12 items-center py-2 text-lg">
          <span className="min-w-0">{location.name}</span>
        </li>
      ))}
    </ul>
  );
}
