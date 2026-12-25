import type { Metadata } from "next";
import { Suspense } from "react";

import { Loading } from "@/components/ui/loading";
import { Page } from "@/components/ui/page";
import { EditWine } from "@/components/wine/edit-wine";

// Zeit für die Server Actions dieser Seite: Speichern kann die KI nach dem Glas fragen (höchstens 10 Sekunden).
export const maxDuration = 30;

export const metadata: Metadata = { title: "Wein bearbeiten" };

export default function EditWinePage({ params }: PageProps<"/wein/[id]/bearbeiten">) {
  return (
    // Der Titel steht schon da, während der Wein lädt; danach zeigt ihn das Formular selbst.
    <Suspense
      fallback={
        <Page title="Wein bearbeiten">
          <Loading label="Der Wein wird geladen …" rows={8} />
        </Page>
      }
    >
      <EditWine params={params} />
    </Suspense>
  );
}
