"use client";

import { useTransition } from "react";

import { Confirm } from "@/components/ui/confirm";

import { signOut } from "./actions";

/** Abmelden mit Rückfrage, damit es nicht aus Versehen passiert. */
export function LogoutButton() {
  const [pending, startTransition] = useTransition();

  return (
    <Confirm
      label="Abmelden"
      variant="secondary"
      question="Wirklich abmelden? Danach brauchst du wieder E-Mail-Adresse und Passwort."
      confirmLabel="Ja, abmelden"
      pending={pending}
      pendingLabel="Du wirst abgemeldet …"
      onConfirm={() => startTransition(() => signOut())}
    />
  );
}
