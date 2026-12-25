export type FilterChip = { key: string; label: string; active: boolean; onClick: () => void };

/** Runde Knöpfe zum Filtern mit einem Tipp. Ein zweiter Tipp löst den Filter wieder. */
export function FilterChips({ chips }: { chips: readonly FilterChip[] }) {
  if (chips.length === 0) return null;
  return (
    <div role="group" aria-label="Schnell filtern" className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          aria-pressed={chip.active}
          onClick={chip.onClick}
          className={`press min-h-12 select-none rounded-full border px-4 py-2 font-medium ${
            chip.active
              ? "red-glass border-action text-white [--press-light:rgb(255_255_255/0.4)]"
              : "clear-glass border-line-strong text-ink"
          }`}
        >
          {chip.label}
        </button>
      ))}
    </div>
  );
}
