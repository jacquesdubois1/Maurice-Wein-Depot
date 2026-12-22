// Als installierte App bleibt die Seite tagelang im Speicher des Handys. Wer sie nach
// einer Weile wieder öffnet, soll den Keller sehen, wie er jetzt ist – etwa nachdem auf
// dem anderen Handy eine Flasche entnommen wurde. Darum lädt die App die Daten neu, wenn
// sie nach einer Pause wieder in den Vordergrund kommt. Formulare bleiben unberührt.

/** So lange im Hintergrund, und die Daten gelten als veraltet. */
export const STALE_AFTER_MS = 60_000;

/** Seiten mit einem Formular: Dort wird nichts neu geladen, während jemand tippt. */
export function isFormPath(pathname: string): boolean {
  return pathname === "/login" || /\/(neu|bearbeiten)\/?$/.test(pathname);
}

export function shouldRefreshOnReturn(input: { pathname: string; hiddenForMs: number; online: boolean }): boolean {
  if (!input.online) return false;
  if (!(input.hiddenForMs >= STALE_AFTER_MS)) return false;
  return !isFormPath(input.pathname);
}
