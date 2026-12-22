import { GLASS_NAMES, GLASS_SHORT_NAMES, type GlassKey } from "@/lib/glasses";

/**
 * Voller Name eines Glases, z. B. «RIEDEL Performance Syrah / Shiraz», auf zwei Zeilen:
 * Die Serie ist bei allen sechs Gläsern dieselbe und steht klein darüber, das Glas selbst
 * ist die Hauptzeile. So unterscheidet das erste Wort, das man liest. Vorgelesen wird der
 * Name weiterhin am Stück. Die Hauptzeile bricht nie vor dem Schrägstrich um.
 * `series={false}` lässt die Serie weg – für die Liste der sechs Gläser, über der sie schon steht.
 */
export function GlassName({ glass, series = true }: { glass: GlassKey; series?: boolean }) {
  const full = GLASS_NAMES[glass];
  const short = GLASS_SHORT_NAMES[glass];
  if (!series) return <span className="whitespace-nowrap">{short}</span>;
  if (!full.endsWith(short)) return full;
  return (
    <>
      <span className="block text-base font-normal text-ink-muted">{full.slice(0, -short.length)}</span>
      <span className="whitespace-nowrap">{short}</span>
    </>
  );
}
