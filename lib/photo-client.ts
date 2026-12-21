// Etikett-Foto im Browser (SPEC §6): verkleinern und direkt in den Speicher des Kontos
// hochladen. Läuft nur im Browser.

import {
  MAX_PHOTO_BYTES,
  PHOTO_MAX_SIDE,
  THUMB_MAX_SIDE,
  fitWithin,
  isPhotoType,
  type PhotoType,
} from "@/lib/photos";
import { getSupabaseEnv } from "@/lib/supabase/env";

export type PreparedPhoto = {
  photo: Blob;
  type: PhotoType;
  /** Kleines Bild für die Liste im Keller. Fehlt, wenn das Verkleinern nicht ging. */
  thumb: Blob | null;
};

type Source = ImageBitmap | HTMLCanvasElement;

function shrink(source: Source, maxSide: number): HTMLCanvasElement | null {
  const { width, height } = fitWithin(source.width, source.height, maxSide);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return null;
  // Weisser Grund: Durchsichtige Stellen (PNG) wären im JPEG sonst schwarz.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob?.type === "image/jpeg" ? blob : null), "image/jpeg", quality);
  });
}

/**
 * Macht aus einem Foto vom Handy ein JPEG mit höchstens 1600 px an der langen Seite,
 * richtig herum gedreht, und dazu ein kleines Bild für die Liste. Dabei fallen die
 * Angaben weg, die die Kamera ins Foto schreibt (Ort, Gerät). Geht das Verkleinern
 * nicht, kommt das Original zurück – `null` nur, wenn sich die Datei gar nicht eignet.
 */
export async function preparePhoto(file: File): Promise<PreparedPhoto | null> {
  try {
    // Dreht das Bild so, wie die Kamera es gemeint hat.
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    try {
      const large = shrink(bitmap, PHOTO_MAX_SIDE);
      const photo = large ? await toJpeg(large, 0.85) : null;
      if (large && photo) {
        // Das kleine Bild aus dem verkleinerten: in zwei Schritten wird es sauberer.
        const small = shrink(large, THUMB_MAX_SIDE);
        const thumb = small ? await toJpeg(small, 0.8) : null;
        return { photo, type: "image/jpeg", thumb };
      }
    } finally {
      bitmap.close();
    }
  } catch {
    // Der Browser kann dieses Bild nicht öffnen (zum Beispiel HEIC): weiter mit dem Original.
  }

  if (isPhotoType(file.type) && file.size > 0 && file.size <= MAX_PHOTO_BYTES) {
    return { photo: file, type: file.type, thumb: null };
  }
  return null;
}

/** So lange darf das Hochladen eines Fotos dauern. */
const UPLOAD_TIMEOUT_MS = 60_000;

/**
 * Schickt eine Datei an die Adresse, die der Server dafür ausgestellt hat (signierte
 * Upload-Adresse von Supabase Storage). So, wie es die Bibliothek von Supabase tut:
 * als Formular mit der Angabe, wie lange das Bild im Handy zwischengespeichert werden darf.
 */
export async function uploadPhoto(url: string, file: Blob, signal?: AbortSignal): Promise<boolean> {
  const { publishableKey } = getSupabaseEnv();
  const body = new FormData();
  // Ein Foto ändert sich nie (jedes hat seinen eigenen Namen): ein Jahr.
  body.append("cacheControl", "31536000");
  body.append("", file);

  const abort = new AbortController();
  const stop = () => abort.abort();
  const timer = window.setTimeout(stop, UPLOAD_TIMEOUT_MS);
  signal?.addEventListener("abort", stop);
  try {
    if (signal?.aborted) return false;
    const response = await fetch(url, {
      method: "PUT",
      headers: { apikey: publishableKey, authorization: `Bearer ${publishableKey}`, "x-upsert": "false" },
      body,
      signal: abort.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}
