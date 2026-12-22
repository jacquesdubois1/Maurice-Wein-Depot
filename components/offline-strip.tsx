"use client";

import { AlertIcon } from "@/components/icons";
import { useOnline } from "@/lib/use-online";

/**
 * Hinweis unter dem roten Band, solange das Handy keine Verbindung hat. Ohne Verbindung
 * lässt sich nichts laden und nichts speichern – das soll man sehen, bevor man tippt.
 */
export function OfflineStrip() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="bg-ink text-white">
      <p className="mx-auto flex max-w-xl items-center gap-3 px-safe-4 py-3 font-medium">
        <AlertIcon className="size-6 shrink-0" />
        Keine Verbindung zum Internet
      </p>
    </div>
  );
}
