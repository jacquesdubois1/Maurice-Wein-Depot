import type { Metadata } from "next";
import { Suspense } from "react";

import { Loading } from "@/components/ui/loading";
import { Page } from "@/components/ui/page";
import { Wishlist } from "@/components/wishlist/wishlist";

export const metadata: Metadata = { title: "Merkliste" };

export default function MerklistePage() {
  return (
    // Der Titel steht schon da, während die Weine laden; danach zeigt ihn die Liste selbst.
    <Suspense
      fallback={
        <Page title="Merkliste" line>
          <Loading label="Die Merkliste wird geladen …" rows={4} />
        </Page>
      }
    >
      <Wishlist />
    </Suspense>
  );
}
