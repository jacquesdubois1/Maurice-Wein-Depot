import { EmptyState } from "@/components/ui/empty-state";
import { Page } from "@/components/ui/page";
import { getLocations } from "@/lib/locations";
import { signPhotoUrls } from "@/lib/photo-store";
import { thumbPath } from "@/lib/photos";
import { getCellarIdentities } from "@/lib/wines";
import { storedWishes } from "@/lib/wish";
import { getWishlist } from "@/lib/wishlist";

import { WishlistView } from "./wishlist-view";

/** Lädt die Merkliste des Kontos. Gehört darum hinter <Suspense>. */
export async function Wishlist() {
  const [wishes, locations, wines] = await Promise.all([getWishlist(), getLocations(), getCellarIdentities()]);

  if (wishes.length === 0) {
    return (
      <Page title="Merkliste">
        <EmptyState title="Noch kein Wein gemerkt">
          Hier merkst du dir Weine, die du im Restaurant oder bei Freunden entdeckst
        </EmptyState>
      </Page>
    );
  }

  const thumbs = await signPhotoUrls(
    wishes.flatMap((wish) => (wish.label_photo_path ? [thumbPath(wish.label_photo_path)] : [])),
  );

  return (
    <WishlistView wishes={wishes} thumbs={thumbs} locations={locations} stored={storedWishes(wishes, wines)} />
  );
}
