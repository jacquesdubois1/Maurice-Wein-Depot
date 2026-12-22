import { connection } from "next/server";

import { ServiceUnreachableError, currentUser } from "@/lib/auth";
import { cellarCsv, exportFileName } from "@/lib/csv";
import { getCellarForExport } from "@/lib/export";
import { getLocations } from "@/lib/locations";

// Der Keller als CSV-Datei (SPEC §8): eine Zeile pro Wein, eine Bestandsspalte pro Lagerort.
// Gelesen wird mit der Sitzung des Kontos; ohne Login gibt es nichts.

const refused = (status: number, message: string) =>
  new Response(message, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

export async function GET() {
  // Die Datei entsteht bei jeder Anfrage neu, nie vorab beim Bauen.
  await connection();
  try {
    const user = await currentUser();
    if (!user) return refused(401, "Bitte melde dich zuerst an.");

    const [wines, locations] = await Promise.all([getCellarForExport(), getLocations()]);
    const csv = cellarCsv(wines, locations);
    return new Response(csv, {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": `attachment; filename="${exportFileName("keller")}"`,
        "cache-control": "no-store",
      },
    });
  } catch (error) {
    if (!(error instanceof ServiceUnreachableError)) console.error("Export gescheitert:", error);
    return refused(503, "Der Export hat gerade nicht geklappt. Bitte versuch es später noch einmal.");
  }
}
