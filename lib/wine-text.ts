// Wie ein Wein in Worten und Zahlen angezeigt wird: Art, Herkunft, Flaschen, Preis.
// Bewusst von Hand formatiert statt über Intl: So schreiben Server und Handy garantiert
// dasselbe, und es gibt nur ein Format in der ganzen App.

import type { WineColor } from "@/lib/glasses";

/** Farbe als Wort, z. B. für Auswahlfelder. */
export const COLOR_NAMES: Record<WineColor, string> = {
  rot: "Rot",
  weiss: "Weiss",
  rose: "Rosé",
};

const STILL_WINE: Record<WineColor, string> = {
  rot: "Rotwein",
  weiss: "Weisswein",
  rose: "Rosé",
};

/** Art des Weins: «Rotwein», «Schaumwein, weiss», «Süsswein, weiss», «Schaumwein, rosé, süss». */
export function wineKind(wine: {
  color: WineColor;
  sparkling?: boolean | null;
  sweet?: boolean | null;
}): string {
  const color = COLOR_NAMES[wine.color].toLowerCase();
  if (wine.sparkling) {
    return ["Schaumwein", color, wine.sweet ? "süss" : ""].filter(Boolean).join(", ");
  }
  return wine.sweet ? `Süsswein, ${color}` : STILL_WINE[wine.color];
}

/** «1 Flasche», «4 Flaschen», «0 Flaschen». */
export function formatBottles(count: number): string {
  return `${count} ${count === 1 ? "Flasche" : "Flaschen"}`;
}

/** «1 Wein», «14 Weine». */
export function formatWines(count: number): string {
  return `${count} ${count === 1 ? "Wein" : "Weine"}`;
}

/** Betrag mit zwei Stellen nach dem Punkt, Tausender mit Apostroph: «24.50», «1’250.00». */
export function formatAmount(amount: number): string {
  const cents = Math.round(Math.abs(amount) * 100);
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, "’");
  const rest = String(cents % 100).padStart(2, "0");
  return `${amount < 0 && cents > 0 ? "-" : ""}${whole}.${rest}`;
}

/** Preis in Schweizer Franken: «CHF 24.50». */
export function formatPrice(amount: number): string {
  return `CHF ${formatAmount(amount)}`;
}

/** Name und Jahrgang: «Pauillac 2015». Ohne Jahrgang nur der Name. */
export function wineTitle(wine: { name: string; vintage: number | null }): string {
  return wine.vintage ? `${wine.name} ${wine.vintage}` : wine.name;
}

/** Produzent, Name und Jahrgang in einer Zeile, z. B. für Rückfragen. */
export function wineFullName(wine: {
  producer: string | null;
  name: string;
  vintage: number | null;
}): string {
  return [wine.producer, wineTitle(wine)].filter(Boolean).join(" ");
}

/** Herkunft von der genauesten zur weitesten Angabe: «Pauillac, Bordeaux, Frankreich». */
export function originLine(wine: {
  appellation: string | null;
  region: string | null;
  country: string | null;
}): string {
  const parts: string[] = [];
  for (const part of [wine.appellation, wine.region, wine.country]) {
    const text = part?.trim();
    if (text && !parts.some((known) => known.toLowerCase() === text.toLowerCase())) {
      parts.push(text);
    }
  }
  return parts.join(", ");
}

/** «4 von 5 Sternen», «1 von 5 Sternen». */
export function ratingText(rating: number): string {
  return `${rating} von 5 Sternen`;
}
