// Die Merkliste ohne Datenbank und ohne Oberfläche: Suche, Reihenfolge und die Zeilen,
// mit denen ein gemerkter Wein angezeigt wird.

import { searchWords } from "@/lib/cellar";
import { normalizeTerm, type GlassKey, type WineColor } from "@/lib/glasses";
import { COLOR_NAMES, formatPrice, wineKind } from "@/lib/wine-text";

/** Ein gemerkter Wein, wie ihn die Liste braucht. */
export type WishCard = {
  id: string;
  producer: string | null;
  name: string;
  vintage: number | null;
  country: string | null;
  region: string | null;
  appellation: string | null;
  grapes: string[];
  color: WineColor | null;
  sparkling: boolean;
  sweet: boolean;
  glass: GlassKey | null;
  seen_at: string | null;
  /** Datum im Format der Datenbank: 2026-12-21 */
  seen_on: string;
  price_seen: number | null;
  label_photo_path: string | null;
  /** Abgehakt: gekauft, aber noch nicht im Keller. Leer = noch kaufen */
  bought_at: string | null;
  created_at: string;
};

/** Neueste zuerst (SPEC §8). Gleichzeitig Gemerktes bleibt in einer festen Reihenfolge. */
export function sortWishes<T extends Pick<WishCard, "id" | "created_at">>(wishes: readonly T[]): T[] {
  return [...wishes].sort(
    (a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id),
  );
}

/** Alles, worin gesucht wird: Produzent, Name, Jahrgang, Herkunft, Rebsorten und wo entdeckt. */
export function wishSearchText(wish: WishCard): string {
  return normalizeTerm(
    [
      wish.producer,
      wish.name,
      wish.vintage,
      wish.appellation,
      wish.region,
      wish.country,
      ...wish.grapes,
      wish.seen_at,
    ]
      .filter((part) => part !== null && part !== "")
      .join(" "),
  );
}

/** Die Einträge, die zur Suche passen. Jedes Wort muss vorkommen, auch mitten im Wort. */
export function filterWishes<T extends WishCard>(wishes: readonly T[], search: string): T[] {
  const words = searchWords(search);
  if (words.length === 0) return [...wishes];
  return wishes.filter((wish) => {
    const text = wishSearchText(wish);
    return words.every((word) => text.includes(word));
  });
}

/** Datum der Datenbank («2026-12-21») in Schweizer Schreibweise: «21.12.2026». */
export function formatDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!match) return date;
  return `${Number(match[3])}.${Number(match[2])}.${match[1]}`;
}

/** Wo, wann und zu welchem Preis der Wein entdeckt wurde: «Kronenhalle · 21.12.2026 · CHF 48.00». */
export function seenLine(wish: Pick<WishCard, "seen_at" | "seen_on" | "price_seen">): string {
  return [
    wish.seen_at,
    formatDate(wish.seen_on),
    wish.price_seen === null ? null : formatPrice(wish.price_seen),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Art des Weins, soweit bekannt: «Rotwein», ohne Farbe «Schaumwein», «Süsswein» oder nichts. */
export function wishKind(wish: Pick<WishCard, "color" | "sparkling" | "sweet">): string {
  if (wish.color) return wineKind({ ...wish, color: wish.color });
  return [wish.sparkling ? "Schaumwein" : "", wish.sweet ? (wish.sparkling ? "süss" : "Süsswein") : ""]
    .filter(Boolean)
    .join(", ");
}

/** «3 Weine noch kaufen», «1 Wein gekauft»; mit Suche oder Filter «2 von 5 Weinen». */
export function wishHeadline(shown: number, total: number, bought: boolean): string {
  if (shown !== total) return `${shown} von ${total} ${total === 1 ? "Wein" : "Weinen"}`;
  return `${total} ${total === 1 ? "Wein" : "Weine"} ${bought ? "gekauft" : "noch kaufen"}`;
}

/** Farbe als Wort für die Anzeige – oder der Hinweis, dass sie fehlt. */
export function colorWord(color: WineColor | null): string {
  return color ? COLOR_NAMES[color] : "nicht angegeben";
}
