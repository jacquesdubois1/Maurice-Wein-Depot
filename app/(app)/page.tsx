import type { Metadata } from "next";
import { Suspense } from "react";

import { AddWineButton } from "@/components/cellar/add-wine-button";
import { Cellar } from "@/components/cellar/cellar";
import { PageTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/loading";

export const metadata: Metadata = { title: "Keller" };

export default function KellerPage() {
  return (
    // pb-16: Die letzte Karte lässt sich am Knopf «Wein erfassen» vorbei nach oben rollen.
    <div className="group pb-16">
      {/* Eng am Titel: Darunter steht die Zahl der Flaschen. */}
      <PageTitle className="mb-1">Keller</PageTitle>
      <Suspense fallback={<Loading label="Der Keller wird geladen …" rows={4} />}>
        <Cellar />
      </Suspense>
      <AddWineButton />
    </div>
  );
}
