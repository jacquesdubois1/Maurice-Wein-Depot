import type { Metadata } from "next";

import { BuildNote } from "@/components/ui/build-note";
import { PageTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Merkliste" };

export default function MerklistePage() {
  return (
    <div className="space-y-5">
      <PageTitle>Merkliste</PageTitle>
      <EmptyState title="Noch kein Wein gemerkt">
        Hier merkst du dir Weine, die du im Restaurant oder bei Freunden
        entdeckst
      </EmptyState>
      <BuildNote phase={5} what="Die Merkliste" />
    </div>
  );
}
