// Geschmacksprofil eines Weins (Wunsch des Auftraggebers vom 25.12.2026, nach dem Vorbild
// der Vivino-App): vier Angaben von 1 bis 5 in fester Reihenfolge, 0 heisst «unbekannt».
// Es ist Teil der KI-Einschätzung zum Wein.

/** Reihenfolge in Datenbank, Formular und Antwort der KI. */
export const TASTE_SCALES = [
  { left: "Weich", right: "Säure" },
  { left: "Trocken", right: "Süss" },
  { left: "Sanft", right: "Tannin" },
  { left: "Leicht", right: "Kräftig" },
] as const;

/** Prüft ein Profil aus fremder Quelle. `null`, wenn keine einzige Angabe brauchbar ist. */
export function readTaste(raw: unknown): number[] | null {
  if (!Array.isArray(raw) || raw.length !== TASTE_SCALES.length) return null;
  const taste = raw.map((value) => (Number.isInteger(value) && value >= 1 && value <= 5 ? (value as number) : 0));
  return taste.some((value) => value > 0) ? taste : null;
}

/** Im Formular steht das Profil als Text («4,1,4,5»), leer = keines. */
export const tasteText = (taste: readonly number[] | null | undefined): string => taste?.join(",") ?? "";

export const parseTaste = (text: string): number[] | null =>
  text.trim() === "" ? null : readTaste(text.split(",").map((part) => Number(part)));

export type TasteRow = { left: string; right: string; value: number };

/** Die Balken zum Anzeigen. Was unbekannt ist (Tannin beim Weisswein), fällt weg. */
export function tasteRows(taste: readonly number[] | null | undefined): TasteRow[] {
  return TASTE_SCALES.flatMap((scale, index) => {
    const value = taste?.[index] ?? 0;
    return value > 0 ? [{ ...scale, value }] : [];
  });
}
