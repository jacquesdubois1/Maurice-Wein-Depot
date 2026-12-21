import { BOTTLE, BOTTLE_RADIUS as RADIUS, CAPSULE, LABEL } from "./bottle-shape";
import { LINE, PAD } from "./line";

// Bild für den leeren Keller: Die erste Flasche liegt im Regal, daneben ist noch Platz.
// Bordeaux-Flasche von der Seite mit Kapsel und einem Etikett, auf dem noch nichts steht.
// Form und Masse: bottle-shape.ts.

/** Länge des Regalbretts: Die Flasche (300 mm) füllt gut drei Viertel davon. */
const SHELF = 384;

export function FirstBottle({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox={`${-PAD} ${-RADIUS - PAD} ${SHELF + 2 * PAD} ${2 * RADIUS + 2 * PAD}`}
      aria-hidden="true"
      focusable="false"
      className={`h-auto overflow-visible text-ink ${className}`}
    >
      {/* Regalbrett */}
      <path d={`M${-PAD} ${RADIUS}H${SHELF + PAD}`} {...LINE} />
      <path d={BOTTLE} {...LINE} />
      {/* Etikett: weisses Papier, noch leer */}
      <rect {...LABEL} {...LINE} className="fill-surface" />
      <path d={CAPSULE} {...LINE} className="fill-wine-rot" />
    </svg>
  );
}
