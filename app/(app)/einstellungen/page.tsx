import type { Metadata } from "next";
import { Suspense } from "react";

import { LocationList } from "@/components/location-list";
import { BuildNote } from "@/components/ui/build-note";
import { Card, CardTitle, PageTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/loading";
import { requireUser } from "@/lib/auth";

import { LogoutButton } from "./logout-button";

export const metadata: Metadata = { title: "Einstellungen" };

export default function EinstellungenPage() {
  return (
    <div className="space-y-5">
      <PageTitle>Einstellungen</PageTitle>

      <Card>
        <CardTitle>Lagerorte</CardTitle>
        <Suspense
          fallback={<Loading label="Lagerorte werden geladen …" rows={2} />}
        >
          <LocationList />
        </Suspense>
      </Card>

      <Card>
        <CardTitle>Konto</CardTitle>
        {/* Der Abstand zum Knopf steht aussen, damit beim Laden nichts springt. */}
        <div className="mb-2">
          <Suspense fallback={<Loading />}>
            <AccountEmail />
          </Suspense>
        </div>
        <LogoutButton />
      </Card>

      <BuildNote
        phase={6}
        plural
        what="Lagerorte verwalten, Glas-Regeln und der CSV-Export"
      />
    </div>
  );
}

async function AccountEmail() {
  const user = await requireUser();
  return (
    // Gleiche Zeile wie ein Lagerort. Die Adresse bricht nur um, wenn sie allein zu lang ist.
    <p className="flex min-h-12 items-center py-2 text-lg wrap-anywhere">
      {user.email ?? "unbekannt"}
    </p>
  );
}
