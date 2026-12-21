import { LINE, PAD } from "./line";

// Bild für den leeren Keller: Die erste Flasche liegt im Regal, daneben ist noch Platz.
// Bordeaux-Flasche von der Seite (300 × 75 mm) mit Kapsel und einem Etikett, auf dem
// noch nichts steht. Gezeichnet in mm: x vom Flaschenboden zur Mündung, y = 0 in der Achse.

const RADIUS = 37.5;
/** Länge des Regalbretts: Die Flasche (300 mm) füllt gut drei Viertel davon. */
const SHELF = 384;

const BOTTLE =
  "M5 -37.5H190C212 -37.5 204 -14.5 228 -14.5L300 -13.5V13.5L228 14.5" +
  "C204 14.5 212 37.5 190 37.5H5Q0 37.5 0 32.5V-32.5Q0 -37.5 5 -37.5Z";
const CAPSULE =
  "M244 -15.2L283 -14.6L284.5 -16.6H292L293.5 -14.8H300V14.8H293.5" +
  "L292 16.6H284.5L283 14.6L244 15.2Z";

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
      <rect x="60" y="-33" width="96" height="66" rx="1.5" {...LINE} className="fill-surface" />
      <path d={CAPSULE} {...LINE} className="fill-wine-rot" />
    </svg>
  );
}
