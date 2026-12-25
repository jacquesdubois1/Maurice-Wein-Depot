import type { ReactNode } from "react";

export type FilterChip = { key: string; label: string; active: boolean; onClick: () => void };

/** Aussehen eines runden Knopfs: leise Fläche, gewählt in Weinrot. */
export const CHIP = "press min-h-12 select-none rounded-full px-4 py-2 font-medium";
const CHIP_ON = "wine-fill text-white [--press-light:rgb(255_255_255/0.4)]";
export const CHIP_OFF = "bg-raised text-ink";

/**
 * Runde Knöpfe zum Filtern mit einem Tipp. Ein zweiter Tipp löst den Filter wieder.
 * `children` steht als Letztes in derselben Reihe (im Keller der Knopf «Filter»).
 */
export function FilterChips({ chips, children }: { chips: readonly FilterChip[]; children?: ReactNode }) {
  if (chips.length === 0 && !children) return null;
  return (
    <div role="group" aria-label="Schnell filtern" className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          aria-pressed={chip.active}
          onClick={chip.onClick}
          className={`${CHIP} ${chip.active ? CHIP_ON : CHIP_OFF}`}
        >
          {chip.label}
        </button>
      ))}
      {children}
    </div>
  );
}
