import type { Metadata } from "next";
import { Suspense } from "react";

import { Loading } from "@/components/ui/loading";
import { Page } from "@/components/ui/page";
import { WishDetail } from "@/components/wishlist/wish-detail";

// Zeit für die Server Actions dieser Seite: «Wein-Info ergänzen» fragt die KI (höchstens 20 Sekunden).
export const maxDuration = 30;

export const metadata: Metadata = { title: "Gemerkter Wein" };

export default function WishPage({ params }: PageProps<"/merkliste/[id]">) {
  return (
    <Suspense
      fallback={
        // Der weinrote Kopf ist schon so hoch wie mit der Flasche.
        <Page hero={<div className="h-52 short:h-40" />}>
          <Loading label="Der Wein wird geladen …" rows={8} />
        </Page>
      }
    >
      <WishDetail params={params} />
    </Suspense>
  );
}
