// Meldungen rund um Weine und Bestand – in Sätzen, die man ohne Vorwissen versteht.

export const WINE_MESSAGES = {
  unreachable:
    "Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung und versuche es nochmals.",
  checkFields: "Bitte prüfe die markierten Angaben.",
  saveFailed: "Das Speichern hat nicht geklappt. Deine Eingaben sind noch da. Bitte versuche es nochmals.",
  wineGone: "Diesen Wein gibt es nicht mehr. Vielleicht wurde er auf dem anderen Gerät gelöscht.",
  locationGone:
    "Einen der Lagerorte gibt es nicht mehr. Bitte lade die Seite neu und wähle den Ort nochmals.",
  stockFailed: "Der Bestand konnte nicht geändert werden. Bitte versuche es nochmals.",
  stockEmpty: "Dort liegt keine Flasche mehr. Der Bestand ist jetzt wieder aktuell.",
  stockGone: "Den Wein oder den Lagerort gibt es nicht mehr. Die Seite ist jetzt wieder aktuell.",
  moveShort: "So viele Flaschen liegen dort nicht mehr. Der Bestand ist jetzt wieder aktuell.",
  deleteFailed: "Der Wein konnte nicht gelöscht werden. Bitte versuche es nochmals.",
  addFailed: "Der Bestand konnte nicht erhöht werden. Deine Eingaben sind noch da. Bitte versuche es nochmals.",
  duplicateGone:
    "Diesen Wein gibt es inzwischen nicht mehr. Du kannst ihn jetzt als neuen Wein speichern.",
  infoSaveFailed: "Die Wein-Info konnte nicht gespeichert werden. Bitte versuche es nochmals.",
  wishGone: "Diesen Wein gibt es auf der Merkliste nicht mehr. Vielleicht wurde er auf dem anderen Gerät entfernt.",
  wishTickFailed: "Das hat nicht geklappt. Bitte versuche es nochmals.",
  wishMoveFailed: "Der Wein konnte nicht in den Keller gelegt werden. Bitte versuche es nochmals.",
  wineToWishFailed: "Der Wein konnte nicht auf die Merkliste gesetzt werden. Bitte versuche es nochmals.",
  wineStillStored:
    "Der Wein steht wieder auf der Merkliste, liegt aber noch im Keller. Bitte versuche es nochmals oder lösche ihn hier.",
  wishStillListed: "Der Wein ist im Keller, steht aber noch auf der Merkliste. Bitte entferne ihn dort.",
  wishDeleteFailed: "Der Wein konnte nicht von der Merkliste entfernt werden. Bitte versuche es nochmals.",
} as const;

type ErrorLike = { name?: unknown; code?: unknown; message?: unknown };

/** Kam gar keine Antwort (kein Netz, Server oder Datenbank nicht erreichbar)? */
export function isUnreachable(error: unknown): boolean {
  const { name, code, message } = (error ?? {}) as ErrorLike;
  if (name === "ServiceUnreachableError" || name === "AuthRetryableFetchError") return true;
  // PostgREST erreicht die Datenbank nicht (503)
  if (typeof code === "string" && /^PGRST00[0-3]$/.test(code)) return true;
  // supabase-js meldet einen gescheiterten Aufruf als Fehler ohne Code.
  return (
    (code === "" || code === undefined) &&
    typeof message === "string" &&
    /fetch failed|failed to fetch|networkerror|load failed/i.test(message)
  );
}

/**
 * Verweist die Buchung auf etwas, das es nicht mehr gibt? Die Datenbank meldet das,
 * wenn der Wein oder der Lagerort inzwischen gelöscht wurde (auf dem anderen Gerät).
 */
export function isGone(error: unknown): boolean {
  return (error as ErrorLike | null)?.code === "23503";
}

/**
 * Meldung für einen Fehler beim Speichern oder Ändern. `fallback` ist der Satz für
 * alles, was sich nicht genauer sagen lässt.
 */
export function wineErrorMessage(error: unknown, fallback: string): string {
  if (isUnreachable(error)) return WINE_MESSAGES.unreachable;
  // Beim Speichern eines Weins kann nur der Lagerort fehlen.
  if (isGone(error)) return WINE_MESSAGES.locationGone;
  return fallback;
}
