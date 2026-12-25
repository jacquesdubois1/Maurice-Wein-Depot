import { EmptyState } from "@/components/ui/empty-state";
import { getLocations } from "@/lib/locations";
import { signPhotoUrls } from "@/lib/photo-store";
import { thumbPath } from "@/lib/photos";
import { getWishlist } from "@/lib/wishlist";

import { WishlistView } from "./wishlist-view";

/** Lädt die Merkliste des Kontos. Gehört darum hinter <Suspense>. */
export async function Wishlist() {
  const [wishes, locations] = await Promise.all([getWishlist(), getLocations()]);

  if (wishes.length === 0) {
    return (
      <div className="mt-4">
        <EmptyState title="Noch kein Wein gemerkt">
          Hier merkst du dir Weine, die du im Restaurant oder bei Freunden entdeckst
        </EmptyState>
      </div>
    );
  }

  const thumbs = await signPhotoUrls(
    wishes.flatMap((wish) => (wish.label_photo_path ? [thumbPath(wish.label_photo_path)] : [])),
  );

  return <WishlistView wishes={wishes} thumbs={thumbs} locations={locations} />;
}
