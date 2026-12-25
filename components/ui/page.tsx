import type { ReactNode } from "react";

/**
 * Aufbau jeder Seite im App-Rahmen: Titel im weinroten Kopf, darunter das weisse Blatt mit
 * runden Ecken, das über den Kopf ragt.
 *
 * `line` ist die Zeile unter dem Titel (z. B. «54 Flaschen»); beim Laden mit `true` nur
 * freigehalten, damit nichts springt. `hero` steht anstelle des Titels: das Bild des Weins.
 */
export function Page({
  title,
  line,
  hero,
  children,
}: {
  title?: string;
  line?: ReactNode;
  hero?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      {/* data-frame: Hier ist Weinrot der Rahmen der App, nicht Bedienung (tools/browser-checks/lib.mjs). */}
      <div data-frame className="wine-field select-none">
        <div className="mx-auto max-w-xl px-safe-4 pb-11 short:pb-9">
          {title ? <h1 className="text-3xl font-bold">{title}</h1> : null}
          {line ? <div className="min-h-7">{line === true ? null : line}</div> : null}
          {hero}
        </div>
      </div>
      <div className="relative -mt-7 flex-1 rounded-t-[1.75rem] bg-paper">
        <div className="mx-auto max-w-xl px-safe-4 pt-5 pb-[calc(env(safe-area-inset-bottom)+7rem)] short:pt-4 short:pb-[calc(env(safe-area-inset-bottom)+5.5rem)]">
          {children}
        </div>
      </div>
    </div>
  );
}
