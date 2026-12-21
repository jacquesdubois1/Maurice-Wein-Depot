import type { Metadata } from "next";
import { Suspense } from "react";

import { FirstBottle } from "@/components/drawings/first-bottle";
import { LocationList } from "@/components/location-list";
import { BuildNote } from "@/components/ui/build-note";
import { Card, CardTitle, PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Loading } from "@/components/ui/loading";

export const metadata: Metadata = { title: "Keller" };

export default function KellerPage() {
  return (
    <div className="space-y-5">
      <PageTitle>Keller</PageTitle>

      <EmptyState
        title="Noch keine Flasche im Keller"
        visual={<FirstBottle className="w-full" />}
      >
        Sobald du den ersten Wein erfasst, liegt er hier
      </EmptyState>

      <Card>
        <CardTitle>Lagerorte</CardTitle>
        <Suspense
          fallback={<Loading label="Lagerorte werden geladen …" rows={2} />}
        >
          <LocationList />
        </Suspense>
      </Card>

      <BuildNote phase={3} what="Das Erfassen von Weinen" />
    </div>
  );
}
