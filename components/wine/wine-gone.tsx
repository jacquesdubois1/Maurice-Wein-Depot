import Link from "next/link";

import { buttonClass } from "@/components/ui/button";
import { Page } from "@/components/ui/page";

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
    <Page title="Diesen Wein gibt es nicht mehr">
      <p className="mb-6 text-ink-muted">Vielleicht wurde er auf dem anderen Gerät gelöscht</p>
      <Link href="/" className={buttonClass("primary", "w-full")}>
        Zum Keller
      </Link>
    </Page>
  );
}
