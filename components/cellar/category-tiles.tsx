import { WineBottle } from "@/components/drawings/wine-bottle";
import { CATEGORY_NAMES, type WineCategory } from "@/lib/category";
import { formatWines } from "@/lib/wine-text";

const TILE: Record<WineCategory, string> = {
  rot: "bg-tile-rot text-white",
  weiss: "bg-tile-weiss text-ink",
  rose: "bg-tile-rose text-ink",
  schaum: "bg-tile-schaum text-ink",
};

export type CategoryTile = { category: WineCategory; count: number; active: boolean; onClick: () => void };

/**
 * Die Arten als farbige Kacheln: Ein Tipp zeigt nur diese Weine, der zweite wieder alle. Die
 * gewählte Kachel trägt einen kräftigen Rahmen und das Wort «Gewählt».
 */
export function CategoryTiles({ tiles }: { tiles: readonly CategoryTile[] }) {
  if (tiles.length === 0) return null;
  return (
    <div role="group" aria-label="Art des Weins" className="grid grid-cols-2 gap-3 short:grid-cols-4">
      {tiles.map(({ category, count, active, onClick }) => (
        <button
          key={category}
          type="button"
          aria-pressed={active}
          onClick={onClick}
          // Bei drei Arten füllt die letzte die ganze Breite.
          className={`press flex min-h-18 flex-col items-start justify-center rounded-[1.25rem] px-4 py-2 text-left select-none odd:last:col-span-2 short:odd:last:col-span-1 ${TILE[category]} ${
            active ? "ring-3 ring-ink ring-offset-2" : ""
          }`}
        >
          <WineBottle
            category={category}
            onWine
            className="absolute top-2 right-3 h-26 rotate-14 max-[24rem]:right-0 max-[24rem]:h-24 max-[22rem]:opacity-0 short:opacity-0"
          />
          {/* Über der Flasche: Bei grosser Schrift bleibt das Wort lesbar. */}
          <span className="relative block text-lg leading-6 font-bold">{CATEGORY_NAMES[category]}</span>
          {/* Die Zahl steht bei gewählter Art schon oben im Kopf; so bleibt die Kachel gleich hoch. */}
          <span className={`relative block leading-6 ${active ? "font-medium" : "tabular-nums"}`}>
            {active ? "Gewählt" : formatWines(count)}
          </span>
        </button>
      ))}
    </div>
  );
}
