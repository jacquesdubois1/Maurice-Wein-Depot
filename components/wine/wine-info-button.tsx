"use client";

import { unstable_rethrow } from "next/navigation";
import { useLayoutEffect, useState, useTransition } from "react";

import { generateWishInfo } from "@/app/(app)/merkliste/actions";
import { generateWineInfo } from "@/app/(app)/wein/actions";
import { SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Confirm } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/notice";
import { WINE_MESSAGES } from "@/lib/wine-errors";

/**
 * «Wein-Info ergänzen» (SPEC §6): Die KI schreibt ohne Bild eine Einschätzung zum Wein.
 * Gibt es schon eine, heisst der Knopf «Neu erzeugen» und fragt vor dem Überschreiben.
 * Jeder Aufruf zählt zum Tageslimit.
 */
export function WineInfoButton({
  id,
  kind,
  hasInfo,
  edited,
}: {
  id: string;
  /** Wein im Keller oder gemerkter Wein */
  kind: "wine" | "wish";
  hasInfo: boolean;
  /** Die jetzige Wein-Info wurde von Hand geändert */
  edited: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Wer die Seite verlässt und zurückkommt, findet keine alte Meldung vor.
  useLayoutEffect(() => () => setError(null), []);

  function generate() {
    if (pending) return;
    if (!navigator.onLine) {
      setError(WINE_MESSAGES.unreachable);
      return;
    }
    setError(null);
    startTransition(async () => {
      let message: string | null = null;
      try {
        const result = kind === "wish" ? await generateWishInfo(id) : await generateWineInfo(id);
        if (!result.ok) message = result.message;
      } catch (thrown) {
        unstable_rethrow(thrown);
        message = WINE_MESSAGES.unreachable;
      }
      startTransition(() => setError(message));
    });
  }

  const waiting = "Die Wein-Info wird geschrieben …";

  return (
    <div className="space-y-3">
      {error ? <Notice tone="error">{error}</Notice> : null}
      {hasInfo ? (
        <Confirm
          label="Neu erzeugen"
          variant="secondary"
          question={
            edited
              ? "Wein-Info neu erzeugen? Die jetzige wird überschrieben, auch was du von Hand geändert hast."
              : "Wein-Info neu erzeugen? Die jetzige wird überschrieben."
          }
          confirmLabel="Ja, neu erzeugen"
          pending={pending}
          pendingLabel={waiting}
          onConfirm={generate}
        />
      ) : (
        <Button variant="secondary" className="w-full" disabled={pending} onClick={generate}>
          {pending ? (
            <>
              <SpinnerIcon className="size-6" />
              {waiting}
            </>
          ) : (
            "Wein-Info ergänzen"
          )}
        </Button>
      )}
    </div>
  );
}
