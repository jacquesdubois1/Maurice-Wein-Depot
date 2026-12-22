import type { Metadata } from "next";
import { Suspense } from "react";

import { BackLink } from "@/components/ui/back-link";
import { Loading } from "@/components/ui/loading";
import { WishDetail } from "@/components/wishlist/wish-detail";

// Zeit für die Server Actions dieser Seite: «Wein-Info ergänzen» fragt die KI (höchstens 20 Sekunden).
export const maxDuration = 30;

export const metadata: Metadata = { title: "Gemerkter Wein" };

export default function WishPage({ params }: PageProps<"/merkliste/[id]">) {
  return (
    <Suspense
      fallback={
        <>
          <BackLink href="/merkliste">Zur Merkliste</BackLink>
          <Loading label="Der Wein wird geladen …" rows={8} />
        </>
      }
    >
      <WishDetail params={params} />
    </Suspense>
  );
}
