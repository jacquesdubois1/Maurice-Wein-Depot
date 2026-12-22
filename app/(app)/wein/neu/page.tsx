import type { Metadata } from "next";
import { Suspense } from "react";

import { PageTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/loading";
import { NewWine } from "@/components/wine/new-wine";

// Zeit für die Server Actions dieser Seite: Speichern kann die KI nach dem Glas fragen (höchstens 10 Sekunden).
export const maxDuration = 30;

export const metadata: Metadata = { title: "Wein erfassen" };

export default function NewWinePage({ searchParams }: PageProps<"/wein/neu">) {
  return (
    <div>
      <PageTitle>Wein erfassen</PageTitle>
      <Suspense fallback={<Loading label="Das Formular wird geladen …" rows={8} />}>
        <NewWine searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
