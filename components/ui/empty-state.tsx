import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";

/**
 * Leerer Zustand: eine Zeile, die sagt, was fehlt, und eine, die sagt, wie es
 * sich füllt. Linksbündig wie der Rest. Ein Bild nur, wenn es etwas zeigt –
 * eine Zeichnung aus components/drawings/, so breit wie die Karte.
 */
export function EmptyState({
  title,
  children,
  visual,
}: {
  title: string;
  children: ReactNode;
  visual?: ReactNode;
}) {
  return (
    <Card>
      {/* Im Querformat kleiner, damit die Zeichnung nicht die halbe Höhe füllt. */}
      {visual ? (
        <div className="mb-5 max-w-[26rem] short:max-w-[18rem]">{visual}</div>
      ) : null}
      <h2 className="text-lg font-medium">{title}</h2>
      <p className="mt-1 text-ink-muted">{children}</p>
    </Card>
  );
}
