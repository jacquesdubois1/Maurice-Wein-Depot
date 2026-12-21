import Link from "next/link";

import { buttonClass } from "@/components/ui/button";

/**
 * Den Wein gibt es für dieses Konto nicht (mehr) – gelöscht auf dem anderen Gerät oder
 * eine Adresse, die nicht stimmt. Steht anstelle der Seite des Weins; Kopfzeile und
 * Tab-Leiste bleiben.
 *
 * Bewusst eine gewöhnliche Ansicht und kein notFound(): Die Seite wird gestreamt, und
 * ein Abbruch mitten im Laden meldet im Browser jedes Mal einen Fehler.
 */
export function WineGone() {
  return (
    <div className="mx-auto max-w-md py-10">
      <h1 className="font-serif text-3xl font-medium">Diesen Wein gibt es nicht mehr</h1>
      <p className="mt-2 mb-6 text-ink-muted">Vielleicht wurde er auf dem anderen Gerät gelöscht</p>
      <Link href="/" className={buttonClass("primary", "w-full")}>
        Zum Keller
      </Link>
    </div>
  );
}
