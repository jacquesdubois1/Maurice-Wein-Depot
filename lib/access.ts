// Entscheidet, was mit einer Anfrage passiert. Bewusst ohne Abhängigkeiten,
// damit sich die Regeln einzeln testen lassen (lib/access.test.ts).

export type AccessDecision =
  /** Anfrage durchlassen. */
  | "weiter"
  /** Nicht angemeldet: auf die Login-Seite umleiten. */
  | "zum-login"
  /** Schon angemeldet auf der Login-Seite: in den Keller umleiten. */
  | "zum-keller"
  /** API-Aufruf ohne Login: mit 401 abweisen. */
  | "api-abweisen";

/**
 * Pfade, die ohne Login erreichbar sind. Alles andere ist geschützt.
 *
 * - `/api/keepalive`: der tägliche Aufruf von Vercel. Er hat keine Sitzung und weist sich
 *   mit `CRON_SECRET` aus (app/api/keepalive/route.ts).
 * - `/manifest.webmanifest`, `/sw.js`: Der Browser holt beides beim Installieren der App
 *   und im Hintergrund – auch auf der Login-Seite. Beides enthält keine Daten des Kontos.
 */
const PUBLIC_PATHS = ["/login", "/api/keepalive", "/manifest.webmanifest", "/sw.js"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

export function decideAccess(input: {
  pathname: string;
  signedIn: boolean;
  /** Supabase war nicht erreichbar; ob die Sitzung gilt, ist unbekannt. */
  authUnreachable: boolean;
  /** Aufruf einer Server Action (erkennbar am Header «next-action»). */
  isServerAction: boolean;
}): AccessDecision {
  const { pathname, signedIn, authUnreachable, isServerAction } = input;

  if (signedIn) {
    return pathname === "/login" && !isServerAction ? "zum-keller" : "weiter";
  }

  if (isPublicPath(pathname)) return "weiter";

  // Ohne geprüfte Sitzung kommt niemand an die API – auch nicht bei einer Störung.
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return "api-abweisen";
  }

  // Server Actions prüfen die Anmeldung selbst und leiten dann sauber um.
  // Eine Umleitung hier würde den Aufruf nur verstümmeln.
  if (isServerAction) return "weiter";

  // Supabase nicht erreichbar: nicht auf die Login-Seite schicken, sonst sieht
  // es aus, als wäre man abgemeldet. Die Seite zeigt stattdessen einen Hinweis.
  // Daten gibt es ohne gültige Sitzung ohnehin keine (Row Level Security).
  if (authUnreachable) return "weiter";

  return "zum-login";
}
