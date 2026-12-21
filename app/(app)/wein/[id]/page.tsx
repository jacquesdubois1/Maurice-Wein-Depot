import type { Metadata } from "next";
import { Suspense } from "react";

import { BackLink } from "@/components/ui/back-link";
import { Loading } from "@/components/ui/loading";
import { WineDetail } from "@/components/wine/wine-detail";

export const metadata: Metadata = { title: "Wein" };

export default function WinePage({ params }: PageProps<"/wein/[id]">) {
  return (
    // Der Weg zurück steht schon da, während der Wein lädt; danach zeigt ihn der Wein selbst.
    <Suspense
      fallback={
        <>
          <BackLink href="/">Zum Keller</BackLink>
          <Loading label="Der Wein wird geladen …" rows={8} />
        </>
      }
    >
      <WineDetail params={params} />
    </Suspense>
  );
}
