// Übersetzt Fehler beim Anmelden in einen Satz, den man ohne Vorwissen versteht.

type AuthLikeError = {
  name?: unknown;
  code?: unknown;
  status?: unknown;
};

export const LOGIN_MESSAGES = {
  missingFields: "Bitte gib deine E-Mail-Adresse und dein Passwort ein.",
  invalidCredentials:
    "E-Mail-Adresse oder Passwort stimmen nicht. Bitte prüfe beides.",
  notConfirmed:
    "Dieses Konto ist noch nicht freigeschaltet. Es muss zuerst im Supabase-Dashboard bestätigt werden.",
  tooManyAttempts:
    "Zu viele Versuche. Bitte warte ein paar Minuten und versuche es dann nochmals.",
  unreachable:
    "Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung und versuche es nochmals.",
  unknown:
    "Die Anmeldung hat nicht geklappt. Bitte versuche es in ein paar Minuten nochmals.",
} as const;

export function loginErrorMessage(error: unknown): string {
  const { name, code, status } = (error ?? {}) as AuthLikeError;

  if (code === "email_not_confirmed") {
    return LOGIN_MESSAGES.notConfirmed;
  }
  if (code === "over_request_rate_limit" || status === 429) {
    return LOGIN_MESSAGES.tooManyAttempts;
  }
  if (
    code === "invalid_credentials" ||
    code === "validation_failed" ||
    code === "email_address_invalid" ||
    status === 400
  ) {
    return LOGIN_MESSAGES.invalidCredentials;
  }
  if (
    name === "AuthRetryableFetchError" ||
    name === "TypeError" ||
    (typeof status === "number" && (status === 0 || status >= 500))
  ) {
    return LOGIN_MESSAGES.unreachable;
  }
  return LOGIN_MESSAGES.unknown;
}
