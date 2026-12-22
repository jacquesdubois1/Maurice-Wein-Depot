import "server-only";

import { LABEL_BUCKET, PHOTO_URL_SECONDS, thumbPath } from "@/lib/photos";
import { createClient } from "@/lib/supabase/server";

// Etikett-Fotos im privaten Bucket «labels» (SPEC §4). Alles läuft mit der Sitzung des
// Kontos: Die Regeln in supabase/schema.sql lassen jedes Konto nur in seinen eigenen
// Ordner. Wer hier aufruft, hat den Pfad vorher mit isPhotoPath() geprüft.

/** Wohin der Browser ein Foto direkt hochladen darf. Die Adresse gilt zwei Stunden. */
export type UploadTarget = { path: string; url: string };

/** Erlaubt dem Browser, genau diese eine Datei hochzuladen – ohne dass er angemeldet sein muss. */
export async function createUploadTarget(path: string): Promise<UploadTarget | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(LABEL_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("Foto-Upload nicht vorbereitet:", error?.message);
    return null;
  }
  return { path, url: data.signedUrl };
}

/**
 * Signierte Adressen zum Ansehen, einen Tag gültig. Zurück kommt nur, was es gibt:
 * Fehlt eine Datei (zum Beispiel das kleine Bild zu einem unverkleinerten Foto), fehlt
 * sie auch im Ergebnis. Ein Fehler hier darf keine Seite aufhalten – dann fehlen die Bilder.
 */
export async function signPhotoUrls(paths: readonly string[]): Promise<Record<string, string>> {
  const wanted = [...new Set(paths)];
  if (wanted.length === 0) return {};

  const urls: Record<string, string> = {};
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.storage.from(LABEL_BUCKET).createSignedUrls(wanted, PHOTO_URL_SECONDS);
    if (error || !data) {
      console.error("Fotos nicht abrufbar:", error?.message);
      return {};
    }
    for (const item of data) {
      if (item.path && item.signedUrl && !item.error) urls[item.path] = item.signedUrl;
    }
  } catch (error) {
    console.error("Fotos nicht abrufbar:", error);
  }
  return urls;
}

/** Holt ein Foto für die KI. `null`, wenn es fehlt. */
export async function downloadPhoto(path: string): Promise<Blob | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(LABEL_BUCKET).download(path);
  if (error || !data) return null;
  return data;
}

/** Löscht Fotos samt ihren kleinen Bildern. Scheitert das, bleibt eine Datei liegen – mehr nicht. */
export async function deletePhotoFiles(paths: readonly string[]): Promise<void> {
  const files = [...new Set(paths.flatMap((path) => [path, thumbPath(path)]))];
  if (files.length === 0) return;
  try {
    const supabase = await createClient();
    const { error } = await supabase.storage.from(LABEL_BUCKET).remove(files);
    if (error) console.error("Foto nicht gelöscht:", error.message);
  } catch (error) {
    console.error("Foto nicht gelöscht:", error);
  }
}

/**
 * Löscht Fotos, die niemand mehr braucht: Ein Foto, das bei einem Wein im Keller oder bei
 * einem Eintrag der Merkliste steht, bleibt. Seit «Gekauft → in den Keller» können sich
 * beide ein Foto teilen. Lässt sich das nicht klären, bleibt das Foto liegen.
 */
export async function deleteUnusedPhotos(paths: readonly string[]): Promise<void> {
  const wanted = [...new Set(paths)];
  if (wanted.length === 0) return;
  try {
    const supabase = await createClient();
    const [wines, wishes] = await Promise.all([
      supabase.from("wines").select("label_photo_path").in("label_photo_path", wanted),
      supabase.from("wishlist").select("label_photo_path").in("label_photo_path", wanted),
    ]);
    if (wines.error || wishes.error) return;
    const used = new Set([...wines.data, ...wishes.data].map((row) => row.label_photo_path));
    await deletePhotoFiles(wanted.filter((path) => !used.has(path)));
  } catch (error) {
    console.error("Foto nicht gelöscht:", error);
  }
}
