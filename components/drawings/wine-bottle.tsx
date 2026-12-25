import { useId } from "react";

import type { WineCategory } from "@/lib/category";

// Die Flasche eines Weins, stehend. Solange es kein Foto des Etiketts gibt, steht sie an
// dessen Stelle. Glas und Kapsel zeigen die Art des Weins; Champagner hat seine eigene Form.
// Die Farben gibt es nur in dieser Zeichnung, darum stehen sie hier.

const LOOK: Record<WineCategory | "unbekannt", { glass: string; light: string; capsule: string }> = {
  rot: { glass: "#15201a", light: "#33463a", capsule: "#7a1f30" },
  weiss: { glass: "#7d8a45", light: "#b9c27a", capsule: "#d8b956" },
  rose: { glass: "#e2a193", light: "#f3c9be", capsule: "#d98472" },
  schaum: { glass: "#1d3a2a", light: "#3f6b50", capsule: "#c9a24a" },
  unbekannt: { glass: "#4a4f4b", light: "#717872", capsule: "#b9b2a8" },
};

/** Goldene Kapsel für Rotwein auf weinrotem Grund: Die rote wäre dort nicht zu sehen. */
const GOLD = "#d9a94e";

const STILL =
  "M31 0h18v66c0 18 21 18 21 42v124a8 8 0 0 1-8 8H18a8 8 0 0 1-8-8V108c0-24 21-24 21-42z";
const SPARKLING =
  "M31 0h18v52c0 26 27 34 27 74v106a8 8 0 0 1-8 8H12a8 8 0 0 1-8-8V126c0-40 27-48 27-74z";

/**
 * `label` sagt Bedienungshilfen, was die Zeichnung zeigt (z. B. «Rotwein»); ohne `label` ist
 * sie Schmuck. Die Grösse kommt über `className` (Höhe setzen, die Breite folgt).
 */
export function WineBottle({
  category,
  label,
  onWine = false,
  className = "",
}: {
  /** `null`: Farbe unbekannt (Merkliste) – graues Glas */
  category: WineCategory | null;
  label?: string;
  /** Steht die Flasche auf weinrotem Grund? */
  onWine?: boolean;
  className?: string;
}) {
  const id = useId();
  const { glass, light, capsule } = LOOK[category ?? "unbekannt"];
  const sparkling = category === "schaum";
  const paper = sparkling ? { x: 4, width: 72 } : { x: 10, width: 60 };
  return (
    <svg
      viewBox="0 0 80 240"
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      focusable="false"
      className={`w-auto shrink-0 ${className}`}
      style={{ aspectRatio: "80 / 240" }}
    >
      <defs>
        <linearGradient id={id}>
          <stop offset="0" stopColor={glass} />
          <stop offset=".25" stopColor={light} />
          <stop offset=".5" stopColor={glass} />
        </linearGradient>
      </defs>
      <path d={sparkling ? SPARKLING : STILL} fill={`url(#${id})`} />
      <path d={`M30 0h20v${sparkling ? 48 : 40}H30z`} fill={onWine && category === "rot" ? GOLD : capsule} />
      <rect {...paper} y="138" height="66" fill="#f7f1e4" />
      <path
        d={`M${paper.x + 10} 153h${paper.width - 20}M${paper.x + 18} 171h${paper.width - 36}M${paper.x + 14} 188h${paper.width - 28}`}
        fill="none"
        stroke="#a8977c"
        strokeWidth="1.5"
      />
    </svg>
  );
}
