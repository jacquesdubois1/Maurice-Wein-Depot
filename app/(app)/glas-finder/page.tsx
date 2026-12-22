import type { Metadata } from "next";
import { Suspense } from "react";

import { GlassShelf } from "@/components/drawings/glass-shelf";
import { Finder } from "@/components/glass-finder/finder";
import { Card, PageTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/loading";
import { GlassName } from "@/components/wine/glass-name";
import { entriesByGlass } from "@/lib/glass-finder";

export const metadata: Metadata = { title: "Glas-Finder" };

/** Steht ein Wein nicht auf Riedels Liste, fragt eine Server Action die KI (höchstens 10 Sekunden). */
export const maxDuration = 30;

export default function GlasFinderPage() {
  return (
    <div>
      <PageTitle className="mb-1">Glas-Finder</PageTitle>
      <Suspense fallback={<Loading label="Glas-Finder wird geladen …" rows={2} />}>
        <Finder>
          <SixGlasses />
        </Finder>
      </Suspense>
    </div>
  );
}

/** Die sechs Gläser mit Riedels Einträgen; im Glas-Finder zugeklappt. */
function SixGlasses() {
  return (
    <>
      <p className="text-ink-muted">Welcher Wein laut Riedel in welches Glas der Serie Performance gehört</p>
      <div className="max-w-[26rem] py-2 short:max-w-[18rem]">
        <GlassShelf className="w-full" />
      </div>
      {entriesByGlass().map(({ glass, entries }) => (
        <Card key={glass}>
          <h2 className="text-xl font-medium">
            <GlassName glass={glass} series={false} />
          </h2>
          <p className="mt-2 text-pretty">{entries.join(" · ")}</p>
        </Card>
      ))}
    </>
  );
}
