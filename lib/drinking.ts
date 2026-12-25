// Trinkreife (SPEC §8): aus dem Trinkfenster der Wein-Info und dem aktuellen Jahr.
// Ohne Trinkfenster gibt es keine Aussage.

export type DrinkStatus = "lagern" | "reif" | "bald";

export const DRINK_STATUSES: readonly DrinkStatus[] = ["lagern", "reif", "bald"];

export const DRINK_STATUS_NAMES: Record<DrinkStatus, string> = {
  lagern: "Noch lagern",
  reif: "Trinkreif",
  bald: "Bald trinken",
};

export type DrinkWindow = { from: number | null; until: number | null };

/**
 * «Noch lagern» vor dem ersten Jahr des Fensters, «Bald trinken» im letzten Jahr und
 * danach, dazwischen «Trinkreif». Ist nur ein Ende bekannt, zählt nur dieses.
 */
export function drinkStatus(window: DrinkWindow, year: number): DrinkStatus | null {
  const { from, until } = window;
  if (from === null && until === null) return null;
  if (from !== null && year < from) return "lagern";
  if (until !== null && year >= until) return "bald";
  return "reif";
}

/** Das Trinkfenster in Worten: «2026 bis 2034», «ab 2026», «bis 2034». */
export function drinkWindowText(window: DrinkWindow): string | null {
  const { from, until } = window;
  if (from !== null && until !== null) return from === until ? String(from) : `${from} bis ${until}`;
  if (from !== null) return `ab ${from}`;
  if (until !== null) return `bis ${until}`;
  return null;
}

/**
 * Das laufende Jahr in der Schweiz. Der Server rechnet in Weltzeit; in der Silvesternacht
 * gälte sonst eine Stunde lang noch das alte Jahr.
 */
export function zurichYear(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en", { timeZone: "Europe/Zurich", year: "numeric" }).format(now));
}

/** Das Trinkfenster ganz kurz: vor Beginn «ab 2028», sonst «bis 2035». */
export function drinkShort(window: DrinkWindow, year: number): string | null {
  const { from, until } = window;
  if (from !== null && (year < from || until === null)) return `ab ${from}`;
  return until === null ? null : `bis ${until}`;
}
