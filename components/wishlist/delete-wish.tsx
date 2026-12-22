"use client";

import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";

import { deleteWish } from "@/app/(app)/merkliste/actions";
import { Confirm } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/notice";
import { WINE_MESSAGES } from "@/lib/wine-errors";

/** «Von der Merkliste entfernen» mit Rückfrage. Danach geht es zurück zur Merkliste. */
export function DeleteWish({ wishId, name }: { wishId: string; name: string }) {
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
        // Bei Erfolg leitet die Aktion zur Merkliste um und kommt nicht zurück.
        const result = await deleteWish(wishId);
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
        label="Von der Merkliste entfernen"
        question={`«${name}» von der Merkliste entfernen? Das lässt sich nicht rückgängig machen.`}
        confirmLabel="Ja, entfernen"
        pending={pending}
        pendingLabel="Wird entfernt …"
        onConfirm={remove}
      />
    </div>
  );
}
