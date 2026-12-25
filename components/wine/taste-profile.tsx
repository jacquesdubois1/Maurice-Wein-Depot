import { tasteRows } from "@/lib/taste";

/** Breite der Marke in Prozent des Wegs zwischen den beiden Wörtern. */
const MARK = 36;

/**
 * Geschmacksprofil: ein Balken pro Angabe, links und rechts die Gegensätze, dazwischen die
 * Marke. Das zutreffende Wort ist kräftiger gesetzt. Die Marke läuft nur zwischen den
 * Wörtern und verdeckt sie nie. Bei einer Angabe in der Mitte ist keines hervorgehoben.
 */
export function TasteProfile({ taste }: { taste: readonly number[] | null }) {
  const rows = tasteRows(taste);
  if (rows.length === 0) return null;
  return (
    <div className="mt-4">
      <h3 className="text-lg font-medium">Geschmack</h3>
      <ul className="mt-2 space-y-2">
        {rows.map(({ left, right, value }) => (
          <li
            key={left}
            className="grid min-h-12 grid-cols-[4.75rem_1fr_4.75rem] whitespace-nowrap items-center gap-2 rounded-full border border-line-strong bg-surface px-4"
          >
            <span className={value < 3 ? "font-medium" : "text-ink-muted"}>{left}</span>
            <span className="relative h-5" aria-hidden>
              <span
                className="absolute inset-y-0 rounded-full bg-wine-rot"
                style={{ width: `${MARK}%`, left: `${((value - 1) / 4) * (100 - MARK)}%` }}
              />
            </span>
            <span className={`text-right ${value > 3 ? "font-medium" : "text-ink-muted"}`}>{right}</span>
            <span className="sr-only">{`${value} von 5`}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
