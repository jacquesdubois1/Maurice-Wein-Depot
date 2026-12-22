import type { Metadata } from "next";
import { Suspense } from "react";

import { Loading } from "@/components/ui/loading";
import { EditWish } from "@/components/wishlist/edit-wish";

// Zeit für die Server Actions dieser Seite: Speichern kann die KI nach dem Glas fragen (höchstens 10 Sekunden).
export const maxDuration = 30;

export const metadata: Metadata = { title: "Gemerkten Wein bearbeiten" };

export default function EditWishPage({ params }: PageProps<"/merkliste/[id]/bearbeiten">) {
  return (
    <Suspense fallback={<Loading label="Der Wein wird geladen …" rows={8} />}>
      <EditWish params={params} />
    </Suspense>
  );
}
