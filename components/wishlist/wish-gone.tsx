import Link from "next/link";

import { buttonClass } from "@/components/ui/button";
import { Page } from "@/components/ui/page";

/**
 * Den gemerkten Wein gibt es für dieses Konto nicht (mehr). Gewöhnliche Ansicht statt
 * notFound() – siehe components/wine/wine-gone.tsx.
 */
export function WishGone() {
  return (
    <Page title="Diesen Wein gibt es auf der Merkliste nicht mehr">
      <p className="mb-6 text-ink-muted">Vielleicht wurde er auf dem anderen Gerät entfernt</p>
      <Link href="/merkliste" className={buttonClass("primary", "w-full")}>
        Zur Merkliste
      </Link>
    </Page>
  );
}
