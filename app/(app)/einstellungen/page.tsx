import type { Metadata } from "next";
import { Suspense } from "react";

import { DownloadIcon } from "@/components/icons";
import { InstallHint } from "@/components/settings/install-hint";
import { Locations, Rules } from "@/components/settings/settings-data";
import { TextSizeChoice } from "@/components/settings/text-size";
import { buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Loading } from "@/components/ui/loading";
import { Page } from "@/components/ui/page";
import { requireUser } from "@/lib/auth";

import { LogoutButton } from "./logout-button";

export const metadata: Metadata = { title: "Einstellungen" };

export default function EinstellungenPage() {
  return (
    <Page title="Einstellungen">
      <div className="space-y-5">
      {/* Zuoberst: Wem die Schrift zu klein ist, soll nicht danach suchen müssen. */}
      <Card>
        <CardTitle>Schriftgrösse</CardTitle>
        <TextSizeChoice />
      </Card>

      <Card>
        <CardTitle>Lagerorte</CardTitle>
        <Suspense fallback={<Loading label="Lagerorte werden geladen …" rows={3} />}>
          <Locations />
        </Suspense>
      </Card>

      <Card>
        <CardTitle>Glas-Regeln</CardTitle>
        <Suspense fallback={<Loading label="Glas-Regeln werden geladen …" />}>
          <Rules />
        </Suspense>
      </Card>

      <Card>
        <CardTitle>Daten sichern</CardTitle>
        <p>Als Tabelle für Excel oder Numbers – eine Zeile pro Wein</p>
        {/* Gewöhnliche Links: Der Browser lädt die Datei herunter (app/api/export). */}
        <div className="mt-4 space-y-3">
          <a href="/api/export/keller" download className={buttonClass("secondary", "w-full")}>
            <DownloadIcon className="size-6" />
            Keller herunterladen
          </a>
          <a href="/api/export/merkliste" download className={buttonClass("secondary", "w-full")}>
            <DownloadIcon className="size-6" />
            Merkliste herunterladen
          </a>
        </div>
      </Card>

      <InstallHint />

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
      </div>
    </Page>
  );
}

async function AccountEmail() {
  const user = await requireUser();
  return (
    // Die Adresse bricht nur um, wenn sie allein zu lang ist.
    <p className="flex min-h-12 items-center py-2 text-lg wrap-anywhere">{user.email ?? "unbekannt"}</p>
  );
}
