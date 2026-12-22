import type { Metadata } from "next";
import { Suspense } from "react";

import { PageTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/loading";
import { NewWish } from "@/components/wishlist/new-wish";

// Zeit für die Server Actions dieser Seite: Speichern kann die KI nach dem Glas fragen (höchstens 10 Sekunden).
export const maxDuration = 30;

export const metadata: Metadata = { title: "Wein merken" };

export default function NewWishPage() {
  return (
    <div>
      <PageTitle>Wein merken</PageTitle>
      <Suspense fallback={<Loading label="Das Formular wird geladen …" rows={8} />}>
        <NewWish />
      </Suspense>
    </div>
  );
}
