import { savedAiGlass } from "@/lib/glass-ai";
import { getLocations } from "@/lib/locations";
import { signPhotoUrls } from "@/lib/photo-store";
import { wishToCellarValues } from "@/lib/wine-form";
import { keptGlass } from "@/lib/wine-glass";
import { getGlassRules } from "@/lib/wines";
import { getWish } from "@/lib/wishlist";

import { WineForm } from "./wine-form";

/**
 * Lädt Lagerorte und Glas-Regeln für das leere Formular. Gehört hinter <Suspense>.
 *
 * Mit `?merkliste=<id>` (SPEC §8: «Gekauft → in den Keller») beginnt das Formular mit den
 * Angaben des gemerkten Weins. Gibt es ihn nicht (mehr), ist es das gewöhnliche leere
 * Formular – an derselben Stelle, damit ein offenes Formular seinen Stand behält, wenn
 * der Eintrag nach dem Speichern von der Merkliste verschwindet.
 */
export async function NewWine({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { merkliste } = await searchParams;
  const [locations, rules, wish] = await Promise.all([
    getLocations(),
    getGlassRules(),
    typeof merkliste === "string" ? getWish(merkliste) : null,
  ]);

  const photoUrls = wish?.label_photo_path ? await signPhotoUrls([wish.label_photo_path]) : undefined;
  const locationIds = locations.map((location) => location.id);

  return (
    <WineForm
      locations={locations.map(({ id, name }) => ({ id, name }))}
      rules={rules}
      fromWish={
        wish
          ? { id: wish.id, values: { ...wishToCellarValues(wish, locationIds), glass: keptGlass(wish, rules) } }
          : undefined
      }
      aiGlass={wish ? savedAiGlass(wish) : null}
      photoUrls={photoUrls}
    />
  );
}
