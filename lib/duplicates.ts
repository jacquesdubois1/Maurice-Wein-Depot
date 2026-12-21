// Duplikat-Prüfung beim Erfassen (SPEC §8): Gibt es Produzent, Name und Jahrgang schon?
// Verglichen wird normalisiert – Gross-/Kleinschreibung, Akzente und Satzzeichen spielen
// keine Rolle («Château Pichon-Baron» = «chateau pichon baron»).

import { normalizeTerm } from "@/lib/glasses";

export type WineIdentity = {
  producer: string | null;
  name: string;
  vintage: number | null;
};

/** Zwei Weine mit demselben Schlüssel gelten als derselbe Wein. */
export function duplicateKey(wine: WineIdentity): string {
  return [normalizeTerm(wine.producer ?? ""), normalizeTerm(wine.name), wine.vintage ?? ""].join("|");
}

/** Der erste bestehende Wein mit demselben Produzenten, Namen und Jahrgang. */
export function findDuplicate<T extends WineIdentity>(wine: WineIdentity, existing: readonly T[]): T | null {
  const key = duplicateKey(wine);
  return existing.find((other) => duplicateKey(other) === key) ?? null;
}
