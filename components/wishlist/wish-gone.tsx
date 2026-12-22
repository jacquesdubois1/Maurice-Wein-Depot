import Link from "next/link";

import { buttonClass } from "@/components/ui/button";

/**
 * Den gemerkten Wein gibt es für dieses Konto nicht (mehr). Gewöhnliche Ansicht statt
 * notFound() – siehe components/wine/wine-gone.tsx.
 */
export function WishGone() {
  return (
    <div className="mx-auto max-w-md py-10">
      <h1 className="font-serif text-3xl font-medium">Diesen Wein gibt es auf der Merkliste nicht mehr</h1>
      <p className="mt-2 mb-6 text-ink-muted">Vielleicht wurde er auf dem anderen Gerät entfernt</p>
      <Link href="/merkliste" className={buttonClass("primary", "w-full")}>
        Zur Merkliste
      </Link>
    </div>
  );
}
