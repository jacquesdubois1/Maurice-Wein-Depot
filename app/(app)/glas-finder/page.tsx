import type { Metadata } from "next";

import { GlassShelf } from "@/components/drawings/glass-shelf";
import { BuildNote } from "@/components/ui/build-note";
import { PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Glas-Finder" };

export default function GlasFinderPage() {
  return (
    <div className="space-y-5">
      <PageTitle>Glas-Finder</PageTitle>
      <EmptyState
        title="Welches Glas passt?"
        visual={<GlassShelf className="w-full" />}
      >
        Hier findest du zu jedem Wein das passende deiner sechs Riedel-Gläser
      </EmptyState>
      <BuildNote phase={6} what="Der Glas-Finder" />
    </div>
  );
}
