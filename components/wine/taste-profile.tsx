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
    <section>
      <h2 className="text-xl font-bold">Geschmack</h2>
      <ul className="mt-2 space-y-2">
        {rows.map(({ left, right, value }) => (
          <li
            key={left}
            className="grid min-h-12 grid-cols-[4.75rem_1fr_4.75rem] items-center gap-2 rounded-full border border-line-strong/50 bg-surface px-4 whitespace-nowrap"
          >
            <span className={value < 3 ? "font-bold" : "text-ink-muted"}>{left}</span>
            <span className="relative h-5" aria-hidden>
              <span
                className="absolute inset-y-0 rounded-full bg-wine-rot"
                style={{ width: `${MARK}%`, left: `${((value - 1) / 4) * (100 - MARK)}%` }}
              />
            </span>
            <span className={`text-right ${value > 3 ? "font-bold" : "text-ink-muted"}`}>{right}</span>
            <span className="sr-only">{`${value} von 5`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Passende Gerichte: Schilder zum Lesen, keine Knöpfe. */
export function FoodPairing({ food }: { food: readonly string[] }) {
  if (food.length === 0) return null;
  return (
    <section>
      <h2 className="text-xl font-bold">Passt zu</h2>
      <ul className="mt-2 flex flex-wrap gap-2">
        {food.map((dish) => (
          <li key={dish} className="rounded-full bg-raised px-4 py-2 [overflow-wrap:anywhere]">
            {dish}
          </li>
        ))}
      </ul>
    </section>
  );
}
