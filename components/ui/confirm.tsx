"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type SyntheticEvent,
} from "react";

import { SpinnerIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";

/**
 * So lange nach dem Aufklappen zählt ein Tipp auf «Ja, …» oder «Abbrechen» nicht.
 * Die Rückfrage klappt dort auf, wo eben noch der Knopf war, und rollt ins Bild: Dabei
 * kann «Ja, …» genau unter den Finger geraten (nachgemessen: nach rund 0.1 s). Wer
 * doppelt tippt, hätte sonst gelöscht, ohne die Frage gesehen zu haben.
 */
const ANSWER_AFTER_MS = 800;

/**
 * Knopf mit Rückfrage: Erst der Knopf, nach dem Antippen an derselben Stelle die Frage
 * mit «Ja, …» und «Abbrechen». Für alles, was sich nicht zurücknehmen lässt (löschen,
 * Eingaben verwerfen). Ohne `ask` wird sofort ausgeführt – für den Fall, dass es nichts
 * zu verlieren gibt.
 */
export function Confirm({
  label,
  variant = "danger",
  question,
  confirmLabel,
  cancelLabel = "Abbrechen",
  pending = false,
  pendingLabel = "Einen Moment …",
  ask = true,
  disabled = false,
  onConfirm,
}: {
  label: string;
  variant?: "secondary" | "danger";
  question: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  pending?: boolean;
  pendingLabel?: string;
  ask?: boolean;
  disabled?: boolean;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const group = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);
  const askedAt = useRef(0);
  const id = useId();

  /** Gehört dieser Tipp noch zum Antippen des Knopfs (Doppeltipp)? */
  const tooSoon = (event: SyntheticEvent) => event.timeStamp - askedAt.current < ANSWER_AFTER_MS;

  useEffect(() => {
    if (asking) {
      // Die Rückfrage klappt nach unten auf und läge sonst teils hinter der Tab-Leiste
      // (Abstand: scroll-padding in globals.css).
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      group.current?.focus({ preventScroll: true });
      group.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
    } else if (wasAsking.current) {
      trigger.current?.focus();
    }
    wasAsking.current = asking;
  }, [asking]);

  // Wer die Seite verlässt und zurückkommt, findet keine offene Rückfrage vor.
  useLayoutEffect(() => () => setAsking(false), []);

  if (!asking) {
    return (
      <Button
        ref={trigger}
        variant={variant}
        className="w-full"
        disabled={disabled || pending}
        onClick={(event) => {
          if (!ask) return onConfirm();
          askedAt.current = event.timeStamp;
          setAsking(true);
        }}
      >
        {pending ? (
          <>
            <SpinnerIcon className="size-6" />
            {pendingLabel}
          </>
        ) : (
          label
        )}
      </Button>
    );
  }

  return (
    <div ref={group} tabIndex={-1} role="group" aria-labelledby={id} className="space-y-3">
      <p id={id} className="font-medium">
        {question}
      </p>
      <Button
        variant="danger"
        className="w-full"
        disabled={pending}
        onClick={(event) => {
          if (!tooSoon(event)) onConfirm();
        }}
      >
        {pending ? (
          <>
            <SpinnerIcon className="size-6" />
            {pendingLabel}
          </>
        ) : (
          confirmLabel
        )}
      </Button>
      <Button
        variant="secondary"
        className="w-full"
        disabled={pending}
        onClick={(event) => {
          if (!tooSoon(event)) setAsking(false);
        }}
      >
        {cancelLabel}
      </Button>
    </div>
  );
}
