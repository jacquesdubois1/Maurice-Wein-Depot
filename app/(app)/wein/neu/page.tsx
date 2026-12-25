import type { Metadata } from "next";
import { Suspense } from "react";

import { Loading } from "@/components/ui/loading";
import { Page } from "@/components/ui/page";
import { NewWine } from "@/components/wine/new-wine";

// Zeit für die Server Actions dieser Seite: Speichern kann die KI nach dem Glas fragen (höchstens 10 Sekunden).
export const maxDuration = 30;

export const metadata: Metadata = { title: "Wein erfassen" };

export default function NewWinePage({ searchParams }: PageProps<"/wein/neu">) {
  return (
    <Page title="Wein erfassen" line="Kommt in deinen Keller">
      <Suspense fallback={<Loading label="Das Formular wird geladen …" rows={8} />}>
        <NewWine searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}
