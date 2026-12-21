"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import { useOnline } from "@/lib/use-online";

/** Fehleranzeige in Klartext mit einem einzigen Knopf: «Nochmals versuchen». */
export function ErrorView({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const offline = !useOnline();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-md py-10">
      <h1 className="font-serif text-3xl font-medium">
        {offline ? "Keine Verbindung" : "Das hat nicht geklappt"}
      </h1>
      <p className="mt-2 mb-6 text-ink-muted">
        {offline
          ? "Dein Handy ist gerade nicht mit dem Internet verbunden. Bitte prüfe WLAN oder mobile Daten."
          : "Die Seite konnte gerade nicht geladen werden. Meist hilft es, es nochmals zu versuchen."}
      </p>
      <Button className="w-full" onClick={() => retry()}>
        Nochmals versuchen
      </Button>
    </div>
  );
}
