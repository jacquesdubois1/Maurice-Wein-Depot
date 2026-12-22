import type { Metadata } from "next";
import { Suspense } from "react";

import { GlassShelf } from "@/components/drawings/glass-shelf";
import { Finder } from "@/components/glass-finder/finder";
import { Card, PageTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/loading";
import { GlassName } from "@/components/wine/glass-name";
import { entriesByGlass } from "@/lib/glass-finder";

export const metadata: Metadata = { title: "Glas-Finder" };

/** «Ähnlichstes Glas suchen» fragt die KI; sie bekommt höchstens 20 Sekunden. */
export const maxDuration = 30;

export default function GlasFinderPage() {
  return (
    <div className="space-y-5">
      <PageTitle>Glas-Finder</PageTitle>

      <Suspense fallback={<Loading label="Glas-Finder wird geladen …" rows={2} />}>
        <Finder />
      </Suspense>

      <section aria-labelledby="glaeser" className="space-y-3 pt-3">
        <h2 id="glaeser" className="font-serif text-2xl font-medium">
          Deine sechs Gläser
        </h2>
        <p className="text-ink-muted">Serie RIEDEL Performance – zum Nachschlagen, welcher Wein laut Riedel in welches Glas gehört</p>
        <div className="max-w-[26rem] py-2 short:max-w-[18rem]">
          <GlassShelf className="w-full" />
        </div>
        {entriesByGlass().map(({ glass, entries }) => (
          <Card key={glass}>
            <h3 className="text-xl font-medium">
              <GlassName glass={glass} series={false} />
            </h3>
            <p className="mt-2 text-pretty">{entries.join(" · ")}</p>
          </Card>
        ))}
      </section>
    </div>
  );
}
