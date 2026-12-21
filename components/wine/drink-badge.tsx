import { ClockIcon } from "@/components/icons";
import { DRINK_STATUS_NAMES, type DrinkStatus } from "@/lib/drinking";

/**
 * Trinkreife (SPEC §8) als Zeile mit Uhr: «Noch lagern», «Trinkreif» oder «Bald trinken».
 * Die Farbe kommt vom Text darum herum.
 */
export function DrinkBadge({ status, className = "" }: { status: DrinkStatus; className?: string }) {
  return (
    <span data-drink={status} className={`flex gap-2 ${className}`}>
      <ClockIcon className="h-7 w-6 shrink-0" />
      <span className="min-w-0">{DRINK_STATUS_NAMES[status]}</span>
    </span>
  );
}
