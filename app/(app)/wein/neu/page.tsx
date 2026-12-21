import type { Metadata } from "next";
import { Suspense } from "react";

import { PageTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/loading";
import { NewWine } from "@/components/wine/new-wine";

export const metadata: Metadata = { title: "Wein erfassen" };

export default function NewWinePage() {
  return (
    <div>
      <PageTitle>Wein erfassen</PageTitle>
      <Suspense fallback={<Loading label="Das Formular wird geladen …" rows={8} />}>
        <NewWine />
      </Suspense>
    </div>
  );
}
