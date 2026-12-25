import type { Metadata } from "next";
import { Suspense } from "react";

import { Cellar } from "@/components/cellar/cellar";
import { Loading } from "@/components/ui/loading";
import { Page } from "@/components/ui/page";

export const metadata: Metadata = { title: "Keller" };

export default function KellerPage() {
  return (
    // Der Titel steht schon da, während die Weine laden; danach zeigt ihn die Liste selbst.
    <Suspense
      fallback={
        <Page title="Keller" line>
          <Loading label="Der Keller wird geladen …" rows={4} />
        </Page>
      }
    >
      <Cellar />
    </Suspense>
  );
}
