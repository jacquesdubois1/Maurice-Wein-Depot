import { scanLabel } from "@/lib/ai";
import { ServiceUnreachableError, currentUser } from "@/lib/auth";
import { zurichYear } from "@/lib/drinking";
import { downloadPhoto } from "@/lib/photo-store";
import { MAX_SCAN_BYTES, isPhotoPath, photoTypeOf } from "@/lib/photos";
import type { AiFailure, ScanResponse } from "@/lib/scan";

// Etikett-Scan (SPEC §6): Der Browser hat das Foto schon in den Speicher des Kontos
// hochgeladen und nennt hier nur dessen Pfad. Der Server holt das Bild, fragt die KI und
// gibt die erkannten Weine zurück. Gespeichert wird dabei nichts.

/** Etwas mehr als die 20 Sekunden, die die KI höchstens bekommt. */
export const maxDuration = 30;

const answer = (body: ScanResponse, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

const failed = (reason: AiFailure, status = 200) => answer({ ok: false, reason }, status);

export async function POST(request: Request) {
  try {
    // Ohne Login kein Scan – sonst könnte jeder mit der Adresse das Kontingent verbrauchen.
    const user = await currentUser();
    if (!user) return failed("failed", 401);

    const body: unknown = await request.json().catch(() => null);
    const path = (body as { path?: unknown } | null)?.path;
    if (!isPhotoPath(path, user.id)) return failed("photo", 400);
    const mimeType = photoTypeOf(path);
    if (!mimeType) return failed("photo", 400);

    const photo = await downloadPhoto(path);
    if (!photo || photo.size === 0 || photo.size > MAX_SCAN_BYTES) return failed("photo");

    const data = Buffer.from(await photo.arrayBuffer()).toString("base64");
    const result = await scanLabel({ data, mimeType }, { currentYear: zurichYear(), signal: request.signal });
    return result.ok ? answer({ ok: true, wines: result.value }) : failed(result.reason);
  } catch (error) {
    if (!(error instanceof ServiceUnreachableError)) console.error("Etikett-Scan gescheitert:", error);
    return failed("unreachable");
  }
}
