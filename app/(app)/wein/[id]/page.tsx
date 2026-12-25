import type { Metadata } from "next";
import { Suspense } from "react";

import { Loading } from "@/components/ui/loading";
import { Page } from "@/components/ui/page";
import { WineDetail } from "@/components/wine/wine-detail";

// Zeit für die Server Actions dieser Seite: «Wein-Info ergänzen» fragt die KI (höchstens 20 Sekunden).
export const maxDuration = 30;

export const metadata: Metadata = { title: "Wein" };

export default function WinePage({ params }: PageProps<"/wein/[id]">) {
  return (
    <Suspense
      fallback={
        // Der weinrote Kopf ist schon so hoch wie mit der Flasche.
        <Page hero={<div className="h-52 short:h-40" />}>
          <Loading label="Der Wein wird geladen …" rows={8} />
        </Page>
      }
    >
      <WineDetail params={params} />
    </Suspense>
  );
}
