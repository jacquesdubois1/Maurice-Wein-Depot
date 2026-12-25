// Die vier Hauptbereiche der App (Tab-Leiste unten). Die Merkliste steht auf Wunsch ganz
// links; geöffnet wird die App trotzdem im Keller.

export type TabId = "keller" | "merkliste" | "glas-finder" | "einstellungen";

export const TABS: ReadonlyArray<{ id: TabId; href: string; label: string }> = [
  { id: "merkliste", href: "/merkliste", label: "Merkliste" },
  { id: "keller", href: "/", label: "Keller" },
  { id: "glas-finder", href: "/glas-finder", label: "Glas-Finder" },
  { id: "einstellungen", href: "/einstellungen", label: "Einstellungen" },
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
