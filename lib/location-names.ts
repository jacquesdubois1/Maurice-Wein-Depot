// Lagerorte in den Einstellungen anlegen, umbenennen und löschen (SPEC §5). Hier stehen
// die Regeln dazu – ohne Abhängigkeiten, damit sie sich einzeln testen lassen. Die
// Datenbank setzt dieselben Regeln nochmals durch (supabase/schema.sql).

export const MAX_LOCATION_NAME = 40;

export const LOCATION_MESSAGES = {
  empty: "Bitte gib dem Lagerort einen Namen.",
  long: `Der Name ist zu lang. Erlaubt sind höchstens ${MAX_LOCATION_NAME} Zeichen.`,
  taken: "Diesen Lagerort gibt es schon.",
  gone: "Diesen Lagerort gibt es nicht mehr. Die Seite zeigt jetzt den aktuellen Stand.",
  last: "Der letzte Lagerort bleibt. Du kannst ihn umbenennen.",
  inUse: "Hier liegen noch Flaschen. Ein Lagerort lässt sich erst löschen, wenn er leer ist.",
  failed: "Das hat gerade nicht geklappt. Bitte versuch es noch einmal.",
  unreachable: "Der Server ist gerade nicht erreichbar. Bitte versuch es später noch einmal.",
} as const;

/** Leerzeichen am Rand weg, mehrere hintereinander zu einem. */
export function cleanLocationName(input: unknown): string {
  return typeof input === "string" ? input.replace(/\s+/g, " ").trim() : "";
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase("de-CH") === b.toLocaleLowerCase("de-CH");

/**
 * Prüft einen neuen oder geänderten Namen. `others`: die Namen der übrigen Lagerorte.
 * Gibt die Meldung zurück oder `null`, wenn alles stimmt.
 */
export function locationNameError(name: string, others: readonly string[]): string | null {
  if (name === "") return LOCATION_MESSAGES.empty;
  if ([...name].length > MAX_LOCATION_NAME) return LOCATION_MESSAGES.long;
  if (others.some((other) => sameName(cleanLocationName(other), name))) return LOCATION_MESSAGES.taken;
  return null;
}

/** Warum sich ein Lagerort nicht löschen lässt – oder `null`, wenn es geht. */
export function deleteBlocker(location: { bottles: number }, total: number): string | null {
  if (location.bottles > 0) return bottlesLeft(location.bottles);
  if (total <= 1) return LOCATION_MESSAGES.last;
  return null;
}

export function bottleWord(count: number): string {
  if (count === 0) return "Keine Flaschen";
  return count === 1 ? "1 Flasche" : `${count} Flaschen`;
}

function bottlesLeft(count: number): string {
  const lying = count === 1 ? "Hier liegt noch 1 Flasche." : `Hier liegen noch ${count} Flaschen.`;
  return `${lying} Ein Lagerort lässt sich erst löschen, wenn er leer ist.`;
}
