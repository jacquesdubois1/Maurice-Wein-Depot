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
          className={`press flex min-h-31 flex-col items-start rounded-[1.375rem] px-4 py-3 text-left select-none odd:last:col-span-2 short:min-h-24 short:odd:last:col-span-1 ${TILE[category]} ${
            active ? "ring-3 ring-ink ring-offset-2" : ""
          }`}
        >
          <WineBottle
            category={category}
            onWine
            className="absolute top-3 right-2 h-42 rotate-14 max-[24rem]:top-11 max-[24rem]:right-1 short:opacity-0"
          />
          {/* Über der Flasche: Bei grosser Schrift bleibt das Wort lesbar. */}
          <span className="relative block text-lg leading-6 font-bold">{CATEGORY_NAMES[category]}</span>
          <span className="relative block leading-6 tabular-nums">{formatWines(count)}</span>
          {active ? <span className="relative mt-1 block leading-6 font-medium">Gewählt</span> : null}
        </button>
      ))}
    </div>
  );
}
