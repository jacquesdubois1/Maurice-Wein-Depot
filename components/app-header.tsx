import Image from "next/image";
import Link from "next/link";

import wordmark from "@/components/brand/wordmark.svg";
import { ChevronLeftIcon } from "@/components/icons";

export type Back = { href: string; label: string; name: string };

/**
 * Der weinrote Kopf: das Logo oder, auf der Seite eines Weins, der Weg zurück zur Liste.
 * Titel und Zahlen darunter gehören zur Seite (components/ui/page.tsx) und rollen weg.
 */
export function AppHeader({ back = null }: { back?: Back | null }) {
  return (
    // Im Querformat (short:) rollt die Kopfzeile mit dem Inhalt weg – der Platz ist knapp.
    <header className="sticky top-0 z-20 wine-field pt-[env(safe-area-inset-top)] select-none short:static">
      <div
        className={`mx-auto flex h-16 max-w-xl items-center px-safe-4 short:h-14 ${back ? "" : "justify-center"}`}
      >
        {back ? (
          // -ml-2 und px-2: Die Fläche zum Antippen ragt links hinaus.
          <Link
            href={back.href}
            aria-label={back.name}
            className="-ml-2 inline-flex min-h-12 items-center gap-1 rounded-xl px-2 text-lg font-medium transition-colors focus-visible:outline-white active:bg-white/15"
          >
            <ChevronLeftIcon className="size-6 shrink-0" />
            {back.label}
          </Link>
        ) : (
          <Link
            href="/"
            className="flex min-h-12 items-center rounded-xl px-2 focus-visible:outline-white"
          >
            <Image
              src={wordmark}
              alt="Maurice Wein-Depot – zum Keller"
              // Kein Vorladen: Auf den Seiten eines Weins steht hier der Weg zurück statt des Logos.
              loading="eager"
              fetchPriority="low"
              draggable={false}
              className="h-9 w-auto short:h-8"
            />
          </Link>
        )}
      </div>
    </header>
  );
}
