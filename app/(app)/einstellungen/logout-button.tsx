"use client";

import { useEffect, useRef, useState, useTransition } from "react";

import { SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

import { signOut } from "./actions";

/** Abmelden mit Rückfrage, damit es nicht aus Versehen passiert. */
export function LogoutButton() {
  const [asking, setAsking] = useState(false);
  const [pending, startTransition] = useTransition();
  const question = useRef<HTMLDivElement>(null);
  const logoutButton = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  useEffect(() => {
    if (asking) {
      // Die Rückfrage klappt nach unten auf. Ohne Nachhelfen läge «Abbrechen»
      // teilweise hinter der Tab-Leiste (Abstand: scroll-padding in globals.css).
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      question.current?.focus({ preventScroll: true });
      question.current?.scrollIntoView({
        block: "nearest",
        behavior: calm ? "auto" : "smooth",
      });
    } else if (wasAsking.current) {
      logoutButton.current?.focus();
    }
    wasAsking.current = asking;
  }, [asking]);

  if (!asking) {
    return (
      <Button
        ref={logoutButton}
        variant="secondary"
        className="w-full"
        onClick={() => setAsking(true)}
      >
        Abmelden
      </Button>
    );
  }

  return (
    <div
      ref={question}
      tabIndex={-1}
      role="group"
      aria-labelledby="logout-question"
      className="space-y-3"
    >
      <p id="logout-question" className="font-medium">
        Wirklich abmelden? Danach brauchst du wieder E-Mail-Adresse und
        Passwort.
      </p>
      <Button
        variant="danger"
        className="w-full"
        disabled={pending}
        onClick={() => startTransition(() => signOut())}
      >
        {pending ? (
          <>
            <SpinnerIcon className="size-6" />
            Du wirst abgemeldet …
          </>
        ) : (
          "Ja, abmelden"
        )}
      </Button>
      <Button
        variant="secondary"
        className="w-full"
        disabled={pending}
        onClick={() => setAsking(false)}
      >
        Abbrechen
      </Button>
    </div>
  );
}
