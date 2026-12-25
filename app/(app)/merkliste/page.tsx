import type { Metadata } from "next";
import { Suspense } from "react";

import { AddButton } from "@/components/cellar/add-wine-button";
import { PageTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/loading";
import { Wishlist } from "@/components/wishlist/wishlist";

export const metadata: Metadata = { title: "Merkliste" };

export default function MerklistePage() {
  return (
    // pb-16: Die letzte Karte lässt sich am Knopf «Wein merken» vorbei nach oben rollen.
    <div className="group pb-16">
      <PageTitle className="mb-1">Merkliste</PageTitle>
      <Suspense fallback={<Loading label="Die Merkliste wird geladen …" rows={4} />}>
        <Wishlist />
      </Suspense>
      {/* Solange «In den Keller» offen ist, gehört der eine rote Knopf dem Formular. */}
      <div className="group-has-[[data-move-form]]:hidden">
        <AddButton href="/merkliste/neu">Wein merken</AddButton>
      </div>
    </div>
  );
}
