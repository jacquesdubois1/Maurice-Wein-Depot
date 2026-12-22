import Link from "next/link";

import { PlusIcon } from "@/components/icons";

/**
 * Der Hauptknopf einer Liste, rund, unten rechts über der Tab-Leiste (SPEC §8) und damit
 * immer in Reichweite des Daumens: «Wein erfassen» im Keller, «Wein merken» auf der
 * Merkliste. Mit Wort, nicht nur mit «+». Auf breiten Bildschirmen bleibt er am Rand der
 * Inhaltsspalte. Solange auf der Seite ein Bereich aufgeklappt ist (die Filter im Keller),
 * tritt er zur Seite: Er läge sonst über den Feldern. Die Seite trägt dafür `group`.
 */
export function AddButton({ href, children }: { href: string; children: string }) {
  return (
    // 5.5rem: Höhe der Tab-Leiste (72 px) plus 16 px Abstand. Im Querformat ist sie flacher.
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-10 group-has-[button[aria-expanded=true]]:hidden short:bottom-[calc(env(safe-area-inset-bottom)+4.5rem)]">
      <div className="mx-auto flex max-w-xl justify-end px-safe-4">
        <Link
          href={href}
          className="pointer-events-auto inline-flex min-h-14 select-none items-center gap-2 rounded-full bg-ink pr-6 pl-5 text-lg font-medium text-white shadow-float transition-[background-color,scale] active:bg-ink-soft motion-safe:active:scale-[0.98] focus-visible:outline-offset-4"
        >
          <PlusIcon className="size-6 shrink-0" />
          {children}
        </Link>
      </div>
    </div>
  );
}

export function AddWineButton() {
  return <AddButton href="/wein/neu">Wein erfassen</AddButton>;
}
