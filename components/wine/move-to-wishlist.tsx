"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";

import { moveWineToWishlist } from "@/app/(app)/merkliste/actions";
import { Confirm } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/notice";
import { WINE_MESSAGES } from "@/lib/wine-errors";

/** «Auf die Merkliste» mit Rückfrage. Danach steht der gemerkte Wein da. */
export function MoveToWishlist({ wineId, name }: { wineId: string; name: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function move() {
    if (!navigator.onLine) {
      setError(WINE_MESSAGES.unreachable);
      return;
    }
    setError(null);
    startTransition(async () => {
      let message: string;
      try {
        // Bei Erfolg leitet die Aktion zum gemerkten Wein um und kommt nicht zurück.
        const result = await moveWineToWishlist(wineId);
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
        label="Auf die Merkliste"
        variant="secondary"
        question={`«${name}» zurück auf die Merkliste? Er steht dann unter «Noch kaufen» und ist mitsamt Bestand nicht mehr im Keller.`}
        confirmLabel="Ja, auf die Merkliste"
        pending={pending}
        pendingLabel="Wird verschoben …"
        onConfirm={move}
      />
    </div>
  );
}
