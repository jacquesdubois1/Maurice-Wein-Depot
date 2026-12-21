// Gemeinsames für die Zeichnungen (Gläser, Flasche): gezeichnet wird in Millimetern,
// der Strich bleibt trotzdem immer gleich stark – so stark wie bei den Symbolen
// (components/icons.tsx), egal wie gross die Zeichnung dargestellt wird.

export const LINE = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  vectorEffect: "non-scaling-stroke",
} as const;

/** Rand um jede Zeichnung in mm, damit der Strich aussen nicht abgeschnitten wird. */
export const PAD = 3;
