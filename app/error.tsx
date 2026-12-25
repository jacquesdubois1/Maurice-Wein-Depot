"use client";

import { AppHeader } from "@/components/app-header";
import { ErrorView } from "@/components/error-view";

// Fängt Fehler ausserhalb des App-Rahmens ab (z. B. auf der Login-Seite).
// Der weinrote Kopf steht auch hier oben, damit die Seite als Teil der App erkennbar bleibt.
export default function ErrorPage(props: { error: unknown; retry: () => void }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="flex flex-1 flex-col justify-center px-safe-5">
        <ErrorView {...props} />
      </main>
    </div>
  );
}
