"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";

import { deleteWine } from "@/app/(app)/wein/actions";
import { Confirm } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/notice";
import { WINE_MESSAGES } from "@/lib/wine-errors";

/** «Wein löschen» mit Rückfrage. Danach geht es zurück in den Keller. */
export function DeleteWine({ wineId, name }: { wineId: string; name: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function remove() {
    if (!navigator.onLine) {
      setError(WINE_MESSAGES.unreachable);
      return;
    }
    setError(null);
    startTransition(async () => {
      let message: string;
      try {
        // Bei Erfolg leitet die Aktion in den Keller um und kommt nicht zurück.
        const result = await deleteWine(wineId);
        if (result.ok) return;
        message = result.message;
      } catch (thrown) {
        unstable_rethrow(thrown);
        message = WINE_MESSAGES.unreachable;
      }
      startTransition(() => setError(message));
    });
  }

  return (
    <div className="space-y-3">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Confirm
        label="Wein löschen"
        question={`«${name}» mit allen Angaben und dem Bestand löschen? Das lässt sich nicht rückgängig machen.`}
        confirmLabel="Ja, löschen"
        pending={pending}
        pendingLabel="Wird gelöscht …"
        onConfirm={remove}
      />
    </div>
  );
}
