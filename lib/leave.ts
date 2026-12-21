"use client";

type NavigationLike = { currentEntry?: { index: number } | null };

/**
 * Gibt es in diesem Tab eine Seite der App, zu der «zurück» führt? Dann lässt sich ein
 * Formular so verlassen, wie man gekommen ist, ohne dass im Verlauf eine doppelte Seite
 * entsteht. Ohne diese Auskunft des Browsers (ältere Browser): nein.
 */
export function canGoBackInApp(): boolean {
  const navigation = (window as unknown as { navigation?: NavigationLike }).navigation;
  return (navigation?.currentEntry?.index ?? 0) > 0;
}
