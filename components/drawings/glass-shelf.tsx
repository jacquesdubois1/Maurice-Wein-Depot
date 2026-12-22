import { GLASS_HEIGHT, GLASS_SHAPES } from "@/lib/glass-shapes";
import { GLASS_KEYS, type GlassKey } from "@/lib/glasses";

import { GlassOutline, POURED } from "./glass";
import { LINE, PAD } from "./line";

// Die sechs Gläser nebeneinander im Regal, jedes mit 1 dl des Weins, nach dem es
// benannt ist. Die Umrisse sind das Erkennungszeichen der App: Sie stehen überall
// dort, wo es um die Wahl des Glases geht, und sonst nirgends.
// Formen und Masse: lib/glass-shapes.ts.

/** Lücke zwischen zwei Gläsern in mm. */
const GAP = 24;

const PLACES = GLASS_KEYS.reduce<{ key: GlassKey; center: number; end: number }[]>(
  (places, key) => {
    const start = places.length ? places[places.length - 1].end + GAP : PAD;
    const width = GLASS_SHAPES[key].width;
    return [...places, { key, center: start + width / 2, end: start + width }];
  },
  [],
);
const WIDTH = PLACES[PLACES.length - 1].end + PAD;

export function GlassShelf({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox={`0 ${-PAD} ${WIDTH} ${GLASS_HEIGHT + 2 * PAD}`}
      role="img"
      aria-label="Deine sechs Gläser: Cabernet / Merlot, Pinot Noir, Syrah / Shiraz, Sauvignon Blanc, Riesling und Chardonnay"
      className={`h-auto overflow-visible text-ink ${className}`}
    >
      {/* Regalbrett */}
      <path d={`M0 ${GLASS_HEIGHT}H${WIDTH}`} {...LINE} />
      {PLACES.map(({ key, center }) => {
        return (
          <g key={key} transform={`translate(${center} 0)`}>
            <GlassOutline glass={key} color={POURED[key]} />
          </g>
        );
      })}
    </svg>
  );
}
