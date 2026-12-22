import { PageTitle } from "@/components/ui/card";
import { WineForm } from "@/components/wine/wine-form";
import { signPhotoUrls } from "@/lib/photo-store";
import { wishToFormValues } from "@/lib/wine-form";
import { getWish } from "@/lib/wishlist";

import { WishGone } from "./wish-gone";

/** Lädt den gemerkten Wein und füllt damit das kurze Formular. Gehört hinter <Suspense>. */
export async function EditWish({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const wish = await getWish(id);
  if (!wish) return <WishGone />;

  const photoUrls = wish.label_photo_path ? await signPhotoUrls([wish.label_photo_path]) : {};

  return (
    <>
      <PageTitle>Gemerkten Wein bearbeiten</PageTitle>
      <WineForm
        target="wishlist"
        locations={[]}
        rules={[]}
        editing={{ id: wish.id, values: wishToFormValues(wish), baseline: [] }}
        photoUrls={photoUrls}
      />
    </>
  );
}
