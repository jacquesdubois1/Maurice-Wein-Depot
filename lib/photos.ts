// Etikett-Fotos ohne Oberfläche: wie die Dateien heissen, wie gross sie sein dürfen und
// wie ein Bild verkleinert wird. Die Fotos liegen im privaten Bucket «labels», pro Konto
// in einem eigenen Ordner: <user_id>/<zufällige-id>.<endung>. Zu jedem verkleinerten Foto
// gibt es daneben ein kleines Bild für die Liste: <user_id>/<zufällige-id>-klein.jpg.

import { isUuid } from "@/lib/ids";

export const LABEL_BUCKET = "labels";

/** Lange Seite des gespeicherten Fotos in Pixeln (SPEC §6). */
export const PHOTO_MAX_SIDE = 1600;
/** Lange Seite des kleinen Bilds für die Liste im Keller. */
export const THUMB_MAX_SIDE = 320;

/** Dateitypen, die der Bucket annimmt (wie in supabase/schema.sql), mit ihrer Endung. */
export const PHOTO_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heif",
} as const;

export type PhotoType = keyof typeof PHOTO_TYPES;

/** Grenze des Buckets: 15 MB – reicht auch für ein unverkleinertes Handy-Foto. */
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
/**
 * Mehr schickt die App nicht an die KI: Das Bild reist als Text (ein Drittel grösser),
 * und ein Aufruf darf samt Bild höchstens 20 MB gross sein.
 */
export const MAX_SCAN_BYTES = 14 * 1024 * 1024;

/** So lange gilt eine signierte Adresse zum Ansehen: einen Tag. */
export const PHOTO_URL_SECONDS = 24 * 60 * 60;

export function isPhotoType(type: string): type is PhotoType {
  return Object.hasOwn(PHOTO_TYPES, type);
}

/** Pfad für ein neues Foto des Kontos. `id` ist eine frische UUID. */
export function photoPath(userId: string, id: string, type: PhotoType): string {
  return `${userId}/${id}.${PHOTO_TYPES[type]}`;
}

const ENDINGS = Object.values(PHOTO_TYPES) as string[];

function parts(path: string): { userId: string; id: string; ending: string } | null {
  const match = /^([0-9a-f-]{36})\/([0-9a-f-]{36})\.([a-z]{3,4})$/i.exec(path);
  if (!match) return null;
  const [, userId, id, ending] = match;
  if (!isUuid(userId) || !isUuid(id) || !ENDINGS.includes(ending)) return null;
  return { userId, id, ending };
}

/**
 * Ist das der Pfad eines Fotos dieses Kontos? Nur solche Pfade gehen in die Datenbank
 * und an den Storage – was der Browser schickt, wird hier geprüft.
 */
export function isPhotoPath(path: unknown, userId: string): path is string {
  if (typeof path !== "string") return false;
  const found = parts(path);
  return found !== null && found.userId.toLowerCase() === userId.toLowerCase();
}

/** Pfad des kleinen Bilds zu einem Foto. */
export function thumbPath(path: string): string {
  return path.replace(/\.[a-z]{3,4}$/i, "-klein.jpg");
}

/** Dateityp eines gespeicherten Fotos, aus der Endung. */
export function photoTypeOf(path: string): PhotoType | null {
  const ending = parts(path)?.ending;
  const found = Object.entries(PHOTO_TYPES).find(([, value]) => value === ending);
  return found ? (found[0] as PhotoType) : null;
}

/** Grösse eines Bilds, verkleinert auf höchstens `maxSide` an der langen Seite. Vergrössert wird nie. */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
