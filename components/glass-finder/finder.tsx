import type { ReactNode } from "react";

import { GlassFinder } from "@/components/glass-finder/glass-finder";
import { getGlassRules } from "@/lib/wines";

/** Lädt die Glas-Regeln des Kontos für den Glas-Finder. Gehört darum hinter <Suspense>. */
export async function Finder({ children }: { children: ReactNode }) {
  return <GlassFinder rules={await getGlassRules()}>{children}</GlassFinder>;
}
