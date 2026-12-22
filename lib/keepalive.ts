// Keep-alive (SPEC §4): Supabase pausiert Gratis-Projekte nach etwa einer Woche ohne
// Datenbank-Aktivität. Vercel ruft darum einmal täglich /api/keepalive auf und schickt
// dabei «Authorization: Bearer <CRON_SECRET>» mit. Hier steht nur die Prüfung dieses
// Kopfs – ohne Abhängigkeiten, damit sie sich einzeln testen lässt.

import { createHash, timingSafeEqual } from "node:crypto";

/** Kürzer als das ist kein Geheimnis (Vercel empfiehlt mindestens 16 Zeichen). */
export const MIN_SECRET_LENGTH = 16;

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Stimmt der Kopf «Authorization» mit dem Geheimnis überein? Verglichen werden die
 * Prüfsummen in gleichbleibender Zeit: Die Antwortzeit verrät so nichts über das
 * Geheimnis. Ohne (oder mit zu kurzem) Geheimnis kommt niemand durch.
 */
export function cronAuthorized(header: string | null | undefined, secret: string | null | undefined): boolean {
  const expected = secret?.trim() ?? "";
  if (expected.length < MIN_SECRET_LENGTH) return false;
  if (typeof header !== "string") return false;
  return timingSafeEqual(digest(header), digest(`Bearer ${expected}`));
}
