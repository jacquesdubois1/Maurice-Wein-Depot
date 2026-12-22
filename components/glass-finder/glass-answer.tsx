import { Glass } from "@/components/drawings/glass";
import { Card } from "@/components/ui/card";
import { GlassName } from "@/components/wine/glass-name";
import type { GlassKey, WineColor } from "@/lib/glasses";

/** Die Antwort des Glas-Finders: ein Glas, gross, mit Namen und Herkunft der Empfehlung (SPEC §7). */
export function GlassAnswer({
  glass,
  color,
  line,
  reason,
}: {
  glass: GlassKey;
  /** Farbe des Weins, um den es geht; `null`: der Wein, nach dem das Glas benannt ist */
  color: WineColor | null;
  line: string;
  reason: string | null;
}) {
  return (
    <Card>
      <div className="flex justify-center pt-1 pb-4">
        <Glass glass={glass} color={color} className="h-60 short:h-40" />
      </div>
      <h2 className="text-2xl font-medium">
        <GlassName glass={glass} />
      </h2>
      <p className="mt-1 text-ink-muted">{line}</p>
      {reason ? <p className="mt-1">{reason}</p> : null}
    </Card>
  );
}
