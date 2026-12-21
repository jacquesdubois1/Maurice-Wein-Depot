const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ist das eine Kennung, wie die Datenbank sie vergibt? Adressen und Aufrufe aus dem
 * Browser werden damit geprüft, bevor sie in eine Abfrage gehen.
 */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}
