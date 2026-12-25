// Die vier Hauptbereiche der App (Tab-Leiste unten). Die Merkliste steht auf Wunsch ganz
// links; geöffnet wird die App trotzdem im Keller. In der Mitte der Leiste sitzt der Scan-Knopf,
// darum sind die Wörter kurz: «Gläser» führt zum Glas-Finder, «Mehr» zu den Einstellungen.

export type TabId = "keller" | "merkliste" | "glas-finder" | "einstellungen";

export const TABS: ReadonlyArray<{ id: TabId; href: string; label: string }> = [
  { id: "merkliste", href: "/merkliste", label: "Merkliste" },
  { id: "keller", href: "/", label: "Keller" },
  { id: "glas-finder", href: "/glas-finder", label: "Gläser" },
  { id: "einstellungen", href: "/einstellungen", label: "Mehr" },
];

/** Welcher Tab ist für diese Adresse hervorgehoben? Die Seiten eines Weins gehören zum Keller. */
export function activeTabId(pathname: string): TabId | null {
  if (pathname === "/" || pathname === "/wein" || pathname.startsWith("/wein/")) return "keller";
  const match = TABS.find(
    (tab) =>
      tab.href !== "/" &&
      (pathname === tab.href || pathname.startsWith(`${tab.href}/`)),
  );
  return match?.id ?? null;
}

/** Wohin der Scan-Knopf führt: im Bereich der Merkliste wird gemerkt, sonst im Keller erfasst. */
export function scanTarget(activeId: TabId | null): { href: string; name: string } {
  return activeId === "merkliste"
    ? { href: "/merkliste/neu", name: "Scan: Wein merken" }
    : { href: "/wein/neu", name: "Scan: Wein erfassen" };
}

/** Auf der Seite eines Weins steht im Kopf der Weg zurück zu seiner Liste, sonst das Logo. */
export function backTarget(pathname: string): { href: string; label: string; name: string } | null {
  const [, area, id, ...rest] = pathname.split("/");
  if (!id || id === "neu" || rest.length > 0) return null;
  if (area === "wein") return { href: "/", label: "Keller", name: "Zum Keller" };
  if (area === "merkliste") return { href: "/merkliste", label: "Merkliste", name: "Zur Merkliste" };
  return null;
}
