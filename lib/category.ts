// Die vier Kategorien, nach denen Keller und Merkliste unterteilt sind. Schaumwein ist eine
// eigene, egal welche Farbe er hat: Rosé-Champagner steht beim Champagner, nicht beim Rosé.

import { normalizeTerm, type WineColor } from "@/lib/glasses";

export type WineCategory = WineColor | "schaum";

/** In dieser Reihenfolge stehen sie in den Listen. */
export const CATEGORIES: readonly WineCategory[] = ["rot", "weiss", "rose", "schaum"];

/** Kurz, für Knöpfe und Filter. */
export const CATEGORY_NAMES: Record<WineCategory, string> = {
  rot: "Rot",
  weiss: "Weiss",
  rose: "Rosé",
  schaum: "Champagner",
};

/** Ausgeschrieben, als Überschrift in der Liste. */
export const CATEGORY_TITLES: Record<WineCategory, string> = {
  rot: "Rotwein",
  weiss: "Weisswein",
  rose: "Rosé",
  schaum: "Champagner & Schaumwein",
};

type Categorised = { color: WineColor | null; sparkling: boolean; appellation: string | null };

/** Champagner gibt es nur als Schaumwein: Er zählt auch dazu, wenn der Schalter vergessen ging. */
export function categoryOf(wine: Categorised & { color: WineColor }): WineCategory;
export function categoryOf(wine: Categorised): WineCategory | null;
export function categoryOf(wine: Categorised): WineCategory | null {
  if (wine.sparkling) return "schaum";
  const appellation = normalizeTerm(wine.appellation ?? "");
  if (appellation === "champagne" || appellation === "champagner") return "schaum";
  return wine.color;
}

export type CategoryGroup<T> = { category: WineCategory | null; title: string; wines: T[] };

/** Teilt eine Liste in ihre Kategorien. Leere fallen weg; ohne Farbe steht ein Wein am Schluss. */
export function groupByCategory<T extends Categorised>(wines: readonly T[]): CategoryGroup<T>[] {
  return [...CATEGORIES, null]
    .map((category) => ({
      category,
      title: category ? CATEGORY_TITLES[category] : "Farbe unbekannt",
      wines: wines.filter((wine) => categoryOf(wine) === category),
    }))
    .filter((group) => group.wines.length > 0);
}
