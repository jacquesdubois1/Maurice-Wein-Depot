// Adressen der Etikett-Fotos im Browser. Der Server stellt bei jedem Aufruf neue
// signierte Adressen aus (einen Tag gültig). Nähme der Browser jedes Mal die neue, lüde
// er jedes Bild bei jedem Aufruf neu. Darum merkt er sich pro Foto die erste Adresse und
// bleibt bei ihr, solange sie gilt – dann kommt das Bild aus dem Speicher des Handys.
// Läuft nur im Browser.

import { PHOTO_URL_SECONDS } from "@/lib/photos";

const STORE_KEY = "maurice-wein-depot:foto-adressen";
/** Eine Stunde vor Ablauf wird eine Adresse nicht mehr verwendet. */
const KEEP_MS = (PHOTO_URL_SECONDS - 60 * 60) * 1000;

type Entry = { url: string; until: number };

/** Eben aufgenommene Fotos: Sie liegen noch im Handy und müssen nicht geladen werden. */
const previews = new Map<string, string>();
let known: Map<string, Entry> | null = null;
let saving: number | undefined;

function load(now: number): Map<string, Entry> {
  if (known) return known;
  known = new Map();
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? "{}");
    if (typeof stored === "object" && stored !== null) {
      for (const [path, entry] of Object.entries(stored as Record<string, Partial<Entry>>)) {
        if (typeof entry?.url === "string" && typeof entry.until === "number" && entry.until > now) {
          known.set(path, { url: entry.url, until: entry.until });
        }
      }
    }
  } catch {
    // Dann eben ohne Gedächtnis.
  }
  return known;
}

function save() {
  window.clearTimeout(saving);
  saving = window.setTimeout(() => {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(Object.fromEntries(known ?? [])));
    } catch {
      // Speicher voll oder gesperrt: Die Bilder werden dann eben neu geladen.
    }
  }, 500);
}

/**
 * Die Adresse, unter der ein Foto jetzt geladen wird: das Bild im Handy, wenn es eben
 * aufgenommen wurde, sonst die gemerkte Adresse, sonst die neue vom Server (`fresh`).
 */
export function photoUrl(path: string, fresh: string | null | undefined, now: number = Date.now()): string | null {
  const preview = previews.get(path);
  if (preview) return preview;

  const entries = load(now);
  const entry = entries.get(path);
  if (entry && entry.until > now) return entry.url;

  if (!fresh) {
    if (entry) entries.delete(path);
    return null;
  }
  entries.set(path, { url: fresh, until: now + KEEP_MS });
  save();
  return fresh;
}

/** Die gemerkte Adresse hat nicht funktioniert: vergessen. */
export function forgetPhotoUrl(path: string) {
  const preview = previews.get(path);
  if (preview) URL.revokeObjectURL(preview);
  previews.delete(path);
  if (known?.delete(path)) save();
}

/** Ein eben aufgenommenes Foto: Bis die Seite neu geladen wird, zeigt die App das Bild aus dem Handy. */
export function rememberPreview(path: string, blob: Blob) {
  previews.set(path, URL.createObjectURL(blob));
}
