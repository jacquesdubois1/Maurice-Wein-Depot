import { WineForm } from "@/components/wine/wine-form";
import { requireUser } from "@/lib/auth";

/** Das kurze Formular «Wein merken». Prüft die Sitzung, gehört darum hinter <Suspense>. */
export async function NewWish() {
  await requireUser();
  return <WineForm target="wishlist" locations={[]} rules={[]} />;
}
