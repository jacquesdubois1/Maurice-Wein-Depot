import "server-only";

import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/ids";
import type { Tables } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { sortWishes, type WishCard } from "@/lib/wish";

// Die Merkliste des angemeldeten Kontos lesen. Alles läuft mit der Sitzung des Kontos,
// also unter Row Level Security: Es kommen nur eigene Zeilen zurück.

export type Wish = Tables<"wishlist">;

const PAGE = 1000;

const CARD_COLUMNS =
  "id, producer, name, vintage, country, region, appellation, grapes, color, sparkling, sweet, glass, seen_at, seen_on, price_seen, label_photo_path, bought_at, created_at";

/** Alle gemerkten Weine, neueste zuerst. */
export async function getWishlist(): Promise<WishCard[]> {
  await requireUser();
  const supabase = await createClient();

  const wishes: WishCard[] = [];
  let total = Number.POSITIVE_INFINITY;
  while (wishes.length < total) {
    const { data, error, count } = await supabase
      .from("wishlist")
      .select(CARD_COLUMNS, { count: "exact" })
      .order("id")
      .range(wishes.length, wishes.length + PAGE - 1);
    if (error) throw new Error("Die Merkliste konnte nicht geladen werden.", { cause: error });
    if (data.length === 0) break;
    total = count ?? 0;
    wishes.push(...data);
  }
  return sortWishes(wishes);
}

/** Ein gemerkter Wein. `null`, wenn es ihn für dieses Konto nicht gibt. */
export async function getWish(id: string): Promise<Wish | null> {
  await requireUser();
  if (!isUuid(id)) return null;
  const supabase = await createClient();

  const { data, error } = await supabase.from("wishlist").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error("Der gemerkte Wein konnte nicht geladen werden.", { cause: error });
  return data;
}

/** Alles zur Merkliste für den CSV-Export. */
export async function getWishlistForExport(): Promise<Wish[]> {
  await requireUser();
  const supabase = await createClient();

  const wishes: Wish[] = [];
  let total = Number.POSITIVE_INFINITY;
  while (wishes.length < total) {
    const { data, error, count } = await supabase
      .from("wishlist")
      .select("*", { count: "exact" })
      .order("id")
      .range(wishes.length, wishes.length + PAGE - 1);
    if (error) throw new Error("Die Merkliste konnte nicht geladen werden.", { cause: error });
    if (data.length === 0) break;
    total = count ?? 0;
    wishes.push(...data);
  }
  return sortWishes(wishes);
}
