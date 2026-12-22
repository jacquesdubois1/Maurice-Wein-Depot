import { GLASS_HEIGHT, GLASS_SHAPES } from "@/lib/glass-shapes";
import { GLASS_SHORT_NAMES, type GlassKey, type WineColor } from "@/lib/glasses";

import { LINE, PAD } from "./line";

// Ein einzelnes Glas, eingeschenkt mit 1 dl. Formen und Masse: lib/glass-shapes.ts.

/** Der Wein, nach dem das Glas benannt ist. */
export const POURED: Record<GlassKey, WineColor> = {
  cabernet_merlot: "rot",
  pinot_noir: "rot",
  syrah_shiraz: "rot",
  sauvignon_blanc: "weiss",
  riesling: "weiss",
  chardonnay: "weiss",
};

export const WINE_FILL: Record<WineColor, string> = {
  rot: "fill-wine-rot",
  weiss: "fill-wine-weiss",
  rose: "fill-wine-rose",
};

/** Umriss mit Wein, Mitte bei x = 0, Fuss auf y = GLASS_HEIGHT. */
export function GlassOutline({ glass, color }: { glass: GlassKey; color: WineColor }) {
  const shape = GLASS_SHAPES[glass];
  return (
    <>
      <path d={shape.wine} className={WINE_FILL[color]} />
      <path d={shape.bowl} {...LINE} />
      <path d={shape.stand} {...LINE} />
    </>
  );
}

/** Die Höhe kommt über `className`. `color`: der Wein, um den es gerade geht. */
export function Glass({ glass, color, className = "" }: { glass: GlassKey; color?: WineColor | null; className?: string }) {
  const width = GLASS_SHAPES[glass].width + 2 * PAD;
  const height = GLASS_HEIGHT + 2 * PAD;
  return (
    <svg
      viewBox={`${-width / 2} ${-PAD} ${width} ${height}`}
      role="img"
      aria-label={`Glas ${GLASS_SHORT_NAMES[glass]}`}
      className={`w-auto shrink-0 overflow-visible text-ink ${className}`}
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {/* Regalbrett, auf dem es steht */}
      <path d={`M${-width / 2} ${GLASS_HEIGHT}H${width / 2}`} {...LINE} />
      <GlassOutline glass={glass} color={color ?? POURED[glass]} />
    </svg>
  );
}
