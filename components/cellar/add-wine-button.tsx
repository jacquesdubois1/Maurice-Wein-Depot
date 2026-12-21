import Link from "next/link";

import { PlusIcon } from "@/components/icons";

/**
 * Der Hauptknopf im Keller: «Wein erfassen», rund, unten rechts über der Tab-Leiste
 * (SPEC §8) und damit immer in Reichweite des Daumens. Mit Wort, nicht nur mit «+».
 * Auf breiten Bildschirmen bleibt er am Rand der Inhaltsspalte.
 */
export function AddWineButton() {
  return (
    // 5.5rem: Höhe der Tab-Leiste (72 px) plus 16 px Abstand. Im Querformat ist sie flacher.
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-10 short:bottom-[calc(env(safe-area-inset-bottom)+4.5rem)]">
      <div className="mx-auto flex max-w-xl justify-end px-safe-4">
        <Link
          href="/wein/neu"
          className="pointer-events-auto inline-flex min-h-16 select-none items-center gap-2 rounded-full bg-ink pr-6 pl-5 text-lg font-medium text-white shadow-float transition-[background-color,scale] active:bg-ink-soft motion-safe:active:scale-[0.98] focus-visible:outline-offset-4 short:min-h-14"
        >
          <PlusIcon className="size-6 shrink-0" />
          Wein erfassen
        </Link>
      </div>
    </div>
  );
}
