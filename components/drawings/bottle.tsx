import type { WineColor } from "@/lib/glasses";

import { BOTTLE, BOTTLE_LENGTH, BOTTLE_RADIUS, CAPSULE, LABEL } from "./bottle-shape";
import { LINE, PAD } from "./line";

// Die Flasche eines Weins, stehend. Solange es kein Foto des Etiketts gibt, steht sie
// an dessen Stelle: dieselbe Flasche wie im leeren Keller, das Etikett noch weiss.
// Die Kapsel trägt die Farbe des Weins – die einzige Farbfläche der Zeichnung.

const CAPSULE_COLOR: Record<WineColor, string> = {
  rot: "fill-wine-rot",
  weiss: "fill-wine-weiss",
  rose: "fill-wine-rose",
};

/**
 * `label` sagt Bedienungshilfen, was die Farbe zeigt (z. B. «Rotwein»). Die Grösse
 * kommt über `className` (Höhe setzen, die Breite folgt).
 */
export function Bottle({
  color,
  label,
  className = "",
}: {
  /** `null`: Farbe unbekannt (Merkliste) – die Kapsel bleibt ohne Farbe */
  color: WineColor | null;
  label: string;
  className?: string;
}) {
  const width = 2 * BOTTLE_RADIUS + 2 * PAD;
  const height = BOTTLE_LENGTH + 2 * PAD;
  return (
    <svg
      viewBox={`${-BOTTLE_RADIUS - PAD} ${-BOTTLE_LENGTH - PAD} ${width} ${height}`}
      role="img"
      aria-label={label}
      className={`w-auto shrink-0 overflow-visible text-ink ${className}`}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {/* Die Flasche ist liegend gezeichnet und wird aufgestellt: Boden unten, Mündung oben. */}
      <g transform="rotate(-90)">
        <path d={BOTTLE} {...LINE} />
        <rect {...LABEL} {...LINE} className="fill-surface" />
        <path d={CAPSULE} {...LINE} className={color ? CAPSULE_COLOR[color] : "fill-surface"} />
      </g>
      {/* Regalbrett, auf dem sie steht */}
      <path d={`M${-BOTTLE_RADIUS - PAD} 0H${BOTTLE_RADIUS + PAD}`} {...LINE} />
    </svg>
  );
}
