// Bordeaux-Flasche von der Seite, 300 × 75 mm. Gezeichnet in mm: x vom Flaschenboden
// zur Mündung, y = 0 in der Achse. Für die liegende Flasche im leeren Keller und die
// stehende neben jedem Wein.

export const BOTTLE_LENGTH = 300;
export const BOTTLE_RADIUS = 37.5;

export const BOTTLE =
  "M5 -37.5H190C212 -37.5 204 -14.5 228 -14.5L300 -13.5V13.5L228 14.5" +
  "C204 14.5 212 37.5 190 37.5H5Q0 37.5 0 32.5V-32.5Q0 -37.5 5 -37.5Z";

export const CAPSULE =
  "M244 -15.2L283 -14.6L284.5 -16.6H292L293.5 -14.8H300V14.8H293.5" +
  "L292 16.6H284.5L283 14.6L244 15.2Z";

/** Etikett: weisses Papier */
export const LABEL = { x: 60, y: -33, width: 96, height: 66, rx: 1.5 } as const;
