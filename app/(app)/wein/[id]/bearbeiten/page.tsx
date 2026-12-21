import type { Metadata } from "next";
import { Suspense } from "react";

import { PageTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/loading";
import { EditWine } from "@/components/wine/edit-wine";

export const metadata: Metadata = { title: "Wein bearbeiten" };

export default function EditWinePage({ params }: PageProps<"/wein/[id]/bearbeiten">) {
  return (
    // Der Titel steht schon da, während der Wein lädt; danach zeigt ihn das Formular selbst.
    <Suspense
      fallback={
        <>
          <PageTitle>Wein bearbeiten</PageTitle>
          <Loading label="Der Wein wird geladen …" rows={8} />
        </>
      }
    >
      <EditWine params={params} />
    </Suspense>
  );
}
