import Image from "next/image";
import Link from "next/link";

import wordmark from "@/components/brand/wordmark.svg";

/** Rotes Band mit dem Logo – neben dem aktiven Tab die einzige rote Stelle im Rahmen. */
export function AppHeader() {
  return (
    // Im Querformat (short:) rollt die Kopfzeile mit dem Inhalt weg – der Platz ist knapp.
    <header className="sticky top-0 z-20 bg-brand pt-[env(safe-area-inset-top)] select-none short:static">
      <div className="mx-auto flex h-16 max-w-xl items-center justify-center px-safe-4 short:h-14">
        <Link
          href="/"
          className="flex min-h-12 items-center rounded-xl px-2 focus-visible:outline-white"
        >
          <Image
            src={wordmark}
            alt="Maurice Wein-Depot – zum Keller"
            priority
            draggable={false}
            className="h-10 w-auto short:h-8"
          />
        </Link>
      </div>
    </header>
  );
}
